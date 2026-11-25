// Package etg adapts Emerging Travel Group's API v3 (RateHawk, worldota.net)
// to ports.HotelInventory, following ETG's "Integration and Certification
// Guidelines" and "Best Practices for APIv3" (March 2025, in hotel-api/):
//
//   - Static data: "Retrieve hotel dump" (weekly, zstd JSON lines) plus
//     "Retrieve hotel incremental dump" (daily), kept on disk and filtered to
//     the areas the explorer draws. "hid" is the hotel key, as ETG advises.
//   - Search, 3-step: "Search by hotel IDs" (lowest rates) → "Retrieve
//     hotelpage" (every rate of the hotel the user opened) → "Prebook rate
//     from hotelpage step" (h-… hash in, p-… hash out, price may rise up to
//     price_increase_percent and the user must be told).
//   - Prices: show_amount in the requested currency; taxes with
//     included_by_supplier=false are returned apart, never added to the total.
//     Cancellation deadlines are UTC.
//
// Booking (form → finish → status) is not wired yet: it waits on the payment
// model chosen with ETG (deposit, now or hotel) and on certification.
//
// Mode "mock" serves the same endpoints from an in-process fake ETG
// (mock.go), so the code path is identical with and without API keys.
package etg

import (
	"bufio"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/klauspost/compress/zstd"

	"github.com/koraai/koraai/internal/platform"
	"github.com/koraai/koraai/internal/ports"
)

// Endpoints (paths under BaseURL).
const (
	pathDump        = "/api/b2b/v3/hotel/info/dump/"
	pathIncremental = "/api/b2b/v3/hotel/info/incremental_dump/"
	pathInfo        = "/api/b2b/v3/hotel/info/"
	pathSerpHotels  = "/api/b2b/v3/search/serp/hotels/"
	pathHotelPage   = "/api/b2b/v3/search/hp/"
	pathPrebook     = "/api/b2b/v3/hotel/prebook/"
)

// Limits from the Best Practices (§3.4, §3.7, §3.14, §3.2).
const (
	MaxNights       = 30
	MaxAdults       = 6
	MaxChildren     = 4
	MaxChildAge     = 17
	MaxRooms        = 9
	MaxDaysAhead    = 730
	serpChunk       = 300
	searchTimeout   = 30 // seconds, sent as "timeout"
	prebookTimeout  = 60 * time.Second
	fullDumpMaxAge  = 7 * 24 * time.Hour
	incrementalStep = 24 * time.Hour
	// TestHotelID is ETG's certification hotel; it must always be mapped.
	TestHotelID = "test_hotel_do_not_book"
)

// Config configures the client.
type Config struct {
	Mode     string // live | mock
	BaseURL  string // https://api.worldota.net
	KeyID    string
	APIKey   string
	CacheDir string // static data cache (live mode)
	Language string // en
	Clock    platform.Clock
	Log      *slog.Logger
}

// Client is the ETG adapter.
type Client struct {
	cfg  Config
	api  *platform.HTTPClient // JSON calls
	dl   *platform.HTTPClient // dump downloads (streamed)
	auth string

	mu     sync.Mutex
	static *staticCache
}

// New returns an ETG client. In mock mode it talks to the in-process fake.
func New(cfg Config) *Client {
	if cfg.Language == "" {
		cfg.Language = "en"
	}
	if cfg.Clock == nil {
		cfg.Clock = platform.SystemClock{}
	}
	if cfg.Log == nil {
		cfg.Log = slog.Default()
	}
	c := &Client{
		cfg: cfg,
		api: platform.NewHTTPClient("etg", 0),
		dl:  platform.NewHTTPClient("etg-dump", 0),
	}
	if cfg.Mode == "mock" {
		m := NewMock(cfg.Clock)
		c.api.HTTP.Transport, c.dl.HTTP.Transport = m, m
		c.cfg.BaseURL, c.cfg.KeyID, c.cfg.APIKey = MockBaseURL, "mock", "mock"
	}
	c.cfg.BaseURL = strings.TrimRight(c.cfg.BaseURL, "/")
	c.auth = "Basic " + base64.StdEncoding.EncodeToString([]byte(c.cfg.KeyID+":"+c.cfg.APIKey))
	return c
}

// Provider identifies the supplier.
func (c *Client) Provider() string { return "etg" }

// Mode is live or mock.
func (c *Client) Mode() string {
	if c.cfg.Mode == "mock" {
		return "mock"
	}
	return "live"
}

// ------------------------------------------------------------- wire ------

type envelope struct {
	Data   json.RawMessage `json:"data"`
	Status string          `json:"status"`
	Error  *string         `json:"error"`
}

// call POSTs body to path and decodes data into out.
func (c *Client) call(ctx context.Context, path string, body any, out any, timeout time.Duration) error {
	b, err := json.Marshal(body)
	if err != nil {
		return err
	}
	if timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, timeout)
		defer cancel()
	}
	raw, _, err := c.api.Do(ctx, "POST", c.cfg.BaseURL+path, b, map[string]string{
		"Authorization": c.auth, "Content-Type": "application/json", "Accept": "application/json",
	})
	var env envelope
	if err != nil {
		// Non-2xx answers still carry {"status":"error","error":"<code>"}.
		if len(raw) > 0 && json.Unmarshal(raw, &env) == nil && env.Error != nil {
			return mapCode(*env.Error, err)
		}
		return mapErr(err)
	}
	if err := json.Unmarshal(raw, &env); err != nil {
		return fmt.Errorf("etg: decode %s: %w", path, err)
	}
	if env.Status != "ok" {
		code := "unknown"
		if env.Error != nil {
			code = *env.Error
		}
		return mapCode(code, nil)
	}
	if out == nil {
		return nil
	}
	if err := json.Unmarshal(env.Data, out); err != nil {
		return fmt.Errorf("etg: decode %s data: %w", path, err)
	}
	return nil
}

// mapCode turns an ETG error code into a port error, keeping the code.
func mapCode(code string, cause error) error {
	var base error
	switch code {
	case "invalid_params", "decoding_json", "unexpected_method", "contract_mismatch":
		base = ports.ErrInvalidQuery
	case "hotel_not_found", "rate_not_found", "no_available_rates", "order_not_found":
		base = ports.ErrNotFound
	case "sandbox_restriction", "not_allowed", "endpoint_not_active", "reservation_is_not_allowed":
		base = ports.ErrNotSupported
	case "endpoint_exceeded_limit", "overdue_debt":
		base = ports.ErrRateLimited
	case "timeout":
		base = ports.ErrTimeout
	default: // incorrect_credentials, no_auth_header, invalid_auth_header, unknown, …
		base = ports.ErrUnavailable
	}
	if cause != nil {
		return fmt.Errorf("etg %s: %w (%v)", code, base, cause)
	}
	return fmt.Errorf("etg %s: %w", code, base)
}

func mapErr(err error) error {
	var se *platform.StatusError
	switch {
	case errors.As(err, &se) && se.Status == 429:
		return fmt.Errorf("etg: %w: %v", ports.ErrRateLimited, err)
	case errors.As(err, &se) && (se.Status == 401 || se.Status == 403):
		return fmt.Errorf("etg: credentials refused: %w: %v", ports.ErrUnavailable, err)
	case errors.As(err, &se) && se.Status >= 400 && se.Status < 500:
		return fmt.Errorf("etg: %w: %v", ports.ErrInvalidQuery, err)
	case errors.Is(err, context.DeadlineExceeded):
		return fmt.Errorf("etg: %w: %v", ports.ErrTimeout, err)
	}
	return fmt.Errorf("etg: %w: %v", ports.ErrUnavailable, err)
}

// ------------------------------------------------------- static data ----

// dumpHotel is one line of the hotel dump (the fields the explorer uses).
type dumpHotel struct {
	ID            string  `json:"id"`
	HID           int64   `json:"hid"`
	Name          string  `json:"name"`
	Kind          string  `json:"kind"`
	Address       string  `json:"address"`
	Latitude      float64 `json:"latitude"`
	Longitude     float64 `json:"longitude"`
	StarRating    float64 `json:"star_rating"`
	HotelChain    string  `json:"hotel_chain"`
	Phone         string  `json:"phone"`
	CheckInTime   string  `json:"check_in_time"`
	CheckOutTime  string  `json:"check_out_time"`
	Images        []string `json:"images"`
	AmenityGroups []struct {
		GroupName string   `json:"group_name"`
		Amenities []string `json:"amenities"`
	} `json:"amenity_groups"`
	DescriptionStruct []struct {
		Title      string   `json:"title"`
		Paragraphs []string `json:"paragraphs"`
	} `json:"description_struct"`
	MetapolicyStruct    metapolicy `json:"metapolicy_struct"`
	MetapolicyExtraInfo string     `json:"metapolicy_extra_info"`
	IsClosed            bool       `json:"is_closed"`
	Deleted             bool       `json:"deleted"`
}

// metapolicy is the part of metapolicy_struct shown to guests (§2.3).
type metapolicy struct {
	ExtraBed []policyItem `json:"extra_bed"`
	Children []policyItem `json:"children"`
	Internet []policyItem `json:"internet"`
	Deposit  []policyItem `json:"deposit"`
	Parking  []policyItem `json:"parking"`
	Pets     []policyItem `json:"pets"`
	Shuttle  []policyItem `json:"shuttle"`
	AddFee   []policyItem `json:"add_fee"`
}

type policyItem struct {
	Inclusion   string `json:"inclusion"`
	Price       string `json:"price"`
	Currency    string `json:"currency"`
	PriceUnit   string `json:"price_unit"`
	AgeStart    *int   `json:"age_start"`
	AgeEnd      *int   `json:"age_end"`
	DepositType string `json:"deposit_type"`
	FeeType     string `json:"fee_type"`
	PaymentType string `json:"payment_type"`
}

func (p policyItem) money() string {
	v, _ := strconv.ParseFloat(p.Price, 64)
	if v == 0 {
		return "free"
	}
	s := fmt.Sprintf("%s %s", p.Currency, strings.TrimSuffix(strings.TrimSuffix(p.Price, ".00"), ".0"))
	if p.PriceUnit != "" {
		s += " " + strings.ReplaceAll(p.PriceUnit, "_", " ")
	}
	return s
}

// lines renders the policies as short sentences for the hotel card.
func (m metapolicy) lines() []string {
	var out []string
	for _, x := range m.ExtraBed {
		out = append(out, "Extra bed: "+x.money())
	}
	for _, x := range m.Children {
		if x.AgeStart != nil && x.AgeEnd != nil {
			out = append(out, fmt.Sprintf("Children %d–%d: %s", *x.AgeStart, *x.AgeEnd, x.money()))
		}
	}
	for _, x := range m.Internet {
		out = append(out, "Wi-Fi: "+x.money())
	}
	for _, x := range m.Deposit {
		t := strings.ReplaceAll(x.DepositType, "_", " ")
		if t == "" {
			t = "security"
		}
		out = append(out, fmt.Sprintf("Deposit (%s, %s): %s", t, x.PaymentType, x.money()))
	}
	for _, x := range m.Parking {
		out = append(out, "Parking: "+x.money())
	}
	for _, x := range m.Shuttle {
		if x.Inclusion == "included" {
			out = append(out, "Shuttle: included")
		} else {
			out = append(out, "Shuttle: "+x.money())
		}
	}
	for _, x := range m.AddFee {
		out = append(out, fmt.Sprintf("Fee (%s): %s", strings.ReplaceAll(x.FeeType, "_", " "), x.money()))
	}
	for _, x := range m.Pets {
		if x.Inclusion == "not_allowed" {
			out = append(out, "Pets: not allowed")
		}
	}
	return out
}

func (h dumpHotel) static(area string, at time.Time) ports.HotelStatic {
	s := ports.HotelStatic{
		ID: h.ID, HID: h.HID, Area: area, Name: h.Name, Address: h.Address, Lat: h.Latitude, Lon: h.Longitude,
		Stars: h.StarRating, Kind: h.Kind, Phone: h.Phone, CheckIn: hhmm(h.CheckInTime), CheckOut: hhmm(h.CheckOutTime),
		Policies: h.MetapolicyStruct.lines(), ExtraInfo: strings.TrimSpace(h.MetapolicyExtraInfo), UpdatedAt: at,
	}
	if h.HotelChain != "" && h.HotelChain != "No chain" {
		s.Chain = h.HotelChain
	}
	for _, img := range h.Images {
		if len(s.Images) == 8 {
			break
		}
		// Image URLs carry a {size} placeholder (e.g. 640x400, 1024x768).
		s.Images = append(s.Images, strings.ReplaceAll(img, "{size}", "640x400"))
	}
	seen := map[string]bool{}
	for _, g := range h.AmenityGroups {
		for _, a := range g.Amenities {
			if !seen[a] && len(s.Amenities) < 16 {
				seen[a] = true
				s.Amenities = append(s.Amenities, a)
			}
		}
	}
	for _, d := range h.DescriptionStruct {
		if len(d.Paragraphs) > 0 {
			s.Summary = d.Paragraphs[0]
			break
		}
	}
	return s
}

func hhmm(s string) string {
	if len(s) >= 5 {
		return s[:5]
	}
	return s
}

// staticCache is the filtered dump kept on disk between restarts.
type staticCache struct {
	Areas       string               `json:"areas"`
	DumpAt      time.Time            `json:"dump_at"`        // when the full dump was applied
	Incremental time.Time            `json:"incremental_at"` // when the last incremental was applied
	Hotels      map[string]dumpEntry `json:"hotels"`         // by ETG id
}

type dumpEntry struct {
	Area  string    `json:"area"`
	Hotel dumpHotel `json:"hotel"`
}

func areasKey(areas []ports.HotelArea) string {
	parts := make([]string, len(areas))
	for i, a := range areas {
		parts[i] = fmt.Sprintf("%s:%.4f,%.4f,%.0f", a.Code, a.Lat, a.Lon, a.RadiusM)
	}
	return strings.Join(parts, ";")
}

// areaOf returns the area a point falls in, or "".
func areaOf(areas []ports.HotelArea, lat, lon float64) string {
	for _, a := range areas {
		if distance(a.Lat, a.Lon, lat, lon) <= a.RadiusM {
			return a.Code
		}
	}
	return ""
}

// Static returns the dump's hotels inside the areas, plus ETG's test hotel.
// Live: the full dump is fetched when the cache is older than a week, the
// incremental dump when it is older than a day; mock: served from memory.
func (c *Client) Static(ctx context.Context, areas []ports.HotelArea) ([]ports.HotelStatic, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	key := areasKey(areas)
	now := c.cfg.Clock.Now()
	if c.static == nil || c.static.Areas != key {
		c.static = c.loadCache(key)
	}
	sc := c.static
	switch {
	case sc == nil || now.Sub(sc.DumpAt) > fullDumpMaxAge:
		fresh, err := c.fullDump(ctx, areas, key, now)
		if err != nil {
			if sc == nil {
				return nil, err
			}
			c.cfg.Log.Warn("etg: full dump failed; keeping the cached static data", "err", err)
		} else {
			sc = fresh
		}
	case now.Sub(sc.Incremental) > incrementalStep:
		if err := c.incremental(ctx, areas, sc, now); err != nil {
			// A missed day is caught up by the next incremental or full dump (§2.1).
			c.cfg.Log.Warn("etg: incremental dump failed", "err", err)
		}
	}
	c.static = sc
	c.saveCache(sc)
	out := make([]ports.HotelStatic, 0, len(sc.Hotels))
	for _, e := range sc.Hotels {
		out = append(out, e.Hotel.static(e.Area, sc.DumpAt))
	}
	return out, nil
}

func (c *Client) cachePath() string {
	if c.Mode() == "mock" || c.cfg.CacheDir == "" {
		return ""
	}
	return filepath.Join(c.cfg.CacheDir, "etg-static-"+c.cfg.Language+".json")
}

func (c *Client) loadCache(key string) *staticCache {
	p := c.cachePath()
	if p == "" {
		return nil
	}
	b, err := os.ReadFile(p)
	if err != nil {
		return nil
	}
	var sc staticCache
	if json.Unmarshal(b, &sc) != nil || sc.Areas != key {
		return nil
	}
	return &sc
}

func (c *Client) saveCache(sc *staticCache) {
	p := c.cachePath()
	if p == "" || sc == nil {
		return
	}
	b, err := json.Marshal(sc)
	if err != nil {
		return
	}
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		c.cfg.Log.Warn("etg: cache dir", "err", err)
		return
	}
	tmp := p + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err == nil {
		_ = os.Rename(tmp, p)
	}
}

type dumpLink struct {
	URL        string `json:"url"`
	LastUpdate string `json:"last_update"`
}

func (c *Client) fullDump(ctx context.Context, areas []ports.HotelArea, key string, now time.Time) (*staticCache, error) {
	var link dumpLink
	if err := c.call(ctx, pathDump, map[string]any{"inventory": "all", "language": c.cfg.Language}, &link, time.Minute); err != nil {
		return nil, err
	}
	sc := &staticCache{Areas: key, DumpAt: now, Incremental: now, Hotels: map[string]dumpEntry{}}
	n, err := c.scanDump(ctx, link.URL, func(h dumpHotel) {
		if h.Deleted || h.IsClosed {
			return
		}
		if a := areaOf(areas, h.Latitude, h.Longitude); a != "" || h.ID == TestHotelID {
			sc.Hotels[h.ID] = dumpEntry{Area: a, Hotel: h}
		}
	})
	if err != nil {
		return nil, err
	}
	c.cfg.Log.Info("etg: hotel dump applied", "mode", c.Mode(), "lines", n, "kept", len(sc.Hotels), "last_update", link.LastUpdate)
	return sc, nil
}

func (c *Client) incremental(ctx context.Context, areas []ports.HotelArea, sc *staticCache, now time.Time) error {
	var link dumpLink
	if err := c.call(ctx, pathIncremental, map[string]any{"language": c.cfg.Language}, &link, time.Minute); err != nil {
		return err
	}
	changed := 0
	_, err := c.scanDump(ctx, link.URL, func(h dumpHotel) {
		if h.Deleted || h.IsClosed {
			if _, ok := sc.Hotels[h.ID]; ok {
				delete(sc.Hotels, h.ID)
				changed++
			}
			return
		}
		if a := areaOf(areas, h.Latitude, h.Longitude); a != "" || h.ID == TestHotelID {
			sc.Hotels[h.ID] = dumpEntry{Area: a, Hotel: h}
			changed++
		}
	})
	if err != nil {
		return err
	}
	sc.Incremental = now
	c.cfg.Log.Info("etg: incremental dump applied", "changed", changed, "last_update", link.LastUpdate)
	return nil
}

// scanDump streams a zstd JSON-lines dump and calls fn for every hotel.
func (c *Client) scanDump(ctx context.Context, url string, fn func(dumpHotel)) (int, error) {
	resp, err := c.dl.Stream(ctx, "GET", url, nil, nil)
	if err != nil {
		return 0, mapErr(err)
	}
	defer resp.Body.Close()
	zr, err := zstd.NewReader(resp.Body)
	if err != nil {
		return 0, fmt.Errorf("etg: dump: %w", err)
	}
	defer zr.Close()
	return scanLines(zr, fn)
}

func scanLines(r io.Reader, fn func(dumpHotel)) (int, error) {
	sc := bufio.NewScanner(r)
	sc.Buffer(make([]byte, 0, 1<<20), 64<<20) // one hotel per line; some lines are large
	n := 0
	for sc.Scan() {
		line := sc.Bytes()
		if len(line) == 0 {
			continue
		}
		var h dumpHotel
		if err := json.Unmarshal(line, &h); err != nil || h.ID == "" {
			continue // a malformed line does not spoil the dump
		}
		n++
		fn(h)
	}
	if err := sc.Err(); err != nil {
		return n, fmt.Errorf("etg: dump read: %w", err)
	}
	return n, nil
}

// ------------------------------------------------------------ search ----

type wireGuests struct {
	Adults   int   `json:"adults"`
	Children []int `json:"children"`
}

func searchBody(q ports.HotelRateQuery, lang string) map[string]any {
	rooms := make([]wireGuests, len(q.Rooms))
	for i, r := range q.Rooms {
		ch := r.Children
		if ch == nil {
			ch = []int{}
		}
		rooms[i] = wireGuests{Adults: r.Adults, Children: ch}
	}
	return map[string]any{
		"checkin": q.CheckIn.Format("2006-01-02"), "checkout": q.CheckOut.Format("2006-01-02"),
		"residency": strings.ToLower(q.Residency), "language": lang, "guests": rooms,
		"currency": strings.ToUpper(q.Currency), "timeout": searchTimeout,
	}
}

// Validate checks a query against ETG's limits (Best Practices §3.4, §3.5).
func Validate(q ports.HotelRateQuery, now time.Time) error {
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	nights := int(q.CheckOut.Sub(q.CheckIn).Hours() / 24)
	switch {
	case q.CheckIn.Before(today):
		return fmt.Errorf("%w: check-in is in the past", ports.ErrInvalidQuery)
	case q.CheckIn.Sub(today) > MaxDaysAhead*24*time.Hour:
		return fmt.Errorf("%w: check-in more than %d days ahead", ports.ErrOutOfBookingWindow, MaxDaysAhead)
	case nights < 1 || nights > MaxNights:
		return fmt.Errorf("%w: stays are 1 to %d nights", ports.ErrInvalidQuery, MaxNights)
	case len(q.Rooms) < 1 || len(q.Rooms) > MaxRooms:
		return fmt.Errorf("%w: 1 to %d rooms", ports.ErrInvalidQuery, MaxRooms)
	case len(q.Residency) != 2:
		return fmt.Errorf("%w: residency is a two-letter country code", ports.ErrInvalidQuery)
	}
	for _, r := range q.Rooms {
		if r.Adults < 1 || r.Adults > MaxAdults || len(r.Children) > MaxChildren {
			return fmt.Errorf("%w: up to %d adults and %d children per room", ports.ErrInvalidQuery, MaxAdults, MaxChildren)
		}
		for _, a := range r.Children {
			if a < 0 || a > MaxChildAge {
				return fmt.Errorf("%w: children are 0 to %d years old", ports.ErrInvalidQuery, MaxChildAge)
			}
		}
	}
	return nil
}

type wireRate struct {
	BookHash    string   `json:"book_hash"`
	MatchHash   string   `json:"match_hash"`
	DailyPrices []string `json:"daily_prices"`
	Meal        string   `json:"meal"`
	MealData    struct {
		Value        string `json:"value"`
		HasBreakfast bool   `json:"has_breakfast"`
	} `json:"meal_data"`
	RoomName       string `json:"room_name"`
	Allotment      int    `json:"allotment"`
	PaymentOptions struct {
		PaymentTypes []wirePayment `json:"payment_types"`
	} `json:"payment_options"`
}

type wirePayment struct {
	Amount               string `json:"amount"`
	ShowAmount           string `json:"show_amount"`
	CurrencyCode         string `json:"currency_code"`
	ShowCurrencyCode     string `json:"show_currency_code"`
	Type                 string `json:"type"`
	IsNeedCreditCardData bool   `json:"is_need_credit_card_data"`
	TaxData              struct {
		Taxes []struct {
			Name               string `json:"name"`
			IncludedBySupplier bool   `json:"included_by_supplier"`
			Amount             string `json:"amount"`
			CurrencyCode       string `json:"currency_code"`
		} `json:"taxes"`
	} `json:"tax_data"`
	CancellationPenalties struct {
		FreeCancellationBefore *string `json:"free_cancellation_before"`
	} `json:"cancellation_penalties"`
}

type wireHotels struct {
	Hotels []struct {
		ID    string     `json:"id"`
		HID   int64      `json:"hid"`
		Rates []wireRate `json:"rates"`
	} `json:"hotels"`
	Changes *struct {
		PriceChanged bool `json:"price_changed"`
	} `json:"changes"`
}

func num(s string) float64 {
	v, _ := strconv.ParseFloat(strings.TrimSpace(s), 64)
	return v
}

// toRate converts a wire rate. The B2B deposit payment is preferred; the
// total is show_amount (the requested currency), excluded taxes kept apart.
func toRate(w wireRate) (ports.HotelRate, bool) {
	pts := w.PaymentOptions.PaymentTypes
	if len(pts) == 0 {
		return ports.HotelRate{}, false
	}
	p := pts[0]
	for _, x := range pts {
		if x.Type == "deposit" {
			p = x
			break
		}
	}
	r := ports.HotelRate{
		BookHash: w.BookHash, MatchHash: w.MatchHash, RoomName: w.RoomName, Meal: w.MealData.Value,
		HasBreakfast: w.MealData.HasBreakfast, Total: num(p.ShowAmount), Currency: p.ShowCurrencyCode,
		PaymentType: p.Type, NeedsCard: p.IsNeedCreditCardData, Allotment: w.Allotment,
	}
	if r.Meal == "" {
		r.Meal = w.Meal
	}
	if r.Currency == "" {
		r.Total, r.Currency = num(p.Amount), p.CurrencyCode
	}
	for _, d := range w.DailyPrices {
		r.DailyPrices = append(r.DailyPrices, num(d))
	}
	for _, t := range p.TaxData.Taxes {
		r.Taxes = append(r.Taxes, ports.HotelTax{Name: t.Name, Amount: num(t.Amount), Currency: t.CurrencyCode, Included: t.IncludedBySupplier})
	}
	if s := p.CancellationPenalties.FreeCancellationBefore; s != nil && *s != "" {
		// ETG deadlines are UTC+0 without a zone suffix (§3.8).
		if t, err := time.ParseInLocation("2006-01-02T15:04:05", strings.TrimSuffix(*s, "Z"), time.UTC); err == nil {
			r.FreeCancelBy = &t
		}
	}
	return r, r.Total > 0
}

// Rates returns every rate of one hotel ("Retrieve hotelpage"), cheapest
// first. Rates are not cached: ETG asks partners to work with live data.
func (c *Client) Rates(ctx context.Context, hid int64, q ports.HotelRateQuery) ([]ports.HotelRate, error) {
	if err := Validate(q, c.cfg.Clock.Now()); err != nil {
		return nil, err
	}
	body := searchBody(q, c.cfg.Language)
	body["hid"] = hid
	var data wireHotels
	if err := c.call(ctx, pathHotelPage, body, &data, (searchTimeout+5)*time.Second); err != nil {
		return nil, err
	}
	var out []ports.HotelRate
	for _, h := range data.Hotels {
		for _, w := range h.Rates {
			if r, ok := toRate(w); ok {
				out = append(out, r)
			}
		}
	}
	sortRates(out)
	return out, nil
}

// Lowest returns the cheapest rate per hotel ("Search by hotel IDs"), in
// chunks of 300 hids. Rates from this step are approximate: book only from
// Rates (hotelpage) after the user picks the hotel (§2.1).
func (c *Client) Lowest(ctx context.Context, hids []int64, q ports.HotelRateQuery) (map[int64]ports.HotelRate, error) {
	if err := Validate(q, c.cfg.Clock.Now()); err != nil {
		return nil, err
	}
	out := map[int64]ports.HotelRate{}
	for start := 0; start < len(hids); start += serpChunk {
		end := min(start+serpChunk, len(hids))
		body := searchBody(q, c.cfg.Language)
		body["hids"] = hids[start:end]
		var data wireHotels
		if err := c.call(ctx, pathSerpHotels, body, &data, (searchTimeout+5)*time.Second); err != nil {
			return out, err
		}
		for _, h := range data.Hotels {
			for _, w := range h.Rates {
				r, ok := toRate(w)
				if cur, seen := out[h.HID]; ok && (!seen || r.Total < cur.Total) {
					out[h.HID] = r
				}
			}
		}
	}
	return out, nil
}

// Prebook confirms a hotelpage rate ("h-…") and returns the bookable rate
// ("p-…"). With priceIncreasePct > 0 ETG may substitute a rate up to that
// much dearer; PriceChanged then says so and the user must be told.
func (c *Client) Prebook(ctx context.Context, bookHash string, priceIncreasePct int) (ports.HotelPrebook, error) {
	if !strings.HasPrefix(bookHash, "h-") {
		return ports.HotelPrebook{}, fmt.Errorf("%w: prebook takes a hotelpage hash (h-…)", ports.ErrInvalidQuery)
	}
	priceIncreasePct = max(0, min(100, priceIncreasePct))
	var data wireHotels
	if err := c.call(ctx, pathPrebook, map[string]any{"hash": bookHash, "price_increase_percent": priceIncreasePct}, &data, prebookTimeout); err != nil {
		return ports.HotelPrebook{}, err
	}
	for _, h := range data.Hotels {
		for _, w := range h.Rates {
			if r, ok := toRate(w); ok {
				res := ports.HotelPrebook{Rate: r}
				if data.Changes != nil && data.Changes.PriceChanged {
					res.PriceChanged = true
				}
				return res, nil
			}
		}
	}
	return ports.HotelPrebook{}, fmt.Errorf("etg: prebook: %w", ports.ErrNotFound)
}

func sortRates(rs []ports.HotelRate) {
	sort.SliceStable(rs, func(i, j int) bool { return rs[i].Total < rs[j].Total })
}

// distance is the great-circle distance in metres.
func distance(lat1, lon1, lat2, lon2 float64) float64 {
	const r = 6371000.0
	p1, p2 := lat1*math.Pi/180, lat2*math.Pi/180
	dp, dl := (lat2-lat1)*math.Pi/180, (lon2-lon1)*math.Pi/180
	a := math.Sin(dp/2)*math.Sin(dp/2) + math.Cos(p1)*math.Cos(p2)*math.Sin(dl/2)*math.Sin(dl/2)
	return 2 * r * math.Asin(math.Sqrt(a))
}
