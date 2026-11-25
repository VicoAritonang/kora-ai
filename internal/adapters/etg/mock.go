package etg

import (
	"bytes"
	"embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"math"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/klauspost/compress/zstd"

	"github.com/koraai/koraai/internal/platform"
)

// MockBaseURL is where the in-process fake ETG answers (never resolved).
const MockBaseURL = "https://etg-mock.invalid"

//go:embed mockdata/dump.jsonl mockdata/incremental.jsonl
var mockFiles embed.FS

// Mock is a fake ETG API v3 for development without keys. It answers the
// endpoints the client uses with ETG's response shapes: the hotel dump and
// incremental dump (zstd JSON lines, from scripts/etg-mock-dump.mjs),
// hotel info, search by hotel IDs, hotelpage and prebook. Prices are
// invented but deterministic (stars, distance to the mosque, season), so the
// same search gives the same rates.
type Mock struct {
	Clock platform.Clock

	once   sync.Once
	hotels map[int64]mockHotel
	byID   map[string]int64
	dump   []byte // zstd
	incr   []byte // zstd
}

type mockHotel struct {
	ID    string  `json:"id"`
	HID   int64   `json:"hid"`
	Name  string  `json:"name"`
	Lat   float64 `json:"latitude"`
	Lon   float64 `json:"longitude"`
	Stars float64 `json:"star_rating"`
	Raw   json.RawMessage
}

// NewMock returns the fake ETG; it is an http.RoundTripper.
func NewMock(clock platform.Clock) *Mock {
	if clock == nil {
		clock = platform.SystemClock{}
	}
	return &Mock{Clock: clock}
}

func (m *Mock) load() {
	m.once.Do(func() {
		m.hotels, m.byID = map[int64]mockHotel{}, map[string]int64{}
		raw, _ := mockFiles.ReadFile("mockdata/dump.jsonl")
		for _, line := range bytes.Split(raw, []byte("\n")) {
			var h mockHotel
			if len(line) == 0 || json.Unmarshal(line, &h) != nil {
				continue
			}
			h.Raw = append(json.RawMessage(nil), line...)
			m.hotels[h.HID], m.byID[h.ID] = h, h.HID
		}
		incr, _ := mockFiles.ReadFile("mockdata/incremental.jsonl")
		m.dump, m.incr = zst(raw), zst(incr)
	})
}

func zst(b []byte) []byte {
	enc, err := zstd.NewWriter(nil, zstd.WithEncoderLevel(zstd.SpeedFastest))
	if err != nil {
		return nil
	}
	defer enc.Close()
	return enc.EncodeAll(b, nil)
}

// RoundTrip serves a request in process.
func (m *Mock) RoundTrip(r *http.Request) (*http.Response, error) {
	m.load()
	rec := httptest.NewRecorder()
	m.serve(rec, r)
	res := rec.Result()
	res.Request = r
	return res, nil
}

func mockOK(w http.ResponseWriter, data any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"data": data, "status": "ok", "error": nil, "debug": map[string]any{"mock": true}})
}

func mockErr(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"data": nil, "status": "error", "error": code})
}

func (m *Mock) serve(w http.ResponseWriter, r *http.Request) {
	path := r.URL.Path
	if strings.HasPrefix(path, "/dumps/") {
		w.Header().Set("Content-Type", "application/zstd")
		if strings.Contains(path, "incremental") {
			_, _ = w.Write(m.incr)
		} else {
			_, _ = w.Write(m.dump)
		}
		return
	}
	if !strings.HasPrefix(r.Header.Get("Authorization"), "Basic ") {
		mockErr(w, 401, "no_auth_header")
		return
	}
	if r.Method != http.MethodPost {
		mockErr(w, 405, "unexpected_method")
		return
	}
	var body map[string]any
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		mockErr(w, 400, "decoding_json")
		return
	}
	now := m.Clock.Now()
	switch path {
	case pathDump:
		mockOK(w, map[string]any{"url": MockBaseURL + "/dumps/partner_feed_en_v3.jsonl.zst", "last_update": now.Add(-48 * time.Hour).Format(time.RFC3339)})
	case pathIncremental:
		mockOK(w, map[string]any{"url": MockBaseURL + "/dumps/incremental_en_v3.jsonl.zst", "last_update": now.Add(-6 * time.Hour).Format(time.RFC3339)})
	case pathInfo:
		h, ok := m.find(body)
		if !ok {
			mockErr(w, 404, "hotel_not_found")
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"data":%s,"status":"ok","error":null}`, h.Raw)
	case pathSerpHotels, pathHotelPage:
		q, err := parseMockQuery(body)
		if err != nil {
			mockErr(w, 400, "invalid_params")
			return
		}
		var ids []int64
		if path == pathHotelPage {
			h, ok := m.find(body)
			if !ok {
				mockErr(w, 404, "hotel_not_found")
				return
			}
			ids = []int64{h.HID}
		} else {
			for _, v := range asSlice(body["hids"]) {
				if f, ok := v.(float64); ok {
					ids = append(ids, int64(f))
				}
			}
			if len(ids) == 0 || len(ids) > serpChunk {
				mockErr(w, 400, "invalid_params")
				return
			}
		}
		var hotels []map[string]any
		for _, id := range ids {
			h, ok := m.hotels[id]
			if !ok {
				continue
			}
			rates := m.rates(h, q, now)
			if path == pathSerpHotels && len(rates) > 2 {
				rates = rates[:2] // the first step shows one or two lowest rates
			}
			for _, x := range rates {
				delete(x, "_room")
			}
			if len(rates) > 0 {
				hotels = append(hotels, map[string]any{"id": h.ID, "hid": h.HID, "rates": rates})
			}
		}
		if hotels == nil {
			hotels = []map[string]any{}
		}
		mockOK(w, map[string]any{"hotels": hotels, "total_hotels": len(hotels)})
	case pathPrebook:
		hash, _ := body["hash"].(string)
		pct, _ := body["price_increase_percent"].(float64)
		q, hid, room, ok := decodeHash(hash)
		h, found := m.hotels[hid]
		if !ok || !found {
			mockErr(w, 400, "invalid_params")
			return
		}
		rates := m.rates(h, q, now)
		var rate map[string]any
		for _, x := range rates {
			if x["_room"] == room {
				rate = x
			}
		}
		if rate == nil {
			mockErr(w, 404, "rate_not_found")
			return
		}
		s := seed(hash)
		if s%13 == 0 {
			mockErr(w, 404, "no_available_rates") // sold in the meantime
			return
		}
		changed := false
		if s%4 == 0 && pct >= 4 {
			// The rate went up a little; ETG substitutes within the allowed increase.
			rate = scaleRate(rate, 1.04)
			changed = true
		}
		delete(rate, "_room")
		rate["book_hash"] = "p-" + strings.TrimPrefix(hash, "h-")
		mockOK(w, map[string]any{"hotels": []any{map[string]any{"id": h.ID, "hid": h.HID, "rates": []any{rate}}}, "changes": map[string]any{"price_changed": changed}})
	default:
		mockErr(w, 404, "endpoint_not_found")
	}
}

func (m *Mock) find(body map[string]any) (mockHotel, bool) {
	if f, ok := body["hid"].(float64); ok {
		h, found := m.hotels[int64(f)]
		return h, found
	}
	if id, ok := body["id"].(string); ok {
		if hid, found := m.byID[id]; found {
			return m.hotels[hid], true
		}
	}
	return mockHotel{}, false
}

func asSlice(v any) []any {
	s, _ := v.([]any)
	return s
}

type mockQuery struct {
	In       string  `json:"in"`
	Out      string  `json:"out"`
	Rooms    [][]int `json:"rooms"` // [adults, childAges…]
	Currency string  `json:"cur"`
	Res      string  `json:"res"`

	checkIn time.Time
	nights  int
}

func parseMockQuery(body map[string]any) (mockQuery, error) {
	q := mockQuery{}
	q.In, _ = body["checkin"].(string)
	q.Out, _ = body["checkout"].(string)
	q.Currency, _ = body["currency"].(string)
	q.Res, _ = body["residency"].(string)
	for _, g := range asSlice(body["guests"]) {
		gm, _ := g.(map[string]any)
		a, _ := gm["adults"].(float64)
		room := []int{int(a)}
		for _, c := range asSlice(gm["children"]) {
			if f, ok := c.(float64); ok {
				room = append(room, int(f))
			}
		}
		q.Rooms = append(q.Rooms, room)
	}
	return q, q.finish()
}

func (q *mockQuery) finish() error {
	in, err1 := time.Parse("2006-01-02", q.In)
	out, err2 := time.Parse("2006-01-02", q.Out)
	if err1 != nil || err2 != nil || !out.After(in) || len(q.Rooms) == 0 || len(q.Res) != 2 {
		return fmt.Errorf("invalid")
	}
	q.checkIn, q.nights = in, int(out.Sub(in).Hours()/24)
	if q.nights > MaxNights {
		return fmt.Errorf("invalid")
	}
	if q.Currency == "" {
		q.Currency = "USD"
	}
	return nil
}

// The book hash carries the query so prebook can price the same rate.
func encodeHash(q mockQuery, hid int64, room string) string {
	b, _ := json.Marshal(struct {
		Q    mockQuery `json:"q"`
		HID  int64     `json:"h"`
		Room string    `json:"r"`
	}{q, hid, room})
	return "h-" + base64.RawURLEncoding.EncodeToString(b)
}

func decodeHash(hash string) (mockQuery, int64, string, bool) {
	var v struct {
		Q    mockQuery `json:"q"`
		HID  int64     `json:"h"`
		Room string    `json:"r"`
	}
	b, err := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(hash, "h-"))
	if err != nil || json.Unmarshal(b, &v) != nil || v.Q.finish() != nil {
		return mockQuery{}, 0, "", false
	}
	return v.Q, v.HID, v.Room, true
}

func seed(parts ...any) uint32 {
	f := fnv.New32a()
	_, _ = fmt.Fprint(f, parts...)
	return f.Sum32()
}

// Display rates per USD for the mock (SAR is pegged at 3.75).
var mockFX = map[string]float64{"USD": 1, "SAR": 3.75, "EUR": 0.92, "GBP": 0.79, "IDR": 16300, "MYR": 4.45}

var mosques = [][2]float64{{21.4225, 39.8262}, {24.4672, 39.6111}}

type mockRoom struct {
	key, name string
	cap       int
	factor    float64
	minStars  float64
	nearOnly  bool
}

var mockRooms = []mockRoom{
	{"dbl", "Standard Double Room", 2, 1.0, 0, false},
	{"twn", "Standard Twin Room", 2, 1.0, 0, false},
	{"trp", "Triple Room", 3, 1.3, 0, false},
	{"qad", "Quadruple Room", 4, 1.55, 0, false},
	{"hvw", "Deluxe Room with Haram View", 2, 1.65, 5, true},
	{"fam", "Family Suite", 5, 2.1, 4, false},
}

// season is the mock's nightly multiplier: Ramadan (the last ten nights
// most), Hajj, school holidays and the weekend (Thursday/Friday).
func season(d time.Time, makkah bool) float64 {
	in := func(a, b string) bool {
		s, _ := time.Parse("2006-01-02", a)
		e, _ := time.Parse("2006-01-02", b)
		return !d.Before(s) && !d.After(e)
	}
	f := 1.0
	switch {
	case in("2027-02-27", "2027-03-09"), in("2028-02-16", "2028-02-26"):
		f = 3.0
	case in("2027-02-08", "2027-02-26"), in("2028-01-28", "2028-02-15"):
		f = 2.1
	case in("2027-05-10", "2027-05-20"), in("2028-04-28", "2028-05-08"):
		if makkah {
			f = 2.6
		} else {
			f = 1.6
		}
	case d.Month() == time.December && d.Day() >= 15, d.Month() == time.January && d.Day() <= 10:
		f = 1.25
	}
	if wd := d.Weekday(); wd == time.Thursday || wd == time.Friday {
		f *= 1.1
	}
	return f
}

func round2(f float64) float64 { return math.Round(f*100) / 100 }

func money(f float64) string { return fmt.Sprintf("%.2f", f) }

// rates prices every room type that fits the party, cheapest first.
func (m *Mock) rates(h mockHotel, q mockQuery, now time.Time) []map[string]any {
	if seed(h.HID, q.In)%9 == 0 {
		return nil // sold out on these dates
	}
	stars := h.Stars
	if stars == 0 {
		stars = 3
	}
	base := map[int]float64{1: 30, 2: 38, 3: 62, 4: 115, 5: 240}[int(math.Round(math.Max(1, math.Min(5, stars))))]
	d, makkah := math.MaxFloat64, false
	for i, mo := range mosques {
		if x := distance(mo[0], mo[1], h.Lat, h.Lon); x < d {
			d, makkah = x, i == 0
		}
	}
	switch {
	case d < 450:
		base *= 1.9
	case d < 900:
		base *= 1.35
	case d < 1600:
		base *= 1.0
	case d < 3000:
		base *= 0.8
	default:
		base *= 0.65
	}
	base *= 0.85 + float64(h.HID%31)/100
	fx, ok := mockFX[strings.ToUpper(q.Currency)]
	if !ok {
		fx = 1
		q.Currency = "USD"
	}
	cur := strings.ToUpper(q.Currency)

	var out []map[string]any
	for _, rm := range mockRooms {
		if stars < rm.minStars || (rm.nearOnly && d > 600) {
			continue
		}
		fits := true
		for _, room := range q.Rooms {
			people := room[0]
			for _, age := range room[1:] {
				if age >= 6 {
					people++
				}
			}
			if people > rm.cap || room[0] > rm.cap {
				fits = false
			}
		}
		if !fits {
			continue
		}
		meals := []string{"nomeal", "breakfast"}
		if stars >= 5 {
			meals = append(meals, "half-board")
		}
		for _, meal := range meals {
			for _, refundable := range []bool{true, false} {
				if !refundable && meal != "nomeal" {
					continue
				}
				if seed(h.HID, rm.key, meal, q.In)%5 == 0 {
					continue // not every combination is sold every day
				}
				var daily []float64
				total := 0.0
				for n := 0; n < q.nights; n++ {
					night := q.checkIn.AddDate(0, 0, n)
					p := base * rm.factor * season(night, makkah)
					for _, room := range q.Rooms {
						adults := float64(room[0])
						if meal == "breakfast" {
							p += 12 * adults
						}
						if meal == "half-board" {
							p += 38 * adults
						}
						for _, age := range room[1:] {
							if age >= 6 {
								p += 15
							}
						}
					}
					if !refundable {
						p *= 0.9
					}
					p = round2(p * float64(len(q.Rooms)) * fx)
					daily = append(daily, p)
					total += p
				}
				total = round2(total)
				var free any
				if refundable {
					deadline := time.Date(q.checkIn.Year(), q.checkIn.Month(), q.checkIn.Day(), 9, 0, 0, 0, time.UTC).AddDate(0, 0, -3)
					if deadline.After(now) {
						free = deadline.Format("2006-01-02T15:04:05")
					} else {
						refundable = false
					}
				}
				room := fmt.Sprintf("%s:%s:%t", rm.key, meal, refundable)
				dailyS := make([]string, len(daily))
				for i, x := range daily {
					dailyS[i] = money(x)
				}
				policies := []map[string]any{}
				if free != nil {
					policies = append(policies,
						map[string]any{"start_at": nil, "end_at": free, "amount_charge": "0.00", "amount_show": "0.00"},
						map[string]any{"start_at": free, "end_at": nil, "amount_charge": money(total), "amount_show": money(total)})
				} else {
					policies = append(policies, map[string]any{"start_at": nil, "end_at": nil, "amount_charge": money(total), "amount_show": money(total)})
				}
				sar := mockFX["SAR"] / fx
				out = append(out, map[string]any{
					"_room":        room,
					"book_hash":    encodeHash(q, h.HID, room),
					"match_hash":   fmt.Sprintf("m-%08x", seed(h.HID, room, q.In, q.Out)),
					"daily_prices": dailyS,
					"meal":         meal,
					"meal_data":    map[string]any{"value": meal, "has_breakfast": meal != "nomeal", "no_child_meal": true},
					"room_name":    rm.name,
					"allotment":    1 + int(seed(h.HID, room)%5),
					"payment_options": map[string]any{"payment_types": []any{map[string]any{
						"amount": money(total), "show_amount": money(total), "currency_code": cur, "show_currency_code": cur,
						"by": nil, "is_need_credit_card_data": false, "is_need_cvc": false, "type": "deposit",
						"vat_data": map[string]any{"included": true, "applied": true, "amount": money(total * 15 / 115), "currency_code": cur, "value": "15.00"},
						"tax_data": map[string]any{"taxes": []any{
							map[string]any{"name": "vat", "included_by_supplier": true, "amount": money(total * 15 / 115), "currency_code": cur},
							map[string]any{"name": "municipality_fee", "included_by_supplier": false, "amount": money(round2(total * 0.025 * sar)), "currency_code": "SAR"},
						}},
						"cancellation_penalties": map[string]any{"policies": policies, "free_cancellation_before": free},
					}}},
				})
			}
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return totalOf(out[i]) < totalOf(out[j]) })
	return out
}

func totalOf(r map[string]any) float64 {
	pt := r["payment_options"].(map[string]any)["payment_types"].([]any)[0].(map[string]any)
	return num(pt["show_amount"].(string))
}

// scaleRate returns a copy of a mock rate with every price multiplied by f.
func scaleRate(r map[string]any, f float64) map[string]any {
	b, _ := json.Marshal(r)
	var c map[string]any
	_ = json.Unmarshal(b, &c)
	pt := c["payment_options"].(map[string]any)["payment_types"].([]any)[0].(map[string]any)
	total := round2(num(pt["show_amount"].(string)) * f)
	pt["amount"], pt["show_amount"] = money(total), money(total)
	var daily []any
	for _, d := range c["daily_prices"].([]any) {
		daily = append(daily, money(round2(num(d.(string))*f)))
	}
	c["daily_prices"] = daily
	for _, t := range pt["tax_data"].(map[string]any)["taxes"].([]any) {
		tm := t.(map[string]any)
		tm["amount"] = money(round2(num(tm["amount"].(string)) * f))
	}
	return c
}
