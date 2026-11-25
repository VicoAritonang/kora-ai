package explore

import (
	"embed"
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"strings"
)

// Real places from OpenStreetMap (ODbL), prepared by scripts/explore-osm.mjs:
// hotels, restaurants and cafés (what they sell and an estimated price
// band), parks, mosques, attractions. Hotel walking distances are estimated
// from the real outline of the main mosque.

//go:embed data/*.json
var osmFiles embed.FS

// PoiName is a place name in English (or the local name) and Arabic.
type PoiName struct {
	EN string `json:"en"`
	AR string `json:"ar,omitempty"`
}

// Poi is one real place on the map.
type Poi struct {
	ID      string  `json:"id"`
	City    string  `json:"city"`
	Kind    string  `json:"kind"` // hotel | restaurant | fast_food | cafe | food_court | park | mosque | attraction | mall
	Name    PoiName `json:"name"`
	Lat     float64 `json:"lat"`
	Lon     float64 `json:"lon"`
	Subtype string  `json:"subtype,omitempty"`
	Brand   string  `json:"brand,omitempty"`
	// Hotels.
	Stars   float64 `json:"stars,omitempty"`
	Rooms   int     `json:"rooms,omitempty"`
	Levels  float64 `json:"levels,omitempty"`
	Website string  `json:"website,omitempty"`
	// Food: what is sold and an estimated price band per person in SAR.
	Food         *Text    `json:"food,omitempty"`
	Cuisine      []string `json:"cuisine,omitempty"`
	Price        []int    `json:"price,omitempty"`
	PriceBand    string   `json:"price_band,omitempty"` // budget | mid | upscale
	OpeningHours string   `json:"opening_hours,omitempty"`
	// Parks.
	AreaM2 int `json:"area_m2,omitempty"`
	// MosqueEdgeM is the straight distance to the main mosque's outline.
	MosqueEdgeM      *int `json:"mosque_edge_m,omitempty"`
	InferredBuilding bool `json:"inferred_building,omitempty"`
	HasBuilding      bool `json:"has_building"`
}

// LoadOSM reads the embedded places, by city.
func LoadOSM() map[string][]Poi {
	out := map[string][]Poi{}
	for city, file := range map[string]string{"MAK": "data/mak.json", "MED": "data/med.json"} {
		b, err := osmFiles.ReadFile(file)
		if err != nil {
			continue
		}
		var ps []Poi
		if json.Unmarshal(b, &ps) == nil {
			out[city] = ps
		}
	}
	return out
}

// DisplayName is the name to show: English when known, else the local one.
func (p Poi) DisplayName() string {
	if p.Name.EN != "" {
		return p.Name.EN
	}
	if p.Name.AR != "" {
		return p.Name.AR
	}
	return strings.ToUpper(p.Kind[:1]) + p.Kind[1:]
}

func isFood(kind string) bool {
	return kind == "restaurant" || kind == "fast_food" || kind == "cafe" || kind == "food_court"
}

// hotelFromPoi turns a mapped hotel into the explorer's hotel, with an
// estimated walk: straight distance to the mosque outline × walkDetour.
func hotelFromPoi(p Poi, c City, mosque Place) Hotel {
	edge := 0.0
	if p.MosqueEdgeM != nil {
		edge = float64(*p.MosqueEdgeM)
	} else {
		edge = math.Max(0, Distance(p.Lat, p.Lon, mosque.Lat, mosque.Lon)-c.MosqueRadius)
	}
	walk := roundM(edge*walkDetour + 20)
	return Hotel{
		ID: p.ID, City: p.City, Name: p.DisplayName(), NameAR: p.Name.AR, Stars: p.Stars, WalkM: walk, Estimated: true,
		Lat: p.Lat, Lon: p.Lon, Rooms: p.Rooms, Levels: p.Levels, Website: p.Website, Brand: p.Brand, Source: "osm",
		Note: strings.ReplaceAll(p.Subtype, "_", " "),
	}
}

// Poi finds a place by ID.
func (p *Profile) Poi(id string) (Poi, bool) {
	if p.poiIndex == nil {
		p.poiIndex = map[string]int{}
		for i, x := range p.Pois {
			p.poiIndex[x.ID] = i
		}
	}
	if i, ok := p.poiIndex[id]; ok {
		return p.Pois[i], true
	}
	return Poi{}, false
}

// food lists restaurants and cafés near a point, nearest first.
func (p *Profile) food(c Command, locale string) (Action, map[string]any, string, error) {
	city := c.City
	near, ok := p.Point(c.Target, locale)
	if ok {
		city = near.City
	} else {
		cc, okc := p.City(city)
		if !okc || cc.Mosque == "" {
			return Action{}, nil, "", fmt.Errorf("%w: food needs a place or a city", ErrBadArgs)
		}
		near, _ = p.Point(cc.Mosque, locale)
	}
	r := c.RadiusM
	if r <= 0 {
		r = 800
	}
	if r > 5000 {
		r = 5000
	}
	want := strings.ToLower(strings.TrimSpace(c.Cuisine))
	type hit struct {
		p Poi
		d float64
	}
	find := func(band, cuisine string, radius int) []hit {
		var out []hit
		for _, x := range p.Pois {
			if x.City != city || !isFood(x.Kind) || (band != "" && x.PriceBand != band) || (cuisine != "" && !matchesCuisine(x, cuisine)) {
				continue
			}
			if d := Distance(near.Lat, near.Lon, x.Lat, x.Lon); d <= float64(radius) {
				out = append(out, hit{x, d})
			}
		}
		return out
	}
	// Nothing that strict? Relax step by step and say what was relaxed.
	hits := find(c.Band, want, r)
	relaxed := ""
	for _, step := range []struct {
		band, cuisine string
		radius        int
		note          string
	}{
		{c.Band, want, min(r*2, 3000), "wider radius"},
		{"", want, min(r*2, 3000), "any price"},
		{c.Band, "", r, "other cuisines"},
		{"", "", r, "any cuisine and price"},
	} {
		if len(hits) > 0 {
			break
		}
		if hits = find(step.band, step.cuisine, step.radius); len(hits) > 0 {
			relaxed, r = step.note, step.radius
		}
	}
	sort.SliceStable(hits, func(i, j int) bool { return hits[i].d < hits[j].d })
	lim := c.Limit
	if lim <= 0 || lim > 12 {
		lim = 8
	}
	if len(hits) > lim {
		hits = hits[:lim]
	}
	ids := make([]string, len(hits))
	list := make([]map[string]any, len(hits))
	for i, h := range hits {
		ids[i] = h.p.ID
		e := map[string]any{"id": h.p.ID, "name": h.p.DisplayName(), "kind": h.p.Kind, "distance_m": roundM(h.d)}
		if h.p.Food != nil {
			e["sells"] = h.p.Food.In(locale)
		}
		if len(h.p.Price) == 2 {
			e["price_sar_per_person_estimate"] = fmt.Sprintf("%d-%d", h.p.Price[0], h.p.Price[1])
		}
		list[i] = e
	}
	label := c.Label
	if label == "" {
		label = t3(locale, "Places to eat near ", "Tempat makan dekat ") + near.Name
	}
	a := Action{Type: "pois", City: city, IDs: ids, Label: label, Center: &near, RadiusM: r}
	d := map[string]any{"near": near.Name, "radius_m": r, "count": len(hits), "places": list,
		"note": "prices are estimates per person from cuisine and brand, not menus"}
	if relaxed != "" {
		d["no_exact_match"] = fmt.Sprintf("nothing matched %q exactly; showing %s instead", strings.TrimSpace(want+" "+c.Band), relaxed)
	}
	say := t3(locale,
		fmt.Sprintf("I've marked %d places to eat within %s of %s. Prices shown are estimates.", len(hits), fmtM(r, locale), near.Name),
		fmt.Sprintf("Saya tandai %d tempat makan dalam %s dari %s. Harga yang tampil adalah estimasi.", len(hits), fmtM(r, locale), near.Name))
	if len(hits) == 0 {
		say = t3(locale, "I couldn't find a mapped place to eat there; try a wider radius.", "Belum ada tempat makan yang terpetakan di sana; coba radius yang lebih luas.")
	}
	return a, d, say, nil
}

func matchesCuisine(x Poi, want string) bool {
	for _, c := range x.Cuisine {
		if strings.Contains(c, want) || strings.Contains(want, c) {
			return true
		}
	}
	hay := strings.ToLower(x.Name.EN + " " + x.Name.AR + " " + x.Brand + " " + x.Kind)
	if x.Food != nil {
		hay += " " + strings.ToLower(x.Food.EN+" "+x.Food.ID)
	}
	return strings.Contains(hay, want)
}

// search finds landmarks, hotels and places by name; the best match first.
func (p *Profile) search(q, city, locale string) []Point {
	q = strings.TrimSpace(core(q))
	if len([]rune(q)) < 2 {
		return nil
	}
	type hit struct {
		pt    Point
		score int
	}
	var hits []hit
	score := func(names ...string) int {
		best := 0
		for _, n := range names {
			n = strings.TrimSpace(core(n))
			switch {
			case n == "":
			case n == q:
				best = max(best, 3)
			case strings.HasPrefix(n, q):
				best = max(best, 2)
			case strings.Contains(n, q):
				best = max(best, 1)
			}
		}
		return best
	}
	for _, pl := range p.Places {
		if s := score(append([]string{pl.Name.EN, pl.Name.ID, pl.Arabic}, pl.Aliases...)...); s > 0 {
			pt, _ := p.Point(pl.ID, locale)
			hits = append(hits, hit{pt, s + 1}) // landmarks win ties
		}
	}
	for _, h := range p.Hotels {
		if s := score(h.Name, h.NameAR, h.Brand, h.SupplierName()); s > 0 {
			pt, _ := p.Point(h.ID, locale)
			hits = append(hits, hit{pt, s})
		}
	}
	for _, x := range p.Pois {
		if s := score(x.Name.EN, x.Name.AR, x.Brand); s > 0 {
			pt, _ := p.Point(x.ID, locale)
			hits = append(hits, hit{pt, s})
		}
	}
	sort.SliceStable(hits, func(i, j int) bool {
		if hits[i].score != hits[j].score {
			return hits[i].score > hits[j].score
		}
		return (hits[i].pt.City == city) && hits[j].pt.City != city
	})
	out := make([]Point, 0, 5)
	for _, h := range hits {
		if len(out) == 5 {
			break
		}
		out = append(out, h.pt)
	}
	return out
}

// poiDigest is what the companion learns when it flies to a real place.
func poiDigest(x Poi, locale string, d map[string]any) {
	d["source"] = "OpenStreetMap"
	if x.Name.AR != "" && x.Name.AR != x.Name.EN {
		d["name_ar"] = x.Name.AR
	}
	if x.Food != nil {
		d["sells"] = x.Food.In(locale)
	}
	if len(x.Price) == 2 {
		d["price_sar_per_person_estimate"] = fmt.Sprintf("%d-%d", x.Price[0], x.Price[1])
		d["price_band"] = x.PriceBand
	}
	if x.OpeningHours != "" {
		d["opening_hours"] = x.OpeningHours
	}
	if x.AreaM2 > 0 {
		d["area_m2"] = x.AreaM2
	}
	if x.MosqueEdgeM != nil {
		d["straight_m_to_main_mosque"] = *x.MosqueEdgeM
	}
	if x.Subtype != "" {
		d["type"] = x.Subtype
	}
}

func poiSay(x Poi, locale string) string {
	name := x.DisplayName()
	switch {
	case isFood(x.Kind) && x.Food != nil && len(x.Price) == 2:
		return t3(locale,
			fmt.Sprintf("%s: %s, roughly SAR %d–%d per person (estimate).", name, x.Food.EN, x.Price[0], x.Price[1]),
			fmt.Sprintf("%s: %s, kira-kira SAR %d–%d per orang (estimasi).", name, x.Food.ID, x.Price[0], x.Price[1]))
	case x.Kind == "park":
		if name == "Park" {
			name = t3(locale, "This park", "Taman ini")
		}
		return t3(locale, name+": a green space to rest between prayers.", name+": ruang hijau untuk beristirahat di sela waktu salat.")
	case x.Kind == "mosque":
		return t3(locale, name+": a neighbourhood mosque.", name+": masjid lingkungan.")
	}
	return name
}
