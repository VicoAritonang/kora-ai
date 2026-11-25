package etg

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/koraai/koraai/internal/ports"
)

type clock struct{ t time.Time }

func (c *clock) Now() time.Time { return c.t }

var areas = []ports.HotelArea{
	{Code: "MAK", Lat: 21.4225, Lon: 39.8262, RadiusM: 6000},
	{Code: "MED", Lat: 24.4672, Lon: 39.6111, RadiusM: 6000},
}

func quiet() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func mockClient(ck *clock) *Client {
	return New(Config{Mode: "mock", Clock: ck, Log: quiet()})
}

func byID(hs []ports.HotelStatic) map[string]ports.HotelStatic {
	m := map[string]ports.HotelStatic{}
	for _, h := range hs {
		m[h.ID] = h
	}
	return m
}

func TestMockStaticKeepsOnlyTheAreasAndTheTestHotel(t *testing.T) {
	c := mockClient(&clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)})
	hs, err := c.Static(context.Background(), areas)
	if err != nil {
		t.Fatal(err)
	}
	if len(hs) < 300 {
		t.Fatalf("static hotels = %d", len(hs))
	}
	m := byID(hs)
	test, ok := m[TestHotelID]
	if !ok || test.HID != 8473727 || test.Area != "" {
		t.Fatalf("test hotel = %+v (must be kept, outside every area)", test)
	}
	sw := m["swissotel_makkah"]
	if sw.Area != "MAK" || sw.HID == 0 || sw.CheckIn != "16:00" || len(sw.Policies) == 0 || len(sw.Amenities) == 0 {
		t.Fatalf("swissotel = %+v", sw)
	}
	for _, h := range hs {
		if h.ID != TestHotelID && h.Area == "" {
			t.Fatalf("%s outside the areas was kept", h.ID)
		}
	}
	// Only Madinah asked: no Makkah hotel comes back.
	hs, _ = c.Static(context.Background(), areas[1:])
	for _, h := range hs {
		if h.Area == "MAK" {
			t.Fatalf("makkah hotel %s with only MED asked", h.ID)
		}
	}
}

func TestIncrementalDumpAppliesUpdatesAndDeletes(t *testing.T) {
	ck := &clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)}
	c := mockClient(ck)
	hs, _ := c.Static(context.Background(), areas)
	if _, ok := byID(hs)["misfalah_garden_hotel"]; !ok {
		t.Fatal("misfalah missing from the full dump")
	}
	ck.t = ck.t.Add(25 * time.Hour)
	hs, err := c.Static(context.Background(), areas)
	if err != nil {
		t.Fatal(err)
	}
	m := byID(hs)
	if _, ok := m["misfalah_garden_hotel"]; ok {
		t.Fatal("deleted hotel still present after the incremental dump")
	}
	if m["swissotel_makkah"].CheckIn != "15:00" {
		t.Fatalf("update not applied: %+v", m["swissotel_makkah"].CheckIn)
	}
}

func query(in time.Time, nights int, rooms ...ports.HotelGuests) ports.HotelRateQuery {
	if len(rooms) == 0 {
		rooms = []ports.HotelGuests{{Adults: 2}}
	}
	return ports.HotelRateQuery{CheckIn: in, CheckOut: in.AddDate(0, 0, nights), Rooms: rooms, Residency: "id", Currency: "USD", Language: "en"}
}

// hidWithRates finds a hotel that is not sold out on the dates.
func hidWithRates(t *testing.T, c *Client, q ports.HotelRateQuery) (int64, []ports.HotelRate) {
	t.Helper()
	hs, _ := c.Static(context.Background(), areas)
	for _, h := range hs {
		if h.Area != "MAK" {
			continue
		}
		rs, err := c.Rates(context.Background(), h.HID, q)
		if err != nil {
			t.Fatal(err)
		}
		if len(rs) > 2 {
			return h.HID, rs
		}
	}
	t.Fatal("no hotel with rates")
	return 0, nil
}

func TestRatesFollowETGRules(t *testing.T) {
	ck := &clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)}
	c := mockClient(ck)
	q := query(time.Date(2027, 1, 12, 0, 0, 0, 0, time.UTC), 3)
	_, rs := hidWithRates(t, c, q)
	for i, r := range rs {
		if !strings.HasPrefix(r.BookHash, "h-") || r.Currency != "USD" || r.RoomName == "" || r.Meal == "" || r.PaymentType != "deposit" {
			t.Fatalf("rate %d = %+v", i, r)
		}
		if i > 0 && r.Total < rs[i-1].Total {
			t.Fatal("rates not cheapest first")
		}
		sum := 0.0
		for _, d := range r.DailyPrices {
			sum += d
		}
		if len(r.DailyPrices) != 3 || math.Abs(sum-r.Total) > 0.05 {
			t.Fatalf("daily %v vs total %.2f", r.DailyPrices, r.Total)
		}
		excluded := 0
		for _, tx := range r.Taxes {
			if !tx.Included {
				excluded++
			}
		}
		if excluded == 0 {
			t.Fatalf("municipality fee should be returned apart: %+v", r.Taxes)
		}
		if r.FreeCancelBy != nil && (r.FreeCancelBy.Location() != time.UTC || !r.FreeCancelBy.Before(q.CheckIn)) {
			t.Fatalf("free cancellation %v", r.FreeCancelBy)
		}
	}
	// A party of five needs a family room: every rate fits it or none is offered.
	big := query(q.CheckIn, 2, ports.HotelGuests{Adults: 3, Children: []int{8, 10}})
	if hid, _ := hidWithRates(t, c, q); hid != 0 {
		rs, err := c.Rates(context.Background(), hid, big)
		if err != nil {
			t.Fatal(err)
		}
		for _, r := range rs {
			if r.RoomName != "Family Suite" {
				t.Fatalf("%q offered to a party of five", r.RoomName)
			}
		}
	}
}

func TestRamadanCostsMore(t *testing.T) {
	c := mockClient(&clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)})
	normal := query(time.Date(2027, 1, 12, 0, 0, 0, 0, time.UTC), 2) // Tue–Thu
	hid, rs := hidWithRates(t, c, normal)
	ram, err := c.Rates(context.Background(), hid, query(time.Date(2027, 3, 2, 0, 0, 0, 0, time.UTC), 2))
	if err != nil {
		t.Fatal(err)
	}
	if len(ram) > 0 && ram[0].Total < rs[0].Total*2 {
		t.Fatalf("last ten nights of Ramadan %.2f vs January %.2f", ram[0].Total, rs[0].Total)
	}
}

func TestPrebookTurnsHotelpageHashIntoBookHash(t *testing.T) {
	c := mockClient(&clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)})
	_, rs := hidWithRates(t, c, query(time.Date(2027, 1, 12, 0, 0, 0, 0, time.UTC), 3))
	confirmed, changed := 0, 0
	for _, r := range rs {
		pb, err := c.Prebook(context.Background(), r.BookHash, 10)
		if errors.Is(err, ports.ErrNotFound) {
			continue // sold in the meantime: the user is asked to pick another rate
		}
		if err != nil {
			t.Fatal(err)
		}
		confirmed++
		if !strings.HasPrefix(pb.Rate.BookHash, "p-") || pb.Rate.RoomName != r.RoomName {
			t.Fatalf("prebook = %+v", pb.Rate)
		}
		if pb.PriceChanged {
			changed++
			if pb.Rate.Total <= r.Total || pb.Rate.Total > r.Total*1.10+0.01 {
				t.Fatalf("price change %.2f → %.2f outside 10%%", r.Total, pb.Rate.Total)
			}
		} else if math.Abs(pb.Rate.Total-r.Total) > 0.01 {
			t.Fatalf("price moved without price_changed: %.2f → %.2f", r.Total, pb.Rate.Total)
		}
		// With no increase allowed the price never rises.
		if pb0, err := c.Prebook(context.Background(), r.BookHash, 0); err == nil && pb0.Rate.Total > r.Total+0.01 {
			t.Fatal("price rose with price_increase_percent=0")
		}
	}
	if confirmed == 0 {
		t.Fatal("no rate could be prebooked")
	}
	if _, err := c.Prebook(context.Background(), "p-abc", 0); !errors.Is(err, ports.ErrInvalidQuery) {
		t.Fatalf("prebook of a p- hash: %v", err)
	}
}

func TestLowestGivesOneRatePerHotel(t *testing.T) {
	c := mockClient(&clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)})
	hs, _ := c.Static(context.Background(), areas)
	var hids []int64
	for _, h := range hs {
		hids = append(hids, h.HID)
	}
	q := query(time.Date(2027, 1, 12, 0, 0, 0, 0, time.UTC), 2)
	low, err := c.Lowest(context.Background(), hids, q) // > 300: two chunks
	if err != nil {
		t.Fatal(err)
	}
	if len(low) < len(hids)/2 {
		t.Fatalf("lowest for %d of %d hotels", len(low), len(hids))
	}
	for hid, r := range low {
		rs, _ := c.Rates(context.Background(), hid, q)
		if len(rs) > 0 && math.Abs(rs[0].Total-r.Total) > 0.01 {
			t.Fatalf("hid %d: serp %.2f, hotelpage %.2f", hid, r.Total, rs[0].Total)
		}
		break
	}
}

func TestValidateUsesETGLimits(t *testing.T) {
	now := time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)
	in := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	ok := query(in, 3)
	if err := Validate(ok, now); err != nil {
		t.Fatal(err)
	}
	bad := []ports.HotelRateQuery{
		query(time.Date(2026, 11, 20, 0, 0, 0, 0, time.UTC), 2),          // past
		query(in, 31),                                                    // > 30 nights
		query(in.AddDate(0, 0, 740), 2),                                  // > 730 days ahead
		query(in, 2, ports.HotelGuests{Adults: 7}),                       // > 6 adults
		query(in, 2, ports.HotelGuests{Adults: 2, Children: []int{18}}),  // 18 is an adult
		query(in, 2, ports.HotelGuests{Adults: 1, Children: []int{1, 2, 3, 4, 5}}),
	}
	noRes := ok
	noRes.Residency = ""
	bad = append(bad, noRes)
	for i, q := range bad {
		if Validate(q, now) == nil {
			t.Fatalf("case %d accepted", i)
		}
	}
}

func TestLiveErrorsMapToPortErrors(t *testing.T) {
	var auth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		switch {
		case strings.Contains(r.URL.Path, "/search/hp/"):
			w.WriteHeader(400)
			_, _ = io.WriteString(w, `{"data":null,"status":"error","error":"invalid_params"}`)
		case strings.Contains(r.URL.Path, "/prebook/"):
			_, _ = io.WriteString(w, `{"data":null,"status":"error","error":"no_available_rates"}`)
		default:
			w.WriteHeader(401)
			_, _ = io.WriteString(w, `{"data":null,"status":"error","error":"incorrect_credentials"}`)
		}
	}))
	defer srv.Close()
	c := New(Config{Mode: "live", BaseURL: srv.URL, KeyID: "1234", APIKey: "secret", Clock: &clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)}, Log: quiet()})
	_, err := c.Rates(context.Background(), 1, query(time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), 2))
	if !errors.Is(err, ports.ErrInvalidQuery) || !strings.Contains(err.Error(), "invalid_params") {
		t.Fatalf("hp: %v", err)
	}
	if auth != "Basic MTIzNDpzZWNyZXQ=" { // 1234:secret
		t.Fatalf("auth header %q", auth)
	}
	if _, err := c.Prebook(context.Background(), "h-x", 0); !errors.Is(err, ports.ErrNotFound) {
		t.Fatalf("prebook: %v", err)
	}
	if _, err := c.Static(context.Background(), areas); !errors.Is(err, ports.ErrUnavailable) {
		t.Fatalf("static: %v", err)
	}
}

func TestLiveStaticIsCachedOnDisk(t *testing.T) {
	dir := t.TempDir()
	ck := &clock{time.Date(2026, 11, 24, 8, 0, 0, 0, time.UTC)}
	live := func(tr http.RoundTripper) *Client {
		c := New(Config{Mode: "live", BaseURL: MockBaseURL, KeyID: "k", APIKey: "s", CacheDir: dir, Clock: ck, Log: quiet()})
		c.api.HTTP.Transport, c.dl.HTTP.Transport = tr, tr
		return c
	}
	first, err := live(NewMock(ck)).Static(context.Background(), areas)
	if err != nil {
		t.Fatal(err)
	}
	// A new process with ETG unreachable starts from the cache.
	down := roundTrip(func(*http.Request) (*http.Response, error) { return nil, errors.New("network down") })
	ck.t = ck.t.Add(time.Hour)
	again, err := live(down).Static(context.Background(), areas)
	if err != nil || len(again) != len(first) {
		t.Fatalf("from cache: %d hotels, err %v", len(again), err)
	}
	// Past a week the full dump is due; failing, the cache still answers.
	ck.t = ck.t.Add(8 * 24 * time.Hour)
	stale, err := live(down).Static(context.Background(), areas)
	if err != nil || len(stale) != len(first) {
		t.Fatalf("stale cache: %d hotels, err %v", len(stale), err)
	}
}

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
