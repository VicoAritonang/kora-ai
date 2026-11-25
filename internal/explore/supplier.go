package explore

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"unicode"

	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"

	"github.com/koraai/koraai/internal/ports"
)

// Hotel mapping: a supplier's hotel list (ETG's dump) is matched onto the
// hotels already on the map. A matched map hotel keeps its place, building
// and walk, and gains the supplier's content and live rates. A map hotel the
// supplier does not list stays as it was; a supplier hotel that is not on the
// map is not added to the world.

// SupplierHotel is a supplier's listing linked to a hotel on the map.
// Names, addresses and policy text are third-party content.
type SupplierHotel struct {
	Provider  string        `json:"provider"` // etg
	Mode      string        `json:"mode"`     // live | mock
	ID        string        `json:"id"`
	HID       int64         `json:"hid"`
	Name      string        `json:"name"`
	Address   string        `json:"address,omitempty"`
	Stars     float64       `json:"stars,omitempty"`
	Chain     string        `json:"chain,omitempty"`
	Phone     string        `json:"phone,omitempty"`
	CheckIn   string        `json:"check_in,omitempty"`
	CheckOut  string        `json:"check_out,omitempty"`
	Images    []string      `json:"images,omitempty"`
	Amenities []string      `json:"amenities,omitempty"`
	Policies  []string      `json:"policies,omitempty"`
	ExtraInfo string        `json:"extra_info,omitempty"`
	Summary   string        `json:"summary,omitempty"`
	Match     SupplierMatch `json:"match"`
}

// SupplierName is the supplier's own name for a mapped hotel when it differs
// from the map's ("Pullman ZamZam Makkah" for OSM's "Hotel Pullmann ZamZam
// Makkah"), so searches by the official name find it; "" otherwise.
func (h Hotel) SupplierName() string {
	if h.Supplier == nil || strings.EqualFold(h.Supplier.Name, h.Name) {
		return ""
	}
	return h.Supplier.Name
}

// SupplierMatch says how sure the mapping is.
type SupplierMatch struct {
	Score     float64 `json:"score"`      // name similarity, 0–1
	DistanceM int     `json:"distance_m"` // between the two coordinates
}

// MatchReport summarizes one mapping run.
type MatchReport struct {
	Provider  string         `json:"provider"`
	Mode      string         `json:"mode"`
	Supplier  map[string]int `json:"supplier"` // supplier hotels per city
	Matched   map[string]int `json:"matched"`  // of those, on the map
	OnMap     map[string]int `json:"on_map"`   // map hotels per city
	OffMap    []string       `json:"off_map"`  // supplier hotels not on the map (sample)
}

func (r MatchReport) String() string {
	var parts []string
	for _, c := range []string{"MAK", "MED"} {
		parts = append(parts, fmt.Sprintf("%s %d/%d supplier hotels on the map (%d map hotels)", c, r.Matched[c], r.Supplier[c], r.OnMap[c]))
	}
	return strings.Join(parts, "; ")
}

// SupplierAreas are the circles a supplier's static data is cut to: every
// city with mapped hotels, around its main mosque, wide enough for all of them.
func (p *Profile) SupplierAreas() []ports.HotelArea {
	var out []ports.HotelArea
	for _, c := range p.Cities {
		if c.Mosque == "" {
			continue
		}
		m, ok := p.Place(c.Mosque)
		if !ok {
			continue
		}
		r := 0.0
		for _, h := range p.Hotels {
			if h.City == c.ID {
				r = math.Max(r, Distance(m.Lat, m.Lon, h.Lat, h.Lon))
			}
		}
		if r > 0 {
			out = append(out, ports.HotelArea{Code: c.ID, Lat: m.Lat, Lon: m.Lon, RadiusM: math.Ceil(r + 1000)})
		}
	}
	return out
}

// WithSupplier returns a copy of the profile whose map hotels carry the
// supplier listings that match them. The receiver is not changed.
func (p *Profile) WithSupplier(provider, mode string, list []ports.HotelStatic) (*Profile, MatchReport) {
	rep := MatchReport{Provider: provider, Mode: mode, Supplier: map[string]int{}, Matched: map[string]int{}, OnMap: map[string]int{}}
	np := *p
	np.poiIndex = nil
	np.Hotels = make([]Hotel, len(p.Hotels))
	copy(np.Hotels, p.Hotels)

	byCity := map[string][]ports.HotelStatic{}
	for _, s := range list {
		if s.Area != "" {
			byCity[s.Area] = append(byCity[s.Area], s)
			rep.Supplier[s.Area]++
		}
	}
	for city, sup := range byCity {
		var mapIdx []int
		for i, h := range np.Hotels {
			if h.City == city && h.Source == "osm" {
				mapIdx = append(mapIdx, i)
			}
		}
		rep.OnMap[city] = len(mapIdx)
		names := make([]string, 0, len(mapIdx)+len(sup))
		for _, i := range mapIdx {
			names = append(names, np.Hotels[i].Name)
		}
		for _, s := range sup {
			names = append(names, s.Name)
		}
		m := newNameMatcher(names)
		type pair struct {
			si, hi int
			sim    float64
			d      float64
		}
		var pairs []pair
		for si, s := range sup {
			for _, hi := range mapIdx {
				h := np.Hotels[hi]
				d := Distance(s.Lat, s.Lon, h.Lat, h.Lon)
				if d > maxMatchM {
					continue
				}
				// The English name or, when the map has only one, the Arabic one.
				sim := m.similarity(s.Name, h.Name)
				if h.NameAR != "" && h.NameAR != h.Name {
					sim = math.Max(sim, m.similarity(s.Name, h.NameAR))
				}
				if accept(sim, d) {
					pairs = append(pairs, pair{si, hi, sim, d})
				}
			}
		}
		// One supplier hotel per map hotel: best name first, then nearest.
		sort.SliceStable(pairs, func(i, j int) bool {
			a, b := pairs[i].sim-pairs[i].d/2000, pairs[j].sim-pairs[j].d/2000
			if a != b {
				return a > b
			}
			return pairs[i].d < pairs[j].d
		})
		usedS, usedH := map[int]bool{}, map[int]bool{}
		for _, x := range pairs {
			if usedS[x.si] || usedH[x.hi] {
				continue
			}
			usedS[x.si], usedH[x.hi] = true, true
			s := sup[x.si]
			np.Hotels[x.hi].Supplier = &SupplierHotel{
				Provider: provider, Mode: mode, ID: s.ID, HID: s.HID, Name: s.Name, Address: s.Address, Stars: s.Stars,
				Chain: s.Chain, Phone: s.Phone, CheckIn: s.CheckIn, CheckOut: s.CheckOut, Images: s.Images,
				Amenities: s.Amenities, Policies: s.Policies, ExtraInfo: s.ExtraInfo, Summary: s.Summary,
				Match: SupplierMatch{Score: math.Round(x.sim*100) / 100, DistanceM: int(math.Round(x.d))},
			}
			rep.Matched[city]++
		}
		for si, s := range sup {
			if !usedS[si] && len(rep.OffMap) < 20 {
				rep.OffMap = append(rep.OffMap, s.Name)
			}
		}
	}
	return &np, rep
}

// maxMatchM is the farthest two records of one hotel may lie apart: supplier
// coordinates are often the entrance or the street, the map's the building.
const maxMatchM = 400

// accept decides a pair from name similarity and distance: the farther
// apart, the closer the names must be.
func accept(sim, d float64) bool {
	switch {
	case d <= 40:
		return sim >= 0.5
	case d <= 150:
		return sim >= 0.55
	default:
		return sim >= 0.75
	}
}

// nameMatcher compares hotel names with token weights from their rarity
// among the names of one city: "Swissotel" says much, "Taiba" or "Tower"
// little, and city names and "hotel" nothing.
type nameMatcher struct {
	idf map[string]float64
	n   float64
}

var nameStop = map[string]bool{
	"hotel": true, "hotels": true, "the": true, "and": true, "by": true, "of": true, "al": true, "el": true, "an": true,
	"a": true, "makkah": true, "mecca": true, "makka": true, "mekkah": true, "mukarramah": true, "madinah": true,
	"madina": true, "medina": true, "medinah": true, "munawwarah": true, "almadinah": true, "almukarramah": true,
	"saudi": true, "arabia": true, "ksa": true, "فندق": true, "مكة": true, "المكرمة": true, "المدينة": true, "المنورة": true,
}

var stripMarks = transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC)

// nameTokens is the comparable form of a name: lower case, no accents, no
// punctuation, no generic words, with common transliteration variants folded
// (Taibah/Taiba, Eiman/Iman, Pullmann/Pullman).
func nameTokens(s string) []string {
	s, _, _ = transform.String(stripMarks, strings.ToLower(s))
	s = strings.ReplaceAll(s, "&", " and ")
	f := strings.FieldsFunc(s, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
	var out []string
	for _, w := range f {
		if nameStop[w] {
			continue
		}
		// "Almarwa" → "marwa", "Al-Marwa" is already two words.
		if strings.HasPrefix(w, "al") && len(w) > 5 && w[2] != 'l' && !strings.HasPrefix(w, "all") {
			w = w[2:]
		}
		w = fold(w)
		if w != "" && !nameStop[w] {
			out = append(out, w)
		}
	}
	return out
}

func fold(w string) string {
	if w == "" || unicode.IsDigit([]rune(w)[0]) {
		return w
	}
	w = strings.NewReplacer("ei", "i", "ey", "i", "ee", "i", "ou", "u", "oo", "u", "ph", "f").Replace(w)
	var b strings.Builder
	var last rune
	for _, r := range w {
		if r != last {
			b.WriteRune(r)
		}
		last = r
	}
	w = b.String()
	if len(w) > 3 && strings.HasSuffix(w, "h") {
		w = w[:len(w)-1]
	}
	return w
}

func newNameMatcher(names []string) *nameMatcher {
	df := map[string]int{}
	for _, n := range names {
		seen := map[string]bool{}
		for _, t := range nameTokens(n) {
			if !seen[t] {
				seen[t] = true
				df[t]++
			}
		}
	}
	m := &nameMatcher{idf: map[string]float64{}, n: float64(len(names))}
	for t, c := range df {
		m.idf[t] = math.Log(1 + m.n/float64(c))
	}
	return m
}

func (m *nameMatcher) w(t string) float64 {
	if v, ok := m.idf[t]; ok {
		return v
	}
	return math.Log(1 + m.n)
}

func isNumber(t string) bool {
	for _, r := range t {
		if !unicode.IsDigit(r) {
			return false
		}
	}
	return t != ""
}

// tokenEq: equal, or one edit apart for longer words ("Movenpick" spelled
// "Moevenpick" loses its accent but not its letters; "Shaza"/"Shazza").
func tokenEq(a, b string) bool {
	if a == b {
		return true
	}
	if isNumber(a) || isNumber(b) || len(a) < 6 || len(b) < 6 {
		return false
	}
	return editDistance(a, b) <= 1
}

// similarity is the weighted Dice overlap of two names, or, when every
// distinctive word of the shorter name is in the longer one ("Sheraton
// Madinah Hotel" ⊂ "Sheraton Taiba Hotel - Tower 1"), a containment score.
// Different numbers ("Tower 1" vs "Tower 2") are never the same hotel.
func (m *nameMatcher) similarity(a, b string) float64 {
	ta, tb := nameTokens(a), nameTokens(b)
	if len(ta) == 0 || len(tb) == 0 {
		return 0
	}
	var numA, numB []string
	for _, t := range ta {
		if isNumber(t) {
			numA = append(numA, t)
		}
	}
	for _, t := range tb {
		if isNumber(t) {
			numB = append(numB, t)
		}
	}
	if len(numA) > 0 && len(numB) > 0 && strings.Join(numA, " ") != strings.Join(numB, " ") {
		return 0
	}
	used := make([]bool, len(tb))
	shared, wa, wb := 0.0, 0.0, 0.0
	for _, t := range ta {
		wa += m.w(t)
		for j, u := range tb {
			if !used[j] && tokenEq(t, u) {
				used[j] = true
				shared += m.w(t)
				break
			}
		}
	}
	for _, u := range tb {
		wb += m.w(u)
	}
	dice := 2 * shared / (wa + wb)
	short := math.Min(wa, wb)
	// Containment counts only when the shorter name is distinctive on its
	// own; "Taiba" alone would contain half of Madinah.
	if short >= 4 && shared >= short-1e-9 {
		return math.Max(dice, containmentScore)
	}
	return dice
}

// containmentScore passes only close pairs (see accept): a brand alone
// ("Swissotel Makkah") must not claim its sister hotel down the street.
const containmentScore = 0.7

func editDistance(a, b string) int {
	ra, rb := []rune(a), []rune(b)
	prev := make([]int, len(rb)+1)
	cur := make([]int, len(rb)+1)
	for j := range prev {
		prev[j] = j
	}
	for i := 1; i <= len(ra); i++ {
		cur[0] = i
		for j := 1; j <= len(rb); j++ {
			cost := 1
			if ra[i-1] == rb[j-1] {
				cost = 0
			}
			cur[j] = min(prev[j]+1, cur[j-1]+1, prev[j-1]+cost)
		}
		prev, cur = cur, prev
	}
	return prev[len(rb)]
}
