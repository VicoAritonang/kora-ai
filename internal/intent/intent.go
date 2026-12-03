// Package intent is the "system 1" of the journey page: one JEV decision
// (a few hundred milliseconds, no generation) that reads what the traveller
// typed into Rihla's bar and says where on the page it belongs.
//
//   - look: the traveller only wants to see something the plan already has
//     ("show me restaurants near my hotel", "the flights?"). The page moves
//     there at once and no planner run starts.
//   - change: something in the plan must change ("a hotel closer to the
//     Haram", "one night less"). The page moves to the part that will change
//     while gpt-4o-mini (system 2) plans the change in a run.
//   - ask: a question to answer ("do I need a visa?"). It goes to a run.
//
// When JEV is unavailable or unsure, the safe answer is "change": the
// message goes to the planner, as it did before this package existed.
package intent

import (
	"context"
	"regexp"
	"strings"

	"github.com/koraai/koraai/internal/ports"
)

// Stages of the journey page.
var Stages = []string{"brief", "flights", "stays", "plan", "packages"}

// Result is where a message belongs.
type Result struct {
	Action     string  `json:"action"` // look | change | ask
	Stage      string  `json:"stage"`  // brief | flights | stays | plan | packages
	Focus      string  `json:"focus"`  // none | walk | landmark | mosque | food | cafe | shop | park
	City       string  `json:"city"`   // MAK | MED | ""
	Tier       string  `json:"tier"`   // hemat | seimbang | nyaman | ""
	Confidence float64 `json:"confidence"`
	Source     string  `json:"source"` // jev | default
}

// Input is the message and what the page shows now.
type Input struct {
	Text  string `json:"text"`
	Stage string `json:"stage"`
	// Context is a short summary of the plan the page shows (tiers and
	// hotels), written by the page; it only informs the classification.
	Context string `json:"context"`
}

// Threshold below which JEV's answer is not trusted.
const (
	actionThreshold = 0.55
	slotThreshold   = 0.45
)

var questions = map[string]ports.Question{
	"action": {Type: "choice", Criteria: map[string]string{
		"look":   "The traveller wants to see, or asks about, something the plan already shows: the flights, a hotel, the walk to the mosque, places near the hotel, what happens on a given day, a package or its price. Nothing has to change.",
		"change": "The traveller wants something in the plan changed or a new plan made: another hotel, closer or cheaper, other dates, more or fewer nights or people, another flight or airline, another budget, other activities.",
		"ask":    "The traveller asks for information the plan does not show (visa, rules, rituals, weather, tips), without asking to change the plan.",
	}},
	"stage": {Type: "choice", Criteria: map[string]string{
		"brief":    "The trip itself: origin, dates, month, number of travellers, nights, budget.",
		"flights":  "Flights, airlines, tickets, departure or arrival times, baggage, airports.",
		"stays":    "Hotels, rooms, the walk from the hotel to the mosque, or places near the hotel (restaurants, cafes, mosques, malls).",
		"plan":     "The day-by-day plan: activities, ziarah, tours, the train between the cities, a given day.",
		"packages": "Packages, tiers (hemat, seimbang, nyaman), total prices, what fits the budget, the recommendation.",
	}},
	"focus": {Type: "choice", Criteria: map[string]string{
		"none":     "Nothing in particular near a hotel.",
		"walk":     "The walk or route from the hotel to the mosque.",
		"landmark": "The holy sites around the mosque (Kaaba, Safa and Marwa, gates, Raudhah, Baqi).",
		"mosque":   "Other mosques near the hotel.",
		"food":     "Restaurants or food near the hotel.",
		"cafe":     "Cafes or coffee near the hotel.",
		"shop":     "Malls or shopping near the hotel.",
		"park":     "Gardens or parks near the hotel.",
	}},
	"city": {Type: "choice", Criteria: map[string]string{
		"makkah":  "The message is about Makkah.",
		"madinah": "The message is about Madinah.",
		"none":    "The message names neither city.",
	}},
	"tier": {Type: "choice", Criteria: map[string]string{
		"hemat":    "The message is about the hemat (economy) package.",
		"seimbang": "The message is about the seimbang (balanced) package.",
		"nyaman":   "The message is about the nyaman (comfort) package.",
		"none":     "The message names no package.",
	}},
}

// Classify asks JEV where a message belongs. It never fails: without JEV
// the message goes to the planner on the stage the page already shows.
func Classify(ctx context.Context, d ports.Decider, in Input) Result {
	out := Result{Action: "change", Stage: valid(in.Stage, Stages, "brief"), Focus: "none", Source: "default"}
	text := strings.TrimSpace(in.Text)
	if d == nil || text == "" {
		return out
	}
	res, err := d.Decide(ctx, ports.DecideRequest{
		Role:      "page_intent",
		State:     map[string]any{"message": trim(text, 600), "page_now": out.Stage, "plan": trim(in.Context, 1500)},
		Questions: questions,
	})
	if err != nil {
		return out
	}
	a := res.Answers
	out.Source = "jev"
	out.Confidence = a["action"].Confidence
	if act := a["action"]; act.Confidence >= actionThreshold && (act.Choice == "look" || act.Choice == "change" || act.Choice == "ask") {
		out.Action = act.Choice
	}
	if s := a["stage"]; s.Confidence >= slotThreshold {
		out.Stage = valid(s.Choice, Stages, out.Stage)
	}
	if f := a["focus"]; f.Confidence >= slotThreshold && out.Stage == "stays" {
		out.Focus = valid(f.Choice, []string{"none", "walk", "landmark", "mosque", "food", "cafe", "shop", "park"}, "none")
	}
	if c := a["city"]; c.Confidence >= slotThreshold {
		out.City = map[string]string{"makkah": "MAK", "madinah": "MED"}[c.Choice]
	}
	if t := a["tier"]; t.Confidence >= slotThreshold && t.Choice != "none" {
		out.Tier = valid(t.Choice, []string{"hemat", "seimbang", "nyaman"}, "")
	}
	// A question about a day of the plan is answered by showing the day,
	// unless it asks for a change.
	if dayRef.MatchString(text) && !changeWords.MatchString(text) {
		out.Action, out.Stage = "look", "plan"
	}
	// JEV unsure about a question that asks for no change: show where it
	// belongs rather than re-plan.
	if a["action"].Confidence < actionThreshold && strings.HasSuffix(text, "?") && !changeWords.MatchString(text) {
		out.Action = "look"
	}
	// Nights change the days: the film shows the days while Rihla re-plans.
	if out.Action == "change" && nightsRef.MatchString(text) {
		out.Stage = "plan"
	}
	// A place near the hotel is always something to look at.
	if out.Action == "ask" && out.Stage == "stays" && out.Focus != "none" {
		out.Action = "look"
	}
	return out
}

var (
	dayRef      = regexp.MustCompile(`(?i)\b(hari(\s+ke)?-?\s*\d{1,2}|day\s*\d{1,2})\b`)
	changeWords = regexp.MustCompile(`(?i)\b(ganti|ubah|tukar|tambah|kurangi|kurang|hapus|pindah|geser|jangan|lebih (murah|dekat|mahal|lama|singkat)|change|switch|add|remove|move|cheaper|closer|instead|replace|another|less|more)\b`)
	nightsRef   = regexp.MustCompile(`(?i)\b(se)?(malam|nights?)\b`)
)

func valid(v string, set []string, def string) string {
	for _, s := range set {
		if v == s {
			return v
		}
	}
	return def
}

func trim(s string, n int) string {
	r := []rune(s)
	if len(r) > n {
		return string(r[:n])
	}
	return s
}
