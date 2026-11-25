package explore

import (
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
)

// Command is a structured request to move the map: from a click in the
// explorer (no model involved) or from one of the companion's tool calls.
type Command struct {
	Op     string `json:"op"` // fly | route | radius | hotels | walk | tour | city | time | handoff | clear
	City   string `json:"city,omitempty"`
	Target string `json:"target,omitempty"`
	Zoom   string `json:"zoom,omitempty"`
	From   string `json:"from,omitempty"`
	To     string `json:"to,omitempty"`
	Mode   string `json:"mode,omitempty"` // walk | car | train
	// RadiusM is the radius for op=radius (100..5000).
	RadiusM int `json:"radius_m,omitempty"`
	// Hotel filters for op=hotels.
	MaxWalkM int    `json:"max_walk_m,omitempty"`
	MinStars int    `json:"min_stars,omitempty"`
	Area     string `json:"area,omitempty"`
	Limit    int    `json:"limit,omitempty"`
	// Food and search: near Target, cuisine keyword, price band, free text.
	Cuisine string `json:"cuisine,omitempty"`
	Band    string `json:"band,omitempty"` // budget | mid | upscale
	Query   string `json:"query,omitempty"`
	Zone    string `json:"zone,omitempty"` // op=walk
	Tour    string `json:"tour,omitempty"` // op=tour
	Time    string `json:"time,omitempty"` // op=time: dawn | day | dusk | night
	Prompt  string `json:"prompt,omitempty"`
	Label   string `json:"label,omitempty"`
}

// Near is one point inside a radius.
type Near struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	DistanceM int    `json:"distance_m"`
}

// Action is what the client performs: the camera, the companion's flight,
// and the overlays all follow it. Every number in it is computed here.
type Action struct {
	Type   string `json:"type"` // city | fly | route | radius | hotels | pois | highlight | walk | tour | time | handoff | clear
	City   string `json:"city,omitempty"`
	Target string `json:"target,omitempty"`
	Zoom   string `json:"zoom,omitempty"`

	From        *Point       `json:"from,omitempty"`
	To          *Point       `json:"to,omitempty"`
	Mode        string       `json:"mode,omitempty"`
	Points      [][2]float64 `json:"points,omitempty"`
	DistanceM   int          `json:"distance_m,omitempty"`
	Minutes     int          `json:"minutes,omitempty"`
	SlowMinutes int          `json:"slow_minutes,omitempty"`
	Curated     string       `json:"curated,omitempty"` // curated path ID
	Advice      string       `json:"advice,omitempty"`  // e.g. "taxi" when a walk is long

	Center       *Point `json:"center,omitempty"`
	RadiusM      int    `json:"radius_m,omitempty"`
	Inside       []Near `json:"inside,omitempty"`
	MosqueInside bool   `json:"mosque_inside,omitempty"`

	IDs    []string `json:"ids,omitempty"`
	Zone   string   `json:"zone,omitempty"`
	Tour   string   `json:"tour,omitempty"`
	Time   string   `json:"time,omitempty"`
	Prompt string   `json:"prompt,omitempty"`
	Label  string   `json:"label,omitempty"`
	Note   string   `json:"note,omitempty"`
}

// Errors the companion turns into a recoverable tool failure.
var (
	ErrUnknownID = errors.New("unknown place or hotel id")
	ErrBadArgs   = errors.New("invalid arguments")
)

// Exec resolves one command into an action, a compact digest of the facts
// for the model, and a templated sentence the companion can say as is.
func (p *Profile) Exec(c Command, locale string) (Action, map[string]any, string, error) {
	t := func(en, id string, a ...any) string {
		if locale == "id" {
			return fmt.Sprintf(id, a...)
		}
		return fmt.Sprintf(en, a...)
	}
	switch c.Op {
	case "city":
		city, ok := p.City(c.City)
		if !ok {
			return Action{}, nil, "", fmt.Errorf("%w: city %q", ErrUnknownID, c.City)
		}
		return Action{Type: "city", City: city.ID}, map[string]any{"city": city.ID}, city.Intro.In(locale), nil

	case "fly":
		pt, ok := p.Point(c.Target, locale)
		if !ok {
			return Action{}, nil, "", fmt.Errorf("%w: %q", ErrUnknownID, c.Target)
		}
		zoom := oneOf(c.Zoom, "close", "wide", "close", "street")
		d := map[string]any{"id": pt.ID, "name": pt.Name, "kind": pt.Kind}
		say := pt.Name
		if pl, ok := p.Place(pt.ID); ok {
			d["summary"], d["story"], d["tip"] = pl.Summary.In(locale), pl.Story.In(locale), pl.Tip.In(locale)
			if pl.Height > 0 {
				d["height_m"] = pl.Height
			}
			if pl.Walk != "" {
				d["walkable_3d"] = pl.Walk
			}
			if pl.Approx {
				d["position"] = "approximate"
			}
			say = pl.Story.In(locale)
		} else if h, ok := p.Hotel(pt.ID); ok {
			d["walk_m_to_mosque"] = h.WalkM
			if h.Stars > 0 {
				d["stars"] = h.Stars
			}
			if h.Area != "" {
				d["area"] = h.Area
			}
			if h.Estimated {
				d["walk_is_estimate"] = "straight line to the mosque outline × 1.25, from the map"
			}
			if h.Levels > 0 {
				d["floors"] = h.Levels
			}
			if h.Rooms > 0 {
				d["rooms"] = h.Rooms
			}
			if h.Note != "" {
				d["note"] = h.Note
			}
			if s := h.Supplier; s != nil {
				// No prices here: rates depend on dates and come from the card.
				d["bookable"] = fmt.Sprintf("listed by %s (%s data) as %q; the user can check live rates for their dates on the hotel card", strings.ToUpper(s.Provider), s.Mode, s.Name)
				if s.Stars > 0 && h.Stars == 0 {
					d["supplier_stars"] = s.Stars
				}
			}
			say = hotelSay(h, locale)
		} else if x, ok := p.Poi(pt.ID); ok {
			poiDigest(x, locale, d)
			say = poiSay(x, locale)
		}
		return Action{Type: "fly", City: pt.City, Target: pt.ID, Zoom: zoom}, d, say, nil

	case "route":
		return p.route(c, locale)

	case "radius":
		ctr, ok := p.Point(c.Target, locale)
		if !ok {
			return Action{}, nil, "", fmt.Errorf("%w: %q", ErrUnknownID, c.Target)
		}
		r := c.RadiusM
		if r == 0 {
			r = 1000
		}
		if r < 100 || r > 5000 {
			return Action{}, nil, "", fmt.Errorf("%w: radius_m must be 100..5000", ErrBadArgs)
		}
		inside, mosque := p.inside(ctr, float64(r), locale)
		a := Action{Type: "radius", City: ctr.City, Center: &ctr, RadiusM: r, Inside: inside, MosqueInside: mosque}
		places, hotels, food := 0, 0, 0
		var names []string
		for _, n := range inside {
			if n.Kind == "hotel" {
				hotels++
				continue
			}
			if isFood(n.Kind) {
				food++
				continue
			}
			places++
			if len(names) < 3 {
				names = append(names, n.Name)
			}
		}
		d := map[string]any{"center": ctr.Name, "radius_m": r, "places_inside": places, "hotels_inside": hotels, "places_to_eat_inside": food,
			"main_mosque_inside": mosque, "nearest": firstN(inside, 6)}
		var say string
		if places == 0 {
			say = t("Within %s of %s there are %d hotels and no landmarks.", "Dalam radius %s dari %s ada %d hotel dan tidak ada landmark.", fmtM(r, locale), ctr.Name, hotels)
		} else {
			say = t("Within %s of %s: %d places, including %s, %d hotels and %d places to eat.", "Dalam radius %s dari %s: %d tempat, termasuk %s, %d hotel, dan %d tempat makan.",
				fmtM(r, locale), ctr.Name, places, strings.Join(names, ", "), hotels, food)
		}
		return a, d, say, nil

	case "hotels":
		city := c.City
		if city == "" {
			city = "MAK"
		}
		near, hasNear := p.Point(c.Target, locale)
		if hasNear {
			city = near.City
		}
		q := strings.TrimSpace(core(c.Query))
		var out []Hotel
		for _, h := range p.Hotels {
			if h.City != city || (c.MaxWalkM > 0 && h.WalkM > c.MaxWalkM) || h.Stars < float64(c.MinStars) ||
				(c.Area != "" && !strings.EqualFold(h.Area, c.Area)) ||
				(q != "" && !strings.Contains(core(h.Name+" "+h.NameAR+" "+h.Brand+" "+h.SupplierName()), " "+q+" ") && !strings.Contains(core(h.Name+" "+h.NameAR+" "+h.Brand+" "+h.SupplierName()), q)) {
				continue
			}
			if hasNear && c.RadiusM > 0 && Distance(near.Lat, near.Lon, h.Lat, h.Lon) > float64(c.RadiusM) {
				continue
			}
			out = append(out, h)
		}
		sort.SliceStable(out, func(i, j int) bool {
			if hasNear {
				return Distance(near.Lat, near.Lon, out[i].Lat, out[i].Lon) < Distance(near.Lat, near.Lon, out[j].Lat, out[j].Lon)
			}
			if out[i].WalkM != out[j].WalkM {
				return out[i].WalkM < out[j].WalkM
			}
			return out[i].Stars > out[j].Stars
		})
		lim := c.Limit
		if lim <= 0 || lim > 12 {
			lim = 8
		}
		if len(out) > lim {
			out = out[:lim]
		}
		ids := make([]string, len(out))
		list := make([]map[string]any, len(out))
		for i, h := range out {
			ids[i] = h.ID
			list[i] = map[string]any{"id": h.ID, "name": h.Name, "walk_m": h.WalkM,
				"walk_minutes": walkMinutes(float64(h.WalkM), walkMPerMin), "slow_walk_minutes": walkMinutes(float64(h.WalkM), slowMPerMin)}
			if h.Stars > 0 {
				list[i]["stars"] = h.Stars
			}
			if h.Estimated {
				list[i]["walk_is_estimate"] = true
			}
			if h.Supplier != nil {
				list[i]["bookable"] = true
			}
		}
		a := Action{Type: "hotels", City: city, IDs: ids, Label: c.Label}
		d := map[string]any{"count": len(out), "hotels": list}
		say := t("I've marked %d hotels on the map, closest first.", "Saya tandai %d hotel di peta, mulai dari yang terdekat.", len(out))
		if len(out) == 0 {
			say = t("No hotel matches that; try a longer walk or fewer stars.", "Tidak ada hotel yang cocok; coba jarak jalan lebih jauh atau bintang lebih rendah.")
		}
		return a, d, say, nil

	case "food":
		return p.food(c, locale)

	case "search":
		hits := p.search(c.Query, c.City, locale)
		if len(hits) == 0 {
			return Action{}, nil, "", fmt.Errorf("%w: nothing named %q on the map", ErrUnknownID, c.Query)
		}
		best := hits[0]
		a, d, say, err := p.Exec(Command{Op: "fly", Target: best.ID, Zoom: "street"}, locale)
		if err != nil {
			return Action{}, nil, "", err
		}
		var others []map[string]any
		for _, h := range hits[1:] {
			others = append(others, map[string]any{"id": h.ID, "name": h.Name, "kind": h.Kind, "city": h.City})
		}
		if len(others) > 0 {
			d["other_matches"] = others
		}
		return a, d, say, nil

	case "walk":
		w, ok := p.Walk(oneOf(c.Zone, "uhud"))
		if !ok {
			return Action{}, nil, "", fmt.Errorf("%w: walk %q", ErrUnknownID, c.Zone)
		}
		return Action{Type: "walk", City: "MED", Zone: w.ID}, map[string]any{"zone": w.ID, "title": w.Title.In(locale)},
			t("Let's walk at %s — use W/S or scroll to move, and drag to look around.", "Ayo berjalan di %s — W/S atau gulir untuk melangkah, seret untuk menoleh.", w.Title.In(locale)), nil

	case "tour":
		tr, ok := p.Tour(c.Tour)
		if !ok {
			return Action{}, nil, "", fmt.Errorf("%w: tour %q", ErrUnknownID, c.Tour)
		}
		return Action{Type: "tour", City: tr.City, Tour: tr.ID}, map[string]any{"tour": tr.ID, "title": tr.Title.In(locale), "steps": len(tr.Steps)},
			tr.Title.In(locale), nil

	case "time":
		tm := oneOf(c.Time, "", "dawn", "day", "dusk", "night")
		if tm == "" {
			return Action{}, nil, "", fmt.Errorf("%w: time", ErrBadArgs)
		}
		return Action{Type: "time", Time: tm}, map[string]any{"time": tm}, "", nil

	case "handoff":
		prompt := strings.TrimSpace(c.Prompt)
		if prompt == "" || len([]rune(prompt)) > 600 {
			return Action{}, nil, "", fmt.Errorf("%w: prompt", ErrBadArgs)
		}
		label := c.Label
		if label == "" {
			label = t("Plan this trip", "Rencanakan perjalanan ini")
		}
		return Action{Type: "handoff", Prompt: prompt, Label: label},
			map[string]any{"button_shown": label, "note": "Nothing is priced yet: the traveller taps the button to open the planner, which builds live packages."},
			t("When you're ready, I can price this from your city — flights, hotels and transfers.", "Kalau sudah siap, saya bisa hitungkan dari kota Anda — tiket, hotel, dan transfer."), nil

	case "highlight":
		var ids []string
		for _, id := range strings.Split(c.Target, ",") {
			if _, ok := p.Point(strings.TrimSpace(id), locale); ok {
				ids = append(ids, strings.TrimSpace(id))
			}
		}
		if len(ids) == 0 {
			return Action{}, nil, "", fmt.Errorf("%w: highlight", ErrUnknownID)
		}
		return Action{Type: "highlight", IDs: ids, Label: c.Label}, map[string]any{"ids": ids}, "", nil

	case "clear":
		return Action{Type: "clear"}, map[string]any{}, "", nil
	}
	return Action{}, nil, "", fmt.Errorf("%w: op %q", ErrBadArgs, c.Op)
}

// route computes a route between two points. A curated path wins; a hotel
// to its city's mosque uses the supplier's walking distance, so the map
// agrees with the stay cards; otherwise straight line × detour factor.
func (p *Profile) route(c Command, locale string) (Action, map[string]any, string, error) {
	from, ok1 := p.Point(c.From, locale)
	to, ok2 := p.Point(c.To, locale)
	if !ok1 || !ok2 {
		return Action{}, nil, "", fmt.Errorf("%w: from %q to %q", ErrUnknownID, c.From, c.To)
	}
	if from.ID == to.ID {
		return Action{}, nil, "", fmt.Errorf("%w: from and to are the same", ErrBadArgs)
	}
	if from.City != to.City {
		return Action{}, nil, "", fmt.Errorf("%w: from and to are in different cities; use the journey view (HJZ)", ErrBadArgs)
	}
	mode := oneOf(c.Mode, "walk", "walk", "car", "train")
	a := Action{Type: "route", City: from.City, From: &from, To: &to, Mode: mode}
	var dist float64
	if path, rev, ok := p.curated(from.ID, to.ID, mode); ok {
		a.Curated = path.ID
		a.Points = path.Points
		if rev {
			a.Points = reversed(path.Points)
		}
		dist = PolylineM(path.Points)
		if path.DistanceM > 0 {
			dist = float64(path.DistanceM)
		}
		a.Note = path.Note.In(locale)
		if path.Minutes > 0 {
			a.Minutes = path.Minutes
		}
	} else {
		if mode == "train" {
			return Action{}, nil, "", fmt.Errorf("%w: no train between these places; use walk or car", ErrBadArgs)
		}
		hotel, mosque := from, to
		if to.Kind == "hotel" {
			hotel, mosque = to, from
		}
		city, _ := p.City(from.City)
		switch {
		case hotel.Kind == "hotel" && mode == "walk" && p.mosqueSide(city, mosque.ID) && hotel.WalkM > 0:
			// Walk to the gate nearest the hotel, at the supplier's distance.
			gate := p.nearestGate(city, hotel, locale)
			if mosque.ID == city.Mosque && gate.ID != "" {
				mosque = gate
			}
			dist = float64(hotel.WalkM)
			if hotel.ID == from.ID {
				a.To = &mosque
			} else {
				a.From = &mosque
			}
			a.Note = t3(locale, "Walking distance as the hotel lists it.", "Jarak jalan kaki sesuai data hotel.")
			if h, ok := p.Hotel(hotel.ID); ok && h.Estimated {
				a.Note = t3(locale, "Estimated from the map: straight line to the mosque × 1.25.", "Perkiraan dari peta: garis lurus ke masjid × 1,25.")
			}
		default:
			straight := Distance(from.Lat, from.Lon, to.Lat, to.Lon)
			if mode == "walk" {
				dist = straight * walkDetour
			} else {
				dist = straight * roadDetour
			}
		}
		a.Points = [][2]float64{{a.From.Lat, a.From.Lon}, {a.To.Lat, a.To.Lon}}
	}
	a.DistanceM = roundM(dist)
	if a.Minutes == 0 {
		if mode == "walk" {
			a.Minutes = walkMinutes(dist, walkMPerMin)
		} else {
			a.Minutes = roadMinutes(dist)
		}
	}
	if mode == "walk" {
		a.SlowMinutes = walkMinutes(dist, slowMPerMin)
		if a.SlowMinutes < a.Minutes {
			a.SlowMinutes = a.Minutes
		}
		if dist > walkAdvisoryM {
			a.Advice = "taxi"
		}
	}
	d := map[string]any{"from": a.From.Name, "to": a.To.Name, "mode": mode, "distance_m": a.DistanceM, "distance_km": km1(a.DistanceM),
		"minutes": a.Minutes}
	if a.SlowMinutes > 0 {
		d["slow_pace_minutes"] = a.SlowMinutes
	}
	if a.Advice != "" {
		d["advice"] = "long walk: suggest a taxi or bus"
	}
	if a.Note != "" {
		d["note"] = a.Note
	}
	return a, d, routeSay(a, locale), nil
}

func routeSay(a Action, locale string) string {
	dist := fmtM(a.DistanceM, locale)
	switch a.Mode {
	case "walk":
		s := t3(locale,
			fmt.Sprintf("From %s to %s is about %s on foot — around %s at a relaxed pace", a.From.Name, a.To.Name, dist, fmtMin(a.Minutes, locale)),
			fmt.Sprintf("Dari %s ke %s sekitar %s jalan kaki — kira-kira %d menit dengan langkah santai", a.From.Name, a.To.Name, dist, a.Minutes))
		if a.SlowMinutes > a.Minutes {
			s += t3(locale, fmt.Sprintf(", %s if you walk slowly.", fmtMin(a.SlowMinutes, locale)), fmt.Sprintf(", %d menit bila pelan.", a.SlowMinutes))
		} else {
			s += "."
		}
		if a.Advice == "taxi" {
			s += t3(locale, " That's a long walk in the heat; a taxi or bus is kinder.", " Itu jauh untuk berjalan di bawah terik; taksi atau bus lebih bersahabat.")
		}
		return s
	case "train":
		return t3(locale,
			fmt.Sprintf("By Haramain train, %s to %s is about %s — around %s.", a.From.Name, a.To.Name, dist, fmtMin(a.Minutes, locale)),
			fmt.Sprintf("Dengan kereta Haramain, %s ke %s sekitar %s — kurang lebih %s.", a.From.Name, a.To.Name, dist, fmtMin(a.Minutes, locale)))
	}
	return t3(locale,
		fmt.Sprintf("By car, %s to %s is about %s — around %s, longer at prayer times.", a.From.Name, a.To.Name, dist, fmtMin(a.Minutes, locale)),
		fmt.Sprintf("Dengan mobil, %s ke %s sekitar %s — kurang lebih %s, lebih lama menjelang waktu salat.", a.From.Name, a.To.Name, dist, fmtMin(a.Minutes, locale)))
}

func (p *Profile) curated(from, to, mode string) (Path, bool, bool) {
	for _, x := range p.Paths {
		if x.Mode != mode {
			continue
		}
		if x.From == from && x.To == to {
			return x, false, true
		}
		if x.From == to && x.To == from {
			return x, true, true
		}
	}
	return Path{}, false, false
}

// mosqueSide reports whether id is the city's main mosque or one of its gates.
func (p *Profile) mosqueSide(c City, id string) bool {
	if id == c.Mosque {
		return true
	}
	pl, ok := p.Place(id)
	return ok && pl.City == c.ID && pl.Kind == "gate"
}

func (p *Profile) nearestGate(c City, from Point, locale string) Point {
	var best Point
	bd := math.MaxFloat64
	for _, pl := range p.Places {
		if pl.City != c.ID || pl.Kind != "gate" {
			continue
		}
		if d := Distance(from.Lat, from.Lon, pl.Lat, pl.Lon); d < bd {
			bd = d
			best = Point{ID: pl.ID, Name: pl.Name.In(locale), Kind: pl.Kind, City: pl.City, Lat: pl.Lat, Lon: pl.Lon}
		}
	}
	return best
}

// inside lists the places and hotels within r metres of ctr, nearest first.
// The main mosque counts as inside when its edge is within the radius.
func (p *Profile) inside(ctr Point, r float64, locale string) ([]Near, bool) {
	var out []Near
	mosque := false
	city, _ := p.City(ctr.City)
	for _, pl := range p.Places {
		if pl.City != ctr.City || pl.ID == ctr.ID || pl.Model == "none" {
			continue
		}
		d := Distance(ctr.Lat, ctr.Lon, pl.Lat, pl.Lon)
		edge := d
		if pl.ID == city.Mosque {
			edge = math.Max(0, d-city.MosqueRadius)
		}
		if edge <= r {
			if pl.ID == city.Mosque {
				mosque = true
			}
			out = append(out, Near{ID: pl.ID, Name: pl.Name.In(locale), Kind: pl.Kind, DistanceM: roundM(edge)})
		}
	}
	// A hotel's listed walk is the authority on whether the mosque is "within".
	if ctr.Kind == "hotel" && ctr.WalkM > 0 && ctr.WalkM <= int(r) {
		mosque = true
	}
	for _, h := range p.Hotels {
		if h.City != ctr.City || h.ID == ctr.ID {
			continue
		}
		if d := Distance(ctr.Lat, ctr.Lon, h.Lat, h.Lon); d <= r {
			out = append(out, Near{ID: h.ID, Name: h.Name, Kind: "hotel", DistanceM: roundM(d)})
		}
	}
	for _, x := range p.Pois {
		if x.City != ctr.City || x.ID == ctr.ID || x.Kind == "mosque" {
			continue
		}
		if d := Distance(ctr.Lat, ctr.Lon, x.Lat, x.Lon); d <= r {
			out = append(out, Near{ID: x.ID, Name: x.DisplayName(), Kind: x.Kind, DistanceM: roundM(d)})
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].DistanceM < out[j].DistanceM })
	return out, mosque
}

func firstN(xs []Near, n int) []Near {
	if len(xs) > n {
		return xs[:n]
	}
	return xs
}

func reversed(pts [][2]float64) [][2]float64 {
	out := make([][2]float64, len(pts))
	for i, p := range pts {
		out[len(pts)-1-i] = p
	}
	return out
}

func oneOf(v, def string, allowed ...string) string {
	for _, a := range allowed {
		if v == a {
			return v
		}
	}
	return def
}

func t3(locale, en, id string) string {
	if locale == "id" {
		return id
	}
	return en
}

// fmtM says a distance: "650 m", "1.2 km" (English) or "1,2 km" (Indonesian).
func fmtM(m int, locale string) string {
	if m < 1000 {
		return fmt.Sprintf("%d m", m)
	}
	s := fmt.Sprintf("%.1f km", float64(m)/1000)
	if m >= 10000 {
		s = fmt.Sprintf("%.0f km", float64(m)/1000)
	}
	s = strings.Replace(s, ".0 km", " km", 1)
	if locale == "id" {
		s = strings.Replace(s, ".", ",", 1)
	}
	return s
}

func fmtMin(m int, locale string) string {
	if m == 1 {
		return t3(locale, "1 minute", "1 menit")
	}
	if m < 60 {
		return t3(locale, fmt.Sprintf("%d minutes", m), fmt.Sprintf("%d menit", m))
	}
	h, r := m/60, m%60
	if r == 0 {
		return t3(locale, fmt.Sprintf("%d h", h), fmt.Sprintf("%d jam", h))
	}
	return t3(locale, fmt.Sprintf("%d h %d min", h, r), fmt.Sprintf("%d jam %d menit", h, r))
}

func km1(m int) float64 { return math.Round(float64(m)/100) / 10 }

func hotelSay(h Hotel, locale string) string {
	stars := ""
	if h.Stars > 0 {
		stars = t3(locale, fmt.Sprintf(", %g stars", h.Stars), fmt.Sprintf(", bintang %g", h.Stars))
	}
	about := t3(locale, "about", "sekitar")
	if h.Estimated {
		about = t3(locale, "roughly", "kira-kira")
	}
	return t3(locale,
		fmt.Sprintf("%s%s: %s %d m on foot to the mosque.", h.Name, stars, about, h.WalkM),
		fmt.Sprintf("%s%s: %s %d m jalan kaki ke masjid.", h.Name, stars, about, h.WalkM))
}
