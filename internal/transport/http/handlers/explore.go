package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/koraai/koraai/internal/explore"
	"github.com/koraai/koraai/internal/ports"
	"github.com/koraai/koraai/internal/transport/http/ndjson"
)

// Companion turns cost a model call; clicks (resolve) do not.
const exploreTurnsPerHour = 120

func (a *API) exploreOn(w http.ResponseWriter, r *http.Request) bool {
	if a.Explore == nil {
		problem(w, r, 404, "not_supported", "Not available in this market", "The 3D explorer serves the Saudi market.")
		return false
	}
	return true
}

// ExploreProfile handles GET /explore/profile: cities, landmarks, hotels,
// paths, tours and walks for the 3D explorer.
func (a *API) ExploreProfile(w http.ResponseWriter, r *http.Request) {
	if !a.exploreOn(w, r) {
		return
	}
	w.Header().Set("Cache-Control", "private, max-age=300")
	writeJSON(w, 200, a.Explore.Current())
}

// ExploreResolve handles POST /explore/resolve: map commands from clicks,
// resolved by code without the model.
func (a *API) ExploreResolve(w http.ResponseWriter, r *http.Request) {
	if !a.exploreOn(w, r) {
		return
	}
	var body struct {
		Locale   string            `json:"locale"`
		Commands []explore.Command `json:"commands"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	if len(body.Commands) == 0 || len(body.Commands) > 6 {
		problem(w, r, 422, "validation_failed", "Between 1 and 6 commands", "")
		return
	}
	acts, say, sugg, err := a.Explore.Resolve(body.Commands, body.Locale)
	if err != nil {
		problem(w, r, 422, "validation_failed", "Command could not be resolved", err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"actions": acts, "say": say, "suggestions": sugg})
}

// ExploreTurn handles POST /explore/turn: one message to the companion,
// streamed as NDJSON (thinking → action… → say.delta… → say → suggestions → done).
func (a *API) ExploreTurn(w http.ResponseWriter, r *http.Request) {
	if !a.exploreOn(w, r) {
		return
	}
	var in explore.TurnInput
	if !readJSON(w, r, &in) {
		return
	}
	if !a.Limiter.Allow(r.Context(), "explore:"+session(r).ID.String(), exploreTurnsPerHour, time.Hour) {
		w.Header().Set("Retry-After", "600")
		problem(w, r, 429, "rate_limited", "Too many companion messages", "Try again in a few minutes.")
		return
	}
	var out *ndjson.Writer
	seq := 0
	emit := func(e explore.Event) {
		if out == nil {
			out = ndjson.New(w)
		}
		seq++
		b, _ := json.Marshal(e.Data)
		_ = out.Event(seq, e.Type, b)
	}
	err := a.Explore.Turn(r.Context(), in, emit)
	if err == nil {
		return
	}
	if out == nil {
		// Nothing streamed yet: a plain problem response.
		switch {
		case errors.Is(err, explore.ErrBadMessage), errors.Is(err, explore.ErrUnknownCity):
			problem(w, r, 422, "validation_failed", "Invalid message", err.Error())
		case errors.Is(err, explore.ErrBlocked):
			problem(w, r, 422, "blocked_by_guardrail", "Message refused", "")
		default:
			internalError(w, r, err)
		}
		return
	}
	code := "internal_error"
	if errors.Is(err, explore.ErrBlocked) {
		code = "blocked_by_guardrail"
	}
	emit(explore.Event{Type: "error", Data: map[string]string{"code": code}})
}

// Supplier rate calls are cheap for us but not for the supplier: a user
// opening hotel cards gets a generous allowance, a script does not.
const exploreRatesPerHour = 90

func (a *API) exploreRatesAllowed(w http.ResponseWriter, r *http.Request) bool {
	if !a.Limiter.Allow(r.Context(), "explore-rates:"+session(r).ID.String(), exploreRatesPerHour, time.Hour) {
		w.Header().Set("Retry-After", "300")
		problem(w, r, 429, "rate_limited", "Too many availability checks", "Try again in a few minutes.")
		return false
	}
	return true
}

// hotelRateProblem maps a hotel-rate error to a problem response.
func hotelRateProblem(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, explore.ErrUnknownID):
		problem(w, r, 404, "not_found", "Unknown hotel", "")
	case errors.Is(err, explore.ErrNotBookable):
		problem(w, r, 404, "not_bookable", "This hotel is not listed by a supplier yet", "")
	case errors.Is(err, explore.ErrBadStay), errors.Is(err, ports.ErrInvalidQuery), errors.Is(err, ports.ErrOutOfBookingWindow):
		problem(w, r, 422, "validation_failed", "Invalid stay", err.Error())
	case errors.Is(err, ports.ErrNotFound):
		problem(w, r, 409, "rate_unavailable", "This rate is no longer available", "Check the rates again and pick another one.")
	case errors.Is(err, ports.ErrNotSupported):
		problem(w, r, 409, "not_supported", "The supplier does not allow this", err.Error())
	case errors.Is(err, ports.ErrRateLimited), errors.Is(err, ports.ErrUnavailable), errors.Is(err, ports.ErrTimeout):
		w.Header().Set("Retry-After", "30")
		problem(w, r, 503, "supplier_unavailable", "The hotel supplier is not answering", "Try again shortly.")
	default:
		internalError(w, r, err)
	}
}

// ExploreHotelRates handles POST /explore/hotels/{id}/rates: the supplier's
// live rates of a map hotel for a stay (ETG "Retrieve hotelpage").
func (a *API) ExploreHotelRates(w http.ResponseWriter, r *http.Request) {
	if !a.exploreOn(w, r) {
		return
	}
	var in explore.RatesInput
	if !readJSON(w, r, &in) || !a.exploreRatesAllowed(w, r) {
		return
	}
	res, err := a.Explore.HotelRates(r.Context(), chi.URLParam(r, "id"), in)
	if err != nil {
		hotelRateProblem(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, 200, res)
}

// ExploreHotelPrebook handles POST /explore/hotels/{id}/prebook: confirms
// one rate (ETG "Prebook rate from hotelpage step"); the price may change.
func (a *API) ExploreHotelPrebook(w http.ResponseWriter, r *http.Request) {
	if !a.exploreOn(w, r) {
		return
	}
	var in struct {
		BookHash string `json:"book_hash"`
		Nights   int    `json:"nights"`
	}
	if !readJSON(w, r, &in) || !a.exploreRatesAllowed(w, r) {
		return
	}
	res, err := a.Explore.HotelPrebook(r.Context(), chi.URLParam(r, "id"), in.BookHash, in.Nights)
	if err != nil {
		hotelRateProblem(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, 200, res)
}
