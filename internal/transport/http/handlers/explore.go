package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/koraai/koraai/internal/explore"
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
	writeJSON(w, 200, a.Explore.Profile)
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
