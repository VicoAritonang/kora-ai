package sandbox

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/koraai/koraai/internal/domain"
	"github.com/koraai/koraai/internal/ports"
	"github.com/koraai/koraai/internal/reference"
)

type fixedClock struct{ t time.Time }

func (c fixedClock) Now() time.Time { return c.t }

func saudiSuppliers() *Suppliers {
	s := New(fixedClock{time.Date(2026, 11, 16, 9, 0, 0, 0, time.UTC)}, 330, 30*time.Minute, time.Hour)
	s.Latency = 0
	return s
}

func TestSaudiFlights_UmrahIsOpenJaw(t *testing.T) {
	s := saudiSuppliers()
	offers, err := s.Search(context.Background(), ports.FlightQuery{
		Origin: "LHR", Destination: reference.UmrahCode, Pax: domain.Pax{Adults: 2}, MaxStops: 1,
		DepartDate: domain.Date{Year: 2027, Month: 3, Day: 10}, ReturnDate: domain.Date{Year: 2027, Month: 3, Day: 20},
	})
	if err != nil || len(offers) < 3 {
		t.Fatalf("%d offers, err %v", len(offers), err)
	}
	for _, o := range offers {
		if to := o.Outbound[len(o.Outbound)-1].To; to != "JED" {
			t.Errorf("%s outbound lands in %s, want JED", o.Carriers(), to)
		}
		if from := o.Inbound[0].From; from != "MED" {
			t.Errorf("%s inbound leaves from %s, want MED", o.Carriers(), from)
		}
		if o.Price.Amount <= 0 || !o.Outbound[0].ArriveAt.After(o.Outbound[0].DepartAt) {
			t.Errorf("bad offer %+v", o)
		}
	}
}

func TestSaudiFlights_RamadanCostsMore(t *testing.T) {
	s := saudiSuppliers()
	cheapest := func(d domain.Date) int64 {
		offers, err := s.Search(context.Background(), ports.FlightQuery{Origin: "CGK", Destination: "JED", Pax: domain.Pax{Adults: 1}, MaxStops: 1, DepartDate: d, ReturnDate: d.AddDays(9)})
		if err != nil || len(offers) == 0 {
			t.Fatalf("no offers for %s: %v", d, err)
		}
		var low int64
		for _, o := range offers {
			if o.Price.Currency == "USD" && (low == 0 || o.Price.Amount < low) {
				low = o.Price.Amount
			}
		}
		return low
	}
	if r, n := cheapest(domain.Date{Year: 2027, Month: 3, Day: 1}), cheapest(domain.Date{Year: 2027, Month: 9, Day: 15}); r <= n {
		t.Errorf("Ramadan fare %d not above ordinary %d", r, n)
	}
}

func TestSaudiStays_UmrahBundlesSplitNights(t *testing.T) {
	s := saudiSuppliers()
	in := domain.Date{Year: 2027, Month: 3, Day: 11}
	stays, err := s.SearchStays(context.Background(), ports.StayQuery{City: reference.UmrahCode, CheckIn: in, CheckOut: in.AddDays(9), Guests: domain.Pax{Adults: 2}})
	if err != nil || len(stays) < 10 {
		t.Fatalf("%d stays, err %v", len(stays), err)
	}
	for _, o := range stays {
		if !strings.Contains(o.Name, "Makkah:") || !strings.Contains(o.Name, "(5 nights) + Madinah:") || o.PriceTotal.Currency != "SAR" {
			t.Fatalf("bundle %q %v", o.Name, o.PriceTotal)
		}
	}
	mak, err := s.SearchStays(context.Background(), ports.StayQuery{City: "MAK", Area: "Clock Tower", CheckIn: in, CheckOut: in.AddDays(3), Guests: domain.Pax{Adults: 1}})
	if err != nil || len(mak) == 0 {
		t.Fatalf("Clock Tower: %d, %v", len(mak), err)
	}
	for _, o := range mak {
		// The partner towers measure to the mosque building's edge (across the plaza): up to ~400 m.
		if o.DistanceToStationM == nil || *o.DistanceToStationM > 450 {
			t.Errorf("%s is %v m from the Haram", o.Name, o.DistanceToStationM)
		}
	}
}
