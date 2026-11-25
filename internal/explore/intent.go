package explore

import (
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode"
)

// The rule-based companion: when no model is configured or the model
// fails, intent rules over the profile still move the map. English and
// Indonesian phrasing; place names come from the catalogue's aliases.

type mention struct {
	pos  int
	id   string
	city string
	size int
}

var (
	radiusRe = regexp.MustCompile(`(\d+(?:[.,]\d+)?)\s*(km|kilometers?|kilometres?|kilometer|m|meters?|metres?|meter)\b`)
	starsRe  = regexp.MustCompile(`(?:(\d)\s*(?:stars?|bintang|\*))|(?:bintang\s*(\d))`)
)

func has(s string, words ...string) bool {
	for _, w := range words {
		if strings.Contains(s, w) {
			return true
		}
	}
	return false
}

func normalize(s string) string {
	rs := []rune(strings.ToLower(s))
	var b strings.Builder
	for i, r := range rs {
		switch {
		case r == '\'' || r == '’' || r == '`':
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
		// Keep separators inside numbers ("1,5 km"), drop them elsewhere.
		case (r == '.' || r == ',') && i > 0 && i < len(rs)-1 && unicode.IsDigit(rs[i-1]) && unicode.IsDigit(rs[i+1]):
			b.WriteRune(r)
		default:
			b.WriteByte(' ')
		}
	}
	return " " + strings.Join(strings.Fields(b.String()), " ") + " "
}

var generic = map[string]bool{"hotel": true, "hotels": true, "فندق": true, "restaurant": true, "restoran": true, "مطعم": true,
	"cafe": true, "kafe": true, "café": true, "كافيه": true, "suites": true, "residence": true, "apartments": true}

// core is a name without punctuation and generic words ("Dar Al-Taqwa
// Hotel" → "dar al taqwa"), padded with spaces for whole-word matching.
func core(name string) string {
	var keep []string
	for _, w := range strings.Fields(normalize(name)) {
		if !generic[w] {
			keep = append(keep, w)
		}
	}
	return " " + strings.Join(keep, " ") + " "
}

// mentions finds the places and hotels named in the message, in order.
// A generic alias ("mosque", "train station") resolves to the current city.
func (p *Profile) mentions(msg, city string) []mention {
	var found []mention
	try := func(alias, id, c string) {
		a := normalize(alias)
		if len(strings.TrimSpace(a)) < 3 {
			return
		}
		if i := strings.Index(msg, a); i >= 0 {
			found = append(found, mention{pos: i, id: id, city: c, size: len(a)})
		}
	}
	// Real places: matched by their core name, which must say something.
	tryCore := func(name, id, c string) {
		a := core(name)
		if len([]rune(strings.TrimSpace(a))) < 5 {
			return
		}
		if i := strings.Index(msg, a); i >= 0 {
			found = append(found, mention{pos: i, id: id, city: c, size: len(a)})
		}
	}
	for _, pl := range p.Places {
		try(pl.Name.EN, pl.ID, pl.City)
		try(pl.Name.ID, pl.ID, pl.City)
		for _, a := range pl.Aliases {
			try(a, pl.ID, pl.City)
		}
	}
	for _, h := range p.Hotels {
		tryCore(h.Name, h.ID, h.City)
		if h.NameAR != "" {
			tryCore(h.NameAR, h.ID, h.City)
		}
		if n := h.SupplierName(); n != "" {
			tryCore(n, h.ID, h.City)
		}
	}
	for _, x := range p.Pois {
		if x.Kind != "mosque" {
			tryCore(x.Name.EN, x.ID, x.City)
		}
	}
	// Longest match first, then drop overlaps; ambiguous aliases prefer the
	// current city.
	sort.SliceStable(found, func(i, j int) bool {
		if found[i].size != found[j].size {
			return found[i].size > found[j].size
		}
		return found[i].city == city && found[j].city != city
	})
	var keep []mention
	for _, m := range found {
		overlap := false
		for _, k := range keep {
			if m.pos < k.pos+k.size && k.pos < m.pos+m.size || m.id == k.id {
				overlap = true
				break
			}
		}
		if !overlap {
			keep = append(keep, m)
		}
	}
	sort.SliceStable(keep, func(i, j int) bool { return keep[i].pos < keep[j].pos })
	return keep
}

// Intent turns a message into commands.
func (p *Profile) Intent(raw, city, focus, _ string) []Command {
	msg := normalize(raw)
	ms := p.mentions(msg, city)
	c, _ := p.City(city)

	var cmds []Command
	// Move to the city of the first mention when it is elsewhere.
	if len(ms) > 0 && ms[0].city != city {
		target := ms[0].city
		if pl, ok := p.Place(ms[0].id); ok && pl.Kind == "city" && pl.Goto != "" && city != "HJZ" {
			target = pl.Goto
		}
		cmds = append(cmds, Command{Op: "city", City: target})
		city = target
		c, _ = p.City(city)
		if pl, ok := p.Place(ms[0].id); ok && pl.Goto == city {
			ms = ms[1:]
		}
	}
	distance := has(msg, " how far", " how long", "berapa jauh", "seberapa jauh", "berapa lama", "berapa menit", " jarak ", " distance")
	switch {
	case !distance && has(msg, " price", " harga", " biaya", " cost", " budget", " book ", " booking", " pesan ", " paket", " package", " berapa harga", " berapa biaya", " how much", " plan my", " rencanakan"):
		return append(cmds, Command{Op: "handoff", Prompt: strings.TrimSpace(raw)})

	case has(msg, " tour", " tur ", " show me around", " keliling", " ajak ", " kenalkan", " perkenalkan", " introduce"):
		tour := map[string]string{"MED": "madinah", "MAK": "makkah", "HJZ": "journey"}[city]
		return append(cmds, Command{Op: "tour", Tour: tour})

	case has(msg, " walk", " stroll", " jelajah", " 3d", " jalan jalan", " masuk") && (has(msg, " uhud", " syuhada", " shuhada", " rumah") || focusWalk(p, focus)):
		return append(cmds, Command{Op: "walk", Zone: "uhud"})
	}

	center := focus
	if len(ms) > 0 {
		center = ms[0].id
	}
	// A radius may come alone or after a route in the same message
	// ("how far is it, and show 1 km around").
	var ring *Command
	if m := radiusRe.FindStringSubmatch(msg); m != nil || has(msg, " radius", " within", " around", " sekitar", " sekeliling") {
		if center != "" && (m != nil || !has(msg, " hotel")) {
			r := 1000
			if m != nil {
				v, _ := strconv.ParseFloat(strings.Replace(m[1], ",", ".", 1), 64)
				if strings.HasPrefix(m[2], "k") {
					v *= 1000
				}
				r = int(v)
			}
			if r >= 100 && r <= 5000 && (m != nil || !distance) {
				ring = &Command{Op: "radius", Target: center, RadiusM: r}
			}
		}
	}
	if ring != nil && !distance && !has(msg, " route", " rute", " jalan ke", " walk to", " jalan kaki ke") {
		return append(cmds, *ring)
	}

	if distance || has(msg, " route", " rute", " jalan ke", " way to", " walk to", " jalan kaki ke", " get to", " ke sana", " directions", " arah ke") {
		mode := "walk"
		switch {
		case has(msg, " train", " kereta"):
			mode = "train"
		case has(msg, " taxi", " taksi", " car ", " mobil", " bus ", " drive", " naik "):
			mode = "car"
		}
		var from, to string
		switch {
		case len(ms) >= 2:
			from, to = ms[0].id, ms[1].id
		case len(ms) == 1 && focus != "" && focus != ms[0].id:
			from, to = focus, ms[0].id
		case len(ms) == 1:
			from, to = c.Mosque, ms[0].id
		case focus != "":
			from, to = focus, c.Mosque
		}
		if from != "" && to != "" && from != to {
			if a, ok := p.Point(from, "en"); ok {
				if b, ok := p.Point(to, "en"); ok && mode == "walk" && Distance(a.Lat, a.Lon, b.Lat, b.Lon) > 6000 {
					mode = "car"
				}
			}
			cmds = append(cmds, Command{Op: "route", From: from, To: to, Mode: mode})
			if ring != nil {
				// Ring the traveller's own end: the hotel or the selection.
				if from == focus || strings.HasPrefix(from, "h-") {
					ring.Target = from
				}
				cmds = append(cmds, *ring)
			}
			return cmds
		}
	}
	if ring != nil {
		return append(cmds, *ring)
	}

	if has(msg, " restaurant", " restoran", " rumah makan", " makan", " eat", " food", " kuliner", " cafe", " kafe", " coffee", " kopi", " breakfast", " sarapan", " lunch", " dinner") && city != "HJZ" {
		f := Command{Op: "food", City: city, Target: center}
		for _, k := range []string{"indonesia", "pakistan", "india", "turk", "arab", "saudi", "yemen", "mandi", "kabsa", "broast", "burger", "pizza", "shawarma", "coffee", "kopi", "seafood", "chinese", "egypt", "malay"} {
			if strings.Contains(msg, k) {
				f.Cuisine = map[string]string{"kopi": "coffee", "mandi": "yemeni", "kabsa": "saudi", "turk": "turkish", "pakistan": "pakistani", "india": "indian", "malay": "malaysian", "egypt": "egyptian", "yemen": "yemeni"}[k]
				if f.Cuisine == "" {
					f.Cuisine = k
				}
				break
			}
		}
		switch {
		case has(msg, " murah", " cheap", " hemat", " budget"):
			f.Band = "budget"
		case has(msg, " mewah", " fine dining", " upscale", " fancy"):
			f.Band = "upscale"
		}
		return append(cmds, f)
	}

	if has(msg, " hotel", " penginapan", " menginap", " stay", " where to sleep") && city != "HJZ" {
		h := Command{Op: "hotels", City: city}
		if m := radiusRe.FindStringSubmatch(msg); m != nil {
			v, _ := strconv.ParseFloat(strings.Replace(m[1], ",", ".", 1), 64)
			if strings.HasPrefix(m[2], "k") {
				v *= 1000
			}
			h.MaxWalkM = int(v)
		} else if has(msg, " near", " dekat", " close", " closest", " terdekat", " walking") {
			h.MaxWalkM = 300
		}
		if m := starsRe.FindStringSubmatch(msg); m != nil {
			n, _ := strconv.Atoi(m[1] + m[2])
			h.MinStars = n
		}
		if has(msg, " cheap", " murah", " hemat", " budget") {
			h.MaxWalkM = 0
		}
		return append(cmds, h)
	}

	if tm := timeWord(msg); tm != "" && len(ms) == 0 {
		return append(cmds, Command{Op: "time", Time: tm})
	}
	if len(ms) > 0 {
		cmds = append(cmds, Command{Op: "fly", Target: ms[0].id, Zoom: "close"})
		if tm := timeWord(msg); tm != "" {
			cmds = append(cmds, Command{Op: "time", Time: tm})
		}
	}
	return cmds
}

func focusWalk(p *Profile, focus string) bool {
	pl, ok := p.Place(focus)
	return ok && pl.Walk != ""
}

func timeWord(msg string) string {
	switch {
	case has(msg, " night", " malam", " isya"):
		return "night"
	case has(msg, " dawn", " fajr", " subuh", " fajar", " sunrise"):
		return "dawn"
	case has(msg, " sunset", " dusk", " senja", " maghrib", " sore"):
		return "dusk"
	case has(msg, " midday", " siang", " noon", " daytime"):
		return "day"
	}
	return ""
}
