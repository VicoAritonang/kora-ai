// Package prompts holds one versioned prompt per role (AI_SYSTEM_DESIGN §8).
// Prompts are code: change them through review and the golden set; the
// version of each is recorded in runs.config_snapshot.
//
// The texts are market-neutral. {{AGENT}}, {{LANGUAGE}}, {{COVERAGE}},
// {{EXAMPLES}}, {{OFFICIAL}} and {{TIERS}} are filled from the Market set at
// startup (SetMarket).
package prompts

import (
	_ "embed"
	"strings"
	"sync/atomic"
)

// Versions of each prompt file. Bump when the text changes.
const (
	PlannerVersion    = "planner-v6"
	NarratorVersion   = "narrator-v2"
	InfoVersion       = "info-v2"
	ChitchatVersion   = "chitchat-v2"
	ExtractorVersion  = "extractor-v4"
	RouterVersion     = "router-fallback-v2"
	ResearcherVersion = "researcher-v1"
	SummarizerVersion = "summarizer-v2"
)

var (
	//go:embed planner.md
	planner string
	//go:embed narrator.md
	narrator string
	//go:embed info.md
	info string
	//go:embed chitchat.md
	chitchat string
	//go:embed extractor.md
	extractor string
	//go:embed router.md
	router string
	//go:embed researcher.md
	researcher string
	//go:embed summarizer.md
	summarizer string
)

// Market is what the prompts say about the product.
type Market struct {
	Agent    string // persona name, e.g. "Rihla"
	Language string // default reply language, e.g. "English"
	Coverage string // one or two sentences on what the agent covers
	Examples string // example requests for the greeting
	Official string // where visa rules are confirmed
	Tiers    string // package tier names, e.g. "Budget / Balanced / Comfort"
}

// Saudi is the Umrah and Saudi Arabia market.
var Saudi = Market{
	Agent:    "Rihla",
	Language: "English",
	Coverage: "It plans Umrah and spiritual journeys to Makkah and Madinah, and leisure trips to Jeddah, from any airport in the world, with flights, hotels near the Haram, ziyarah and a day-by-day plan priced in packages.",
	Examples: "\"Umrah from London for 10 nights in March, how much?\" or \"I have $2,000, what kind of Umrah can I do?\"",
	Official: "the Saudi visa portal visa.mofa.gov.sa, the Nusuk platform or the Saudi embassy",
	Tiers:    "Budget / Balanced / Comfort",
}

// Japan is the Indonesia → Japan market.
var Japan = Market{
	Agent:    "Kora",
	Language: "Bahasa Indonesia",
	Coverage: "It plans trips to Japan (Osaka, Kyoto, Tokyo) from Jakarta, Surabaya and Denpasar, priced in packages.",
	Examples: "\"mau ke Osaka, butuh berapa?\" or \"punya 15 juta, bisa ke mana?\"",
	Official: "the Embassy of Japan in Indonesia",
	Tiers:    "Hemat / Seimbang / Nyaman",
}

var current atomic.Value // Market

func init() { current.Store(Japan) }

// SetMarket selects the market the prompts describe. Call once at startup.
func SetMarket(m Market) { current.Store(m) }

func fill(p string) string {
	m := current.Load().(Market)
	return strings.NewReplacer(
		"{{AGENT}}", m.Agent, "{{LANGUAGE}}", m.Language, "{{COVERAGE}}", m.Coverage,
		"{{EXAMPLES}}", m.Examples, "{{OFFICIAL}}", m.Official, "{{TIERS}}", m.Tiers,
	).Replace(p)
}

// Planner returns the planner prompt with the persona core in the stable prefix.
func Planner(personaCore string) string { return withPersona(fill(planner), personaCore) }

// Narrator returns the narrator prompt.
func Narrator(personaCore string) string { return withPersona(fill(narrator), personaCore) }

// Info returns the travel-information prompt.
func Info(personaCore string) string { return withPersona(fill(info), personaCore) }

// Chitchat returns the small-talk prompt.
func Chitchat() string { return fill(chitchat) }

// Extractor returns the slot-extraction prompt; today is "YYYY-MM-DD".
func Extractor(today string) string { return strings.ReplaceAll(fill(extractor), "{{TODAY}}", today) }

// Router returns the fallback router prompt.
func Router() string { return fill(router) }

// Researcher returns the isolated web-research prompt.
func Researcher(today string) string { return strings.ReplaceAll(researcher, "{{TODAY}}", today) }

// Summarizer returns the conversation summarizer prompt.
func Summarizer() string { return fill(summarizer) }

func withPersona(p, core string) string {
	if core == "" {
		return p
	}
	return "<persona>\n" + core + "\n</persona>\n\n" + p
}

// Versions returns every prompt version for the config snapshot.
func Versions() map[string]string {
	return map[string]string{
		"planner": PlannerVersion, "narrator": NarratorVersion, "info": InfoVersion, "chitchat": ChitchatVersion,
		"extractor": ExtractorVersion, "router_fallback": RouterVersion, "researcher": ResearcherVersion, "summarizer": SummarizerVersion,
	}
}
