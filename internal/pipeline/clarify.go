package pipeline

import (
	"context"
	"fmt"
	"time"

	"github.com/koraai/koraai/internal/domain"
	"github.com/koraai/koraai/internal/locale"
	"github.com/koraai/koraai/internal/platform"
	"github.com/koraai/koraai/internal/reference"
)

func jakarta() *time.Location { return platform.Jakarta }

// clarify applies FR-3: required is budget OR destination; everything else
// is assumed, recorded and shown. Markets whose travellers fly from anywhere
// (Saudi) also ask once for the departure airport, in the same question. It
// never asks twice in a row. It returns true when the run should end with a
// question.
func (r *Runner) clarify(ctx context.Context, st *runState) (bool, error) {
	s := &st.state
	m := r.d.Cfg.Market
	var missing []string
	switch {
	case s.Destination == nil && s.Budget == nil:
		if !s.LastTurnClarified {
			missing = append(missing, "budget_or_destination")
			break
		}
		// Second turn without either: assume the flagship destination.
		dest, _ := reference.DestinationCity(m.DefaultDestination)
		s.Destination = &domain.Place{Code: dest.Code, Label: dest.Label, Level: "city"}
		s.SetAssumption(domain.Assumption{Slot: "destination", Value: dest.Label, Source: "default",
			Reason: st.t("Belum ada tujuan atau budget; dipakai "+dest.Label+" sebagai contoh.", "No destination or budget yet; "+dest.Label+" is used as an example.")})
		st.route.Intent = domain.IntentPlanTrip
	case s.Destination == nil && s.Budget != nil:
		st.route.Intent = domain.IntentBudgetToDestination
	case s.Destination != nil && st.route.Intent == domain.IntentBudgetToDestination:
		st.route.Intent = domain.IntentPlanTrip
	}
	if m.AskOrigin && s.Origin == nil && st.user.HomeCityCode == nil && !s.LastTurnClarified {
		missing = append(missing, "origin")
	}
	if len(missing) > 0 {
		st.clarifyMissing = missing
		st.emit(ctx, "clarify.decided", false, "clarify", map[string]any{"decision": "ask", "missing": missing}, nil)
		return true, nil
	}
	if st.route.Intent != domain.IntentBudgetToDestination && st.route.Intent != domain.IntentRefine {
		st.route.Intent = domain.IntentPlanTrip
	}
	if err := r.assume(ctx, st); err != nil {
		return false, err
	}
	req, err := r.request(ctx, st)
	if err != nil {
		return false, err
	}
	st.req = req
	st.emit(ctx, "clarify.decided", false, "clarify", map[string]any{"decision": "assume", "assumptions": s.Assumptions, "mode": st.route.Intent}, nil)
	if len(s.Assumptions) > 0 {
		st.emit(ctx, "assumptions", true, "clarify", map[string]any{"items": s.Assumptions}, nil)
	}
	return false, nil
}

// assume fills missing slots from profile → defaults, recording each.
func (r *Runner) assume(_ context.Context, st *runState) error {
	s := &st.state
	m := r.d.Cfg.Market
	today := domain.DateOf(r.d.Clock.Now().In(jakarta()))
	if s.Origin == nil {
		if st.user.HomeCityCode != nil {
			if c, ok := reference.OriginCity(*st.user.HomeCityCode); ok {
				s.Origin = &domain.Place{Code: c.Code, Label: c.Label, Level: "city"}
				s.SetAssumption(domain.Assumption{Slot: "origin", Value: c.Label, Source: "profile",
					Reason: st.t("Kota asal dari profil Anda.", "Departure airport from your profile.")})
			}
		}
		if s.Origin == nil {
			c, ok := reference.OriginCity(m.DefaultOrigin)
			if !ok {
				c = reference.Origins[0]
			}
			s.Origin = &domain.Place{Code: c.Code, Label: c.Label, Level: "city"}
			s.SetAssumption(domain.Assumption{Slot: "origin", Value: c.Label, Source: "default",
				Reason: st.t("Kota asal belum disebut; diasumsikan "+c.Label+".", "No departure airport given; "+c.Label+" is assumed. Tell me yours to reprice.")})
		}
	}
	if s.Destination != nil && s.Destination.Level == "country" {
		if p, ok := reference.CountryDefault(s.Destination.Code); ok {
			country := s.Destination.Label
			s.Destination = &p
			s.SetAssumption(domain.Assumption{Slot: "destination", Value: p.Label, Source: "default",
				Reason: st.t(fmt.Sprintf("Anda menyebut %s; tujuan yang dipakai %s.", country, p.Label),
					fmt.Sprintf("You mentioned %s; planning for %s.", country, p.Label))})
		}
	}
	if s.Pax.Adults == 0 {
		s.Pax = domain.Pax{Adults: 1}
		s.SetAssumption(domain.Assumption{Slot: "pax", Value: 1, Source: "default",
			Reason: st.t("Jumlah orang belum disebut; dihitung untuk 1 orang dewasa.", "Party size not given; priced for 1 adult.")})
	}
	if s.Nights == nil {
		n := m.DefaultNights
		s.Nights = &n
		reasonID := fmt.Sprintf("Durasi belum disebut; dipakai %d malam.", n)
		reasonEN := fmt.Sprintf("Trip length not given; %d nights is used.", n)
		if s.Destination != nil && s.Destination.Code == reference.UmrahCode {
			mk, md := reference.UmrahSplit(n)
			reasonID = fmt.Sprintf("Durasi belum disebut; dipakai %d malam (%d di Makkah, %d di Madinah), lama umrah yang umum.", n, mk, md)
			reasonEN = fmt.Sprintf("Trip length not given; %d nights is used (%d in Makkah, %d in Madinah), a typical Umrah length.", n, mk, md)
		}
		s.SetAssumption(domain.Assumption{Slot: "nights", Value: n, Reason: st.t(reasonID, reasonEN), Source: "default"})
	}
	if s.DateWindow == nil {
		mo := domain.DateOf(today.Time().AddDate(0, 2, 0))
		s.DateWindow = &domain.DateWindow{Month: int(mo.Month), Year: mo.Year, FlexDays: 3}
		label := fmt.Sprintf("%s %d", locale.Month(st.lang(), int(mo.Month)), mo.Year)
		s.SetAssumption(domain.Assumption{Slot: "date_window", Value: label, Source: "default",
			Reason: st.t("Tanggal belum disebut; dipakai sekitar dua bulan lagi sebagai contoh.", "No dates given; about two months from now is used as an example.")})
	}
	if s.Budget != nil && !s.BudgetIsPerPerson && s.Pax.Total() > 1 && !s.HasAssumption("budget_scope") {
		s.SetAssumption(domain.Assumption{Slot: "budget_scope", Value: "total", Source: "default",
			Reason: st.t(fmt.Sprintf("Budget dianggap total untuk %d orang.", s.Pax.Total()), fmt.Sprintf("The budget is taken as the total for %d people.", s.Pax.Total()))})
	}
	return nil
}

// request resolves the state into the immutable TripRequest for this run.
func (r *Runner) request(ctx context.Context, st *runState) (domain.TripRequest, error) {
	s := st.state
	now := r.d.Clock.Now()
	today := domain.DateOf(now.In(jakarta()))
	live := today.AddDays(r.d.Cfg.Policy.BookingWindowDays)
	req := domain.TripRequest{
		ID: platform.NewID(), Mode: st.route.Intent, Origin: *s.Origin, Destination: s.Destination, Budget: s.Budget,
		Nights: *s.Nights, Pax: s.Pax, Interests: s.Interests, Special: s.Special, LiveWindowEnd: live,
	}
	if s.DateWindow != nil {
		req.Window = *s.DateWindow
	}
	start, end, err := req.Window.Range()
	if err != nil {
		start, end = today.AddDays(30), today.AddDays(60)
	}
	req.WindowStart, req.WindowEnd = start, end
	if req.Window.Exact() {
		req.DepartDate = req.Window.From
	} else {
		req.DepartDate = domain.SuggestDeparture(start, end, req.Nights+1, today, live)
	}
	// Long-haul flights are often overnight: the return is one day after
	// arrival + nights; regional flights land the same day. The planner uses
	// each offer's arrival date.
	req.ReturnDate = req.DepartDate.AddDays(req.Nights + 1)
	if reference.Market() == reference.MarketSaudi && s.Destination != nil && !reference.ArrivesNextDay(s.Origin.Code, s.Destination.Code) {
		req.ReturnDate = req.DepartDate.AddDays(req.Nights)
	}
	if s.Budget != nil {
		idr := s.Budget.Amount
		if s.Budget.Currency != "IDR" {
			v, _, err := r.d.FX.Convert(ctx, *s.Budget)
			if err != nil {
				return req, fail("internal_error", true, fmt.Errorf("convert budget: %w", err))
			}
			idr = v
			if s.Budget.Currency != locale.Current().Currency {
				st.state.SetAssumption(domain.Assumption{Slot: "budget_currency", Value: s.Budget.String(), Source: "fx",
					Reason: st.t("Budget dikonversi dengan kurs hari ini.", "The budget was converted at today's exchange rate.")})
			}
		}
		if s.BudgetIsPerPerson {
			idr *= int64(s.Pax.Total())
		}
		req.BudgetIDR = &idr
	}
	if p := domain.IslamicPeriod(req.DepartDate); p == "hajj" && reference.Market() == reference.MarketSaudi {
		st.state.SetAssumption(domain.Assumption{Slot: "hajj_season", Value: req.DepartDate.String(), Source: "policy",
			Reason: st.t("Tanggal ini jatuh di musim Haji: visa umrah biasanya dihentikan sementara dan hotel Makkah sangat mahal. Pertimbangkan tanggal lain.",
				"These dates fall in the Hajj season: Umrah visas are usually paused and Makkah hotels are at peak prices. Consider other dates.")})
	}
	req.Assumptions = append([]domain.Assumption{}, st.state.Assumptions...)
	if req.OutOfBookingWindow() {
		req.Assumptions = append(req.Assumptions, domain.Assumption{Slot: "booking_window", Value: live.String(), Source: "policy",
			Reason: st.t(fmt.Sprintf("Tanggal ini belum dijual maskapai (biasanya dibuka ±%d hari sebelumnya); harga penerbangan memakai estimasi.", r.d.Cfg.Policy.BookingWindowDays),
				fmt.Sprintf("Airlines do not sell these dates yet (sales usually open about %d days ahead); flight prices are estimates.", r.d.Cfg.Policy.BookingWindowDays))})
	}
	return req, nil
}
