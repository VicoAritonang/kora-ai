package explore

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/koraai/koraai/internal/ports"
)

// Live rates for a map hotel that a supplier lists. The explorer asks for a
// hotel's rates only when the user opens it and picks dates (ETG asks that
// "Retrieve hotelpage" be called for hotels the user shows interest in),
// and prebooks one rate to confirm it before any booking step.

// Errors of the hotel rate calls.
var (
	ErrNotBookable = errors.New("this hotel is not listed by a supplier")
	ErrBadStay     = errors.New("invalid stay")
)

// RatesInput is a stay to price at one hotel.
type RatesInput struct {
	CheckIn   string `json:"check_in"`  // YYYY-MM-DD
	CheckOut  string `json:"check_out"` // YYYY-MM-DD
	Adults    int    `json:"adults"`
	Children  []int  `json:"children,omitempty"` // ages
	Rooms     int    `json:"rooms,omitempty"`    // identical rooms, default 1
	Residency string `json:"residency"`          // passport country, ISO alpha-2
}

// TaxView is a tax on a rate.
type TaxView struct {
	Name     string  `json:"name"`
	Amount   float64 `json:"amount"`
	Currency string  `json:"currency"`
}

// RateView is one rate as the hotel card shows it.
type RateView struct {
	BookHash      string     `json:"book_hash"`
	RoomName      string     `json:"room_name"`
	Meal          string     `json:"meal"`
	HasBreakfast  bool       `json:"has_breakfast"`
	Total         float64    `json:"total"`
	PerNight      float64    `json:"per_night"`
	Currency      string     `json:"currency"`
	Refundable    bool       `json:"refundable"`
	FreeCancelBy  *time.Time `json:"free_cancellation_before,omitempty"` // UTC
	PayAtHotel    []TaxView  `json:"pay_at_hotel"`                       // excluded taxes, not in total
	IncludedTaxes []TaxView  `json:"included_taxes"`
	RoomsLeft     int        `json:"rooms_left,omitempty"`
}

// RatesResult is the answer to a rates request.
type RatesResult struct {
	HotelID   string     `json:"hotel_id"`
	Provider  string     `json:"provider"`
	Mode      string     `json:"mode"`
	CheckIn   string     `json:"check_in"`
	CheckOut  string     `json:"check_out"`
	Nights    int        `json:"nights"`
	Rooms     int        `json:"rooms"`
	Currency  string     `json:"currency"`
	Rates     []RateView `json:"rates"`
	FetchedAt time.Time  `json:"fetched_at"`
}

// PrebookResult is a confirmed rate.
type PrebookResult struct {
	HotelID      string   `json:"hotel_id"`
	Provider     string   `json:"provider"`
	Mode         string   `json:"mode"`
	Rate         RateView `json:"rate"`
	PriceChanged bool     `json:"price_changed"`
	// MaxIncreasePct is how much dearer a substitute rate was allowed to be.
	MaxIncreasePct int `json:"max_increase_pct"`
}

const maxRatesShown = 24

func (s *Service) bookable(hotelID string) (Hotel, error) {
	if s.Hotels == nil {
		return Hotel{}, ErrNotBookable
	}
	h, ok := s.Current().Hotel(hotelID)
	if !ok {
		return Hotel{}, fmt.Errorf("%w: %q", ErrUnknownID, hotelID)
	}
	if h.Supplier == nil || h.Supplier.HID == 0 {
		return Hotel{}, ErrNotBookable
	}
	return h, nil
}

func (in RatesInput) query(lang, currency string) (ports.HotelRateQuery, int, error) {
	ci, err1 := time.Parse("2006-01-02", in.CheckIn)
	co, err2 := time.Parse("2006-01-02", in.CheckOut)
	if err1 != nil || err2 != nil {
		return ports.HotelRateQuery{}, 0, fmt.Errorf("%w: dates are YYYY-MM-DD", ErrBadStay)
	}
	rooms := in.Rooms
	if rooms == 0 {
		rooms = 1
	}
	if rooms < 1 || rooms > 4 {
		return ports.HotelRateQuery{}, 0, fmt.Errorf("%w: 1 to 4 rooms", ErrBadStay)
	}
	res := strings.ToLower(strings.TrimSpace(in.Residency))
	if len(res) != 2 || res[0] < 'a' || res[0] > 'z' || res[1] < 'a' || res[1] > 'z' {
		return ports.HotelRateQuery{}, 0, fmt.Errorf("%w: residency is the passport country, two letters", ErrBadStay)
	}
	q := ports.HotelRateQuery{CheckIn: ci, CheckOut: co, Residency: res, Currency: currency, Language: lang}
	for range rooms {
		q.Rooms = append(q.Rooms, ports.HotelGuests{Adults: in.Adults, Children: append([]int(nil), in.Children...)})
	}
	return q, int(co.Sub(ci).Hours() / 24), nil
}

func (s *Service) currency() string {
	if s.Currency == "" {
		return "USD"
	}
	return s.Currency
}

func view(r ports.HotelRate, nights int) RateView {
	v := RateView{
		BookHash: r.BookHash, RoomName: r.RoomName, Meal: r.Meal, HasBreakfast: r.HasBreakfast,
		Total: round2(r.Total), Currency: r.Currency, FreeCancelBy: r.FreeCancelBy, Refundable: r.FreeCancelBy != nil,
		RoomsLeft: r.Allotment, PayAtHotel: []TaxView{}, IncludedTaxes: []TaxView{},
	}
	if nights > 0 {
		v.PerNight = round2(r.Total / float64(nights))
	}
	for _, t := range r.Taxes {
		tv := TaxView{Name: strings.ReplaceAll(t.Name, "_", " "), Amount: round2(t.Amount), Currency: t.Currency}
		if t.Included {
			v.IncludedTaxes = append(v.IncludedTaxes, tv)
		} else {
			v.PayAtHotel = append(v.PayAtHotel, tv)
		}
	}
	return v
}

func round2(f float64) float64 { return math.Round(f*100) / 100 }

// HotelRates returns the supplier's rates of a map hotel for a stay.
func (s *Service) HotelRates(ctx context.Context, hotelID string, in RatesInput) (RatesResult, error) {
	h, err := s.bookable(hotelID)
	if err != nil {
		return RatesResult{}, err
	}
	q, nights, err := in.query("en", s.currency())
	if err != nil {
		return RatesResult{}, err
	}
	rates, err := s.Hotels.Rates(ctx, h.Supplier.HID, q)
	if err != nil {
		return RatesResult{}, err
	}
	out := RatesResult{
		HotelID: hotelID, Provider: s.Hotels.Provider(), Mode: s.Hotels.Mode(), CheckIn: in.CheckIn, CheckOut: in.CheckOut,
		Nights: nights, Rooms: len(q.Rooms), Currency: s.currency(), Rates: []RateView{}, FetchedAt: time.Now().UTC(),
	}
	for _, r := range rates {
		if len(out.Rates) == maxRatesShown {
			break
		}
		out.Rates = append(out.Rates, view(r, nights))
	}
	return out, nil
}

// HotelPrebook confirms one rate of a map hotel just before booking.
func (s *Service) HotelPrebook(ctx context.Context, hotelID, bookHash string, nights int) (PrebookResult, error) {
	if _, err := s.bookable(hotelID); err != nil {
		return PrebookResult{}, err
	}
	if bookHash == "" || len(bookHash) > 4096 {
		return PrebookResult{}, fmt.Errorf("%w: book_hash", ErrBadStay)
	}
	pb, err := s.Hotels.Prebook(ctx, bookHash, s.PriceIncreasePct)
	if err != nil {
		return PrebookResult{}, err
	}
	return PrebookResult{
		HotelID: hotelID, Provider: s.Hotels.Provider(), Mode: s.Hotels.Mode(), Rate: view(pb.Rate, nights),
		PriceChanged: pb.PriceChanged, MaxIncreasePct: s.PriceIncreasePct,
	}, nil
}
