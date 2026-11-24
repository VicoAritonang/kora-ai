// Package reference holds static reference data: supported origins and
// destinations, their airports and aliases. Place normalization (name →
// code) is done here by code, never by the model (MODULE_SPEC §5).
//
// The data is grouped by market (japan, saudi). Use selects the market once
// at startup; Origins, Destinations, Countries and Unsupported then hold
// that market's lists.
package reference

import (
	"fmt"
	"strings"
	"unicode"

	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"

	"github.com/koraai/koraai/internal/domain"
)

// City is a supported origin or destination.
type City struct {
	Code     string   `json:"code"`
	Label    string   `json:"label"`
	Country  string   `json:"country"`
	Airports []string `json:"airports"`
	TimeZone string   `json:"time_zone"`
	Aliases  []string `json:"-"`
	Currency string   `json:"currency"`
	// Areas are the stay areas the agent may search (destinations only).
	Areas []string `json:"areas,omitempty"`
	// Lat, Lon and UTCOffsetMin place an airport for the sandbox flight
	// model (distance, schedule); zero for the Japan market's cities.
	Lat          float64 `json:"-"`
	Lon          float64 `json:"-"`
	UTCOffsetMin int     `json:"-"`
}

// Market names.
const (
	MarketJapan = "japan"
	MarketSaudi = "saudi"
)

type country struct {
	Code, Label, DefaultCity string
}

type marketData struct {
	origins      []City
	destinations []City
	countries    map[string]country
	unsupported  []string
}

var markets = map[string]marketData{
	MarketJapan: {japanOrigins, japanDestinations, japanCountries, japanUnsupported},
	MarketSaudi: {worldOrigins(), saudiDestinations, saudiCountries, saudiUnsupported},
}

var current = MarketJapan

// The active market's lists. Use replaces them; read-only afterwards.
var (
	// Origins are the departure cities or airports.
	Origins = japanOrigins
	// Destinations are the supported destination cities.
	Destinations = japanDestinations
	// Countries map a country-level mention to its default city (an
	// assumption recorded in the trip state).
	Countries = japanCountries
	// Unsupported are places users ask for that the market does not cover;
	// the router answers them as out of scope (FR-5) instead of guessing.
	Unsupported = japanUnsupported
)

// Use selects the market. Call it once at startup, before serving.
func Use(market string) error {
	m, ok := markets[market]
	if !ok {
		return fmt.Errorf("reference: unknown market %q (japan or saudi)", market)
	}
	current = market
	Origins, Destinations, Countries, Unsupported = m.origins, m.destinations, m.countries, m.unsupported
	return nil
}

// Market is the active market.
func Market() string { return current }

// AllDestinations lists the destinations of every market, for suppliers
// that serve both (the sandbox).
func AllDestinations() []City {
	return append(append([]City{}, japanDestinations...), saudiDestinations...)
}

// --------------------------------------------------------------- japan --

var japanOrigins = []City{
	{Code: "JKT", Label: "Jakarta", Country: "ID", Airports: []string{"CGK"}, TimeZone: "Asia/Jakarta", Currency: "IDR",
		Aliases: []string{"jakarta", "jkt", "cgk", "soekarno hatta", "soetta", "jabodetabek", "tangerang", "bekasi", "depok", "bogor"}},
	{Code: "SUB", Label: "Surabaya", Country: "ID", Airports: []string{"SUB"}, TimeZone: "Asia/Jakarta", Currency: "IDR",
		Aliases: []string{"surabaya", "sby", "sub", "juanda", "sidoarjo"}},
	{Code: "DPS", Label: "Denpasar (Bali)", Country: "ID", Airports: []string{"DPS"}, TimeZone: "Asia/Makassar", Currency: "IDR",
		Aliases: []string{"denpasar", "bali", "dps", "ngurah rai", "kuta"}},
}

var japanDestinations = []City{
	{Code: "OSA", Label: "Osaka", Country: "JP", Airports: []string{"KIX", "ITM"}, TimeZone: "Asia/Tokyo", Currency: "JPY",
		Aliases: []string{"osaka", "oosaka", "kansai", "kix", "namba", "umeda", "dotonbori"},
		Areas:   []string{"Namba", "Umeda", "Shin-Osaka", "Shinsaibashi", "Tennoji", "Kitahama", "Bay Area"}},
	{Code: "UKY", Label: "Kyoto", Country: "JP", Airports: []string{"KIX"}, TimeZone: "Asia/Tokyo", Currency: "JPY",
		Aliases: []string{"kyoto", "kioto", "gion", "arashiyama"},
		Areas:   []string{"Kyoto Station", "Gion", "Kawaramachi", "Karasuma", "Higashiyama", "Arashiyama"}},
	{Code: "TYO", Label: "Tokyo", Country: "JP", Airports: []string{"NRT", "HND"}, TimeZone: "Asia/Tokyo", Currency: "JPY",
		Aliases: []string{"tokyo", "tokio", "shinjuku", "shibuya", "asakusa", "narita", "haneda"},
		Areas:   []string{"Shinjuku", "Shibuya", "Asakusa", "Ueno", "Ginza", "Marunouchi", "Ryogoku"}},
}

var japanCountries = map[string]country{
	"jepang": {"JP", "Jepang", "OSA"}, "japan": {"JP", "Jepang", "OSA"}, "nihon": {"JP", "Jepang", "OSA"},
}

var japanUnsupported = []string{
	"seoul", "korea", "busan", "bangkok", "thailand", "singapura", "singapore", "kuala lumpur", "malaysia", "hong kong",
	"taipei", "taiwan", "beijing", "shanghai", "china", "tiongkok", "vietnam", "hanoi", "ho chi minh", "manila", "filipina",
	"paris", "london", "eropa", "europe", "amerika", "new york", "sydney", "australia", "melbourne", "dubai", "turki", "istanbul",
	"mekkah", "makkah", "madinah", "umroh", "sapporo", "hokkaido", "fukuoka", "okinawa", "nagoya", "hiroshima", "nara only",
	"lombok", "yogyakarta", "jogja", "labuan bajo", "raja ampat", "bandung", "medan", "makassar",
}

// ----------------------------------------------------------------- saudi --

// UmrahCode is the combined Makkah + Madinah destination: one trip, nights
// split between the two holy cities, flying into Jeddah or Madinah.
const UmrahCode = "UMR"

var (
	makkahAreas  = []string{"Clock Tower", "Ajyad", "Jabal Omar", "Ibrahim Al Khalil", "Misfalah", "Aziziyah", "Kudai"}
	madinahAreas = []string{"Markaziyah North", "Markaziyah South", "Bab Al Salam", "Quba", "Sultana", "King Abdullah Road"}
)

var saudiDestinations = []City{
	{Code: UmrahCode, Label: "Makkah & Madinah (Umrah)", Country: "SA", Airports: []string{"JED", "MED"}, TimeZone: "Asia/Riyadh", Currency: "SAR",
		Aliases: []string{"umrah", "umroh", "umra", "umrah trip", "haramain", "two holy mosques", "makkah madinah", "makkah and madinah",
			"mecca medina", "mecca and medina", "makkah & madinah", "mekkah madinah", "tanah suci", "holy cities"},
		Areas: append(append([]string{}, makkahAreas...), madinahAreas...)},
	{Code: "MAK", Label: "Makkah", Country: "SA", Airports: []string{"JED"}, TimeZone: "Asia/Riyadh", Currency: "SAR",
		Aliases: []string{"makkah", "mecca", "mekkah", "mekah", "makka", "makah", "makkah al mukarramah", "masjid al haram", "masjidil haram", "al haram"},
		Areas:   makkahAreas},
	{Code: "MED", Label: "Madinah", Country: "SA", Airports: []string{"MED"}, TimeZone: "Asia/Riyadh", Currency: "SAR",
		Aliases: []string{"madinah", "medina", "madina", "medinah", "madinah al munawwarah", "masjid nabawi", "masjid an nabawi", "nabawi", "prophet's mosque"},
		Areas:   madinahAreas},
	{Code: "JED", Label: "Jeddah", Country: "SA", Airports: []string{"JED"}, TimeZone: "Asia/Riyadh", Currency: "SAR",
		Aliases: []string{"jeddah", "jedda", "jiddah", "jidda", "jedah", "king abdulaziz airport"},
		Areas:   []string{"Corniche", "Al Balad", "Al Hamra", "Tahlia", "Obhur", "Airport District"}},
}

var saudiCountries = map[string]country{
	"saudi": {"SA", "Saudi Arabia", UmrahCode}, "saudi arabia": {"SA", "Saudi Arabia", UmrahCode},
	"arab saudi": {"SA", "Saudi Arabia", UmrahCode}, "ksa": {"SA", "Saudi Arabia", UmrahCode},
	"hijaz": {"SA", "Saudi Arabia", UmrahCode}, "hejaz": {"SA", "Saudi Arabia", UmrahCode},
	"holy land": {"SA", "Saudi Arabia", UmrahCode},
}

// saudiUnsupported must not name any origin city: a traveller flying from
// Dubai or Istanbul is welcome.
var saudiUnsupported = []string{
	"riyadh", "dammam", "khobar", "al khobar", "abha", "alula", "al ula", "al-ula", "neom", "tabuk", "hail", "jizan", "najran",
	"red sea project", "jerusalem", "al aqsa", "al-aqsa", "palestine", "osaka", "kyoto", "tokyo", "japan", "jepang",
}

// ----------------------------------------------------------------- lookup --

// Fold lowercases and strips accents ("Ōsaka" → "osaka").
func Fold(s string) string {
	t := transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC)
	out, _, err := transform.String(t, s)
	if err != nil {
		out = s
	}
	return strings.ToLower(strings.TrimSpace(out))
}

func match(c City, s string) bool {
	f := Fold(s)
	if strings.EqualFold(c.Code, f) || Fold(c.Label) == f {
		return true
	}
	for _, a := range c.Aliases {
		if a == f {
			return true
		}
	}
	return false
}

// Origin normalizes an origin mention. It also accepts "City (CODE)" and
// "City, Country" forms.
func Origin(s string) (domain.Place, bool) {
	for _, cand := range originCandidates(s) {
		for _, c := range Origins {
			if match(c, cand) {
				return domain.Place{Code: c.Code, Label: c.Label, Level: "city"}, true
			}
		}
	}
	return domain.Place{}, false
}

func originCandidates(s string) []string {
	out := []string{s}
	if i := strings.Index(s, "("); i > 0 {
		if j := strings.Index(s[i:], ")"); j > 1 {
			out = append(out, s[i+1:i+j], s[:i])
		}
	}
	if i := strings.Index(s, ","); i > 0 {
		out = append(out, s[:i])
	}
	return out
}

// Destination normalizes a destination mention. Country-level mentions
// return the country with level "country".
func Destination(s string) (domain.Place, bool) {
	for _, c := range Destinations {
		if match(c, s) {
			return domain.Place{Code: c.Code, Label: c.Label, Level: "city"}, true
		}
	}
	if c, ok := Countries[Fold(s)]; ok {
		return domain.Place{Code: c.Code, Label: c.Label, Level: "country"}, true
	}
	return domain.Place{}, false
}

// IsUnsupported reports whether s names a known but unsupported place.
func IsUnsupported(s string) bool {
	f := Fold(s)
	for _, u := range Unsupported {
		if f == u || strings.Contains(f, u) {
			return true
		}
	}
	return false
}

// MentionsUnsupported scans free text for an unsupported destination and
// returns it.
func MentionsUnsupported(text string) (string, bool) {
	f := " " + Fold(text) + " "
	for _, u := range Unsupported {
		if strings.Contains(f, " "+u+" ") || strings.Contains(f, " "+u+",") || strings.Contains(f, " "+u+"?") || strings.Contains(f, " "+u+".") {
			return u, true
		}
	}
	return "", false
}

// FindDestination scans free text for a supported destination and returns
// the name found. Multi-word aliases ("makkah and madinah") are matched
// first, so a trip naming both holy cities resolves to the combined Umrah
// destination rather than whichever city comes first; then single words,
// then country names.
func FindDestination(text string) (string, bool) {
	folded := " " + strings.Join(strings.FieldsFunc(Fold(text), func(r rune) bool { return !unicode.IsLetter(r) && r != '-' && r != '&' }), " ") + " "
	for _, c := range Destinations {
		for _, a := range c.Aliases {
			if strings.Contains(a, " ") && strings.Contains(folded, " "+a+" ") {
				return c.Label, true
			}
		}
	}
	words := strings.Fields(folded)
	for _, c := range Destinations {
		for _, w := range words {
			if w == Fold(c.Label) {
				return c.Label, true
			}
			for _, a := range c.Aliases {
				if w == a && len(a) > 3 {
					return c.Label, true
				}
			}
		}
	}
	for name := range Countries {
		if strings.Contains(folded, " "+name+" ") {
			return name, true
		}
	}
	return "", false
}

// DestinationCity returns the city record for a code.
func DestinationCity(code string) (City, bool) {
	for _, c := range Destinations {
		if c.Code == code {
			return c, true
		}
	}
	return City{}, false
}

// OriginCity returns the origin record for a code.
func OriginCity(code string) (City, bool) {
	for _, c := range Origins {
		if c.Code == code {
			return c, true
		}
	}
	return City{}, false
}

// CountryDefault returns the default city for a country code.
func CountryDefault(code string) (domain.Place, bool) {
	for _, c := range Countries {
		if c.Code == code {
			city, _ := DestinationCity(c.DefaultCity)
			return domain.Place{Code: city.Code, Label: city.Label, Level: "city"}, true
		}
	}
	return domain.Place{}, false
}

// NormSources lists the destination codes whose cost norms apply to a trip
// to code: the combined Umrah trip uses its own meals and transfers plus the
// attractions of Makkah and Madinah.
func NormSources(code string) []string {
	if code == UmrahCode {
		return []string{UmrahCode, "MAK", "MED"}
	}
	return []string{code}
}

// UmrahSplit divides the nights of a combined Umrah trip: Makkah first (the
// larger half, since the Umrah itself is performed there), then Madinah.
func UmrahSplit(nights int) (makkah, madinah int) {
	if nights <= 1 {
		return nights, 0
	}
	makkah = (nights + 1) / 2
	return makkah, nights - makkah
}
