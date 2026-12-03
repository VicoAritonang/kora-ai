package tools

import (
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/koraai/koraai/internal/agent"
	"github.com/koraai/koraai/internal/domain"
	"github.com/koraai/koraai/internal/packagebuilder"
)

func umrahRC(special ...domain.SpecialRequest) (*agent.RunContext, uuid.UUID, uuid.UUID) {
	near, far := uuid.New(), uuid.New()
	m := func(n int) *int { return &n }
	rc := &agent.RunContext{
		Request: domain.TripRequest{Destination: &domain.Place{Code: "UMR"}, Nights: 9, Special: special},
		Stays: map[uuid.UUID]domain.StayOffer{
			near: {ID: near, Name: "Makkah: Al Marwa Rayhaan by Rotana (5 nights) + Madinah: Makarem (4 nights)", DistanceToStationM: m(260), PriceIDR: 2},
			far:  {ID: far, Name: "Makkah: Aziziyah Tower Hotel (5 nights) + Madinah: Al-Ansar (4 nights)", DistanceToStationM: m(4200), PriceIDR: 1},
		},
	}
	return rc, near, far
}

func TestTooFarOnlyForTravellersWhoCannotWalk(t *testing.T) {
	rc, near, far := umrahRC(domain.SpecialRequest{Kind: "elderly", Text: "ibu lansia"})
	if h := tooFar(rc, []uuid.UUID{near}); h != "" {
		t.Fatalf("near stay rejected: %s", h)
	}
	h := tooFar(rc, []uuid.UUID{near, far})
	if !strings.Contains(h, "Aziziyah") || !strings.Contains(h, near.String()) {
		t.Fatalf("hint should name the far stay and offer the near one: %s", h)
	}
	plain, _, far2 := umrahRC()
	if h := tooFar(plain, []uuid.UUID{far2}); h != "" {
		t.Fatalf("no walking request, no rule: %s", h)
	}
}

func TestUmrahDayPlanFollowsTheMakkahNights(t *testing.T) {
	rc, _, _ := umrahRC()
	days := func(firstMadinah int) []packagebuilder.PlanDay {
		var out []packagebuilder.PlanDay
		for i := 0; i <= 9; i++ {
			a := "Makkah"
			if i >= firstMadinah {
				a = "Madinah"
			}
			out = append(out, packagebuilder.PlanDay{DayIndex: i, Area: a})
		}
		return out
	}
	if p := umrahDayProblem(rc, days(5)); p != "" {
		t.Fatalf("a correct plan was rejected: %s", p)
	}
	if p := umrahDayProblem(rc, days(7)); !strings.Contains(p, "day 5 should be Madinah") {
		t.Fatalf("a late move should be rejected: %q", p)
	}
}

func TestCheaperWalkAsksForTheCheapestWalkableStay(t *testing.T) {
	rc, near, _ := umrahRC(domain.SpecialRequest{Kind: "elderly"})
	m := 120
	pricey := uuid.New()
	rc.Stays[pricey] = domain.StayOffer{ID: pricey, Name: "Makkah: Raffles (5 nights) + Madinah: X (4 nights)", DistanceToStationM: &m, PriceIDR: 9}
	over := []domain.Package{{Feasibility: domain.FeasibilityOverBudget}}
	if h := cheaperWalk(rc, []uuid.UUID{pricey}, over); !strings.Contains(h, near.String()) {
		t.Fatalf("should point at the cheaper walkable stay: %q", h)
	}
	if h := cheaperWalk(rc, []uuid.UUID{pricey, near}, over); h != "" {
		t.Fatalf("cheapest already passed, no loop: %q", h)
	}
	if h := cheaperWalk(rc, []uuid.UUID{pricey}, []domain.Package{{Feasibility: domain.FeasibilityFits}}); h != "" {
		t.Fatalf("a fitting package needs no hint: %q", h)
	}
}

// The fallback build (no selection from the planner) keeps the walk too.
func TestFallbackBuildKeepsTheWalk(t *testing.T) {
	rc, near, _ := umrahRC(domain.SpecialRequest{Kind: "elderly", Text: "ibu lansia"})
	in := BuilderInput(rc, nil, packagebuilder.Policy{}, time.Now())
	if len(in.Stays) != 1 || in.Stays[0].ID != near {
		t.Fatalf("fallback should keep only the walkable stay: %+v", in.Stays)
	}
	plain, _, _ := umrahRC()
	if in := BuilderInput(plain, nil, packagebuilder.Policy{}, time.Now()); len(in.Stays) != 2 {
		t.Fatalf("no walking request, every stay: %d", len(in.Stays))
	}
}
