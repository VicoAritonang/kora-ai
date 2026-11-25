// Package explore is the 3D companion of the Saudi market: a destination
// profile per city (real landmarks with coordinates, hotel areas, curated
// paths, guided tours, a walkable 3D zone) and the companion that moves the
// traveller's map. The model only chooses what to show; every distance,
// walking time and "inside the radius" list is computed here by code, and
// no price ever passes through this package (P1).
package explore

import (
	"fmt"
	"hash/fnv"
	"math"
	"sort"
	"strings"
)

// Text is a string in the two UI languages.
type Text struct {
	EN string `json:"en"`
	ID string `json:"id"`
}

// In picks the locale's text ("id" or anything else for English).
func (t Text) In(locale string) string {
	if locale == "id" && t.ID != "" {
		return t.ID
	}
	return t.EN
}

// City is one scene of the explorer: a holy city or the Hijaz overview.
type City struct {
	ID     string  `json:"id"` // MAK | MED | HJZ
	Name   Text    `json:"name"`
	Arabic string  `json:"arabic"`
	Lat    float64 `json:"lat"`
	Lon    float64 `json:"lon"`
	// Extent is the half size of the scene in metres.
	Extent float64 `json:"extent"`
	// Mosque is the main mosque's place ID (hotel walking distances refer to it).
	Mosque string `json:"mosque,omitempty"`
	// MosqueRadius is the rough half size of the mosque and its plazas, in metres.
	MosqueRadius float64    `json:"mosque_radius,omitempty"`
	Mountains    []Mountain `json:"mountains"`
	Roads        []Road     `json:"roads"`
	// Coast is the shoreline of the overview, sea to the west ([lat, lon]).
	Coast [][2]float64 `json:"coast,omitempty"`
	// Relief exaggerates terrain height (the overview's mountains are
	// invisible at true scale).
	Relief float64 `json:"relief"`
	Intro  Text    `json:"intro"`
	// Ambient is an optional recorded soundscape and its attribution.
	Ambient       string `json:"ambient,omitempty"`
	AmbientCredit Text   `json:"ambient_credit"`
}

// Mountain shapes the procedural terrain.
type Mountain struct {
	Name   string  `json:"name,omitempty"`
	Lat    float64 `json:"lat"`
	Lon    float64 `json:"lon"`
	Height float64 `json:"height"` // metres above the valley floor
	Radius float64 `json:"radius"` // metres
}

// Road is drawn on the terrain: a ring around a centre or a polyline.
type Road struct {
	Kind   string       `json:"kind"` // ring | line | rail
	Name   string       `json:"name,omitempty"`
	Radius float64      `json:"radius,omitempty"` // ring
	Points [][2]float64 `json:"points,omitempty"` // line: [lat, lon]
}

// Place is a real landmark. Approx marks coordinates known only roughly.
type Place struct {
	ID      string   `json:"id"`
	City    string   `json:"city"`
	Kind    string   `json:"kind"`  // mosque | gate | site | mountain | cemetery | station | airport | miqat | city
	Model   string   `json:"model"` // procedural 3D model key on the client
	Name    Text     `json:"name"`
	Arabic  string   `json:"arabic,omitempty"`
	Lat     float64  `json:"lat"`
	Lon     float64  `json:"lon"`
	Approx  bool     `json:"approx,omitempty"`
	Summary Text     `json:"summary"`
	Story   Text     `json:"story"`
	Tip     Text     `json:"tip"`
	Facts   []Text   `json:"facts,omitempty"`
	Height  float64  `json:"height,omitempty"` // metres, for towers and minarets
	Link    string   `json:"link,omitempty"`   // official external page
	Walk    string   `json:"walk,omitempty"`   // walkable 3D zone ID
	Goto    string   `json:"goto,omitempty"`   // city ID this place opens (overview)
	Aliases []string `json:"-"`
}

// Area is a hotel district around the main mosque.
type Area struct {
	ID      string  `json:"id"`
	City    string  `json:"city"`
	Name    string  `json:"name"`
	Bearing float64 `json:"bearing"` // degrees from north, from the mosque
	Note    Text    `json:"note"`
}

// Hotel is a stay the explorer can place on the map. Positions are derived
// from the area and the walking distance (the sandbox hotels are invented).
type Hotel struct {
	ID     string  `json:"id"`
	City   string  `json:"city"`
	Name   string  `json:"name"`
	NameAR string  `json:"name_ar,omitempty"`
	Area   string  `json:"area"`
	Stars  float64 `json:"stars"` // 0 = unknown
	Rating float64 `json:"rating,omitempty"`
	WalkM  int     `json:"walk_m"`
	// Estimated marks a walk computed from the map, not listed by a supplier.
	Estimated bool    `json:"estimated,omitempty"`
	Note      string  `json:"note,omitempty"`
	Lat       float64 `json:"lat"`
	Lon       float64 `json:"lon"`
	Rooms     int     `json:"rooms,omitempty"`
	Levels    float64 `json:"levels,omitempty"`
	Website   string  `json:"website,omitempty"`
	Brand     string  `json:"brand,omitempty"`
	Source    string  `json:"source,omitempty"` // osm | sandbox
	// Supplier is the bookable listing mapped onto this hotel, if any.
	Supplier *SupplierHotel `json:"supplier,omitempty"`
}

// DirectoryHotel is a hotel as a supplier lists it (no coordinates).
type DirectoryHotel struct {
	City, Name, Area string
	Stars            int
	Rating           float64
	WalkM            int
	Note             string
}

// Path is a curated route between two places.
type Path struct {
	ID     string       `json:"id"`
	City   string       `json:"city"`
	From   string       `json:"from"`
	To     string       `json:"to"`
	Mode   string       `json:"mode"` // walk | car | train
	Name   Text         `json:"name"`
	Points [][2]float64 `json:"points"`
	// DistanceM and Minutes override the computed values (rail timetables).
	DistanceM int  `json:"distance_m,omitempty"`
	Minutes   int  `json:"minutes,omitempty"`
	Note      Text `json:"note"`
}

// TourStep is one beat of a guided tour.
type TourStep struct {
	Target    string   `json:"target"`
	Zoom      string   `json:"zoom"` // wide | close | street
	Time      string   `json:"time,omitempty"`
	Say       Text     `json:"say"`
	Highlight []string `json:"highlight,omitempty"`
	Path      string   `json:"path,omitempty"` // draw a curated path
	Hold      float64  `json:"hold"`           // seconds on this beat
}

// Tour is a cinematic, scripted introduction to a city.
type Tour struct {
	ID      string     `json:"id"`
	City    string     `json:"city"`
	Title   Text       `json:"title"`
	Kicker  Text       `json:"kicker"`
	Steps   []TourStep `json:"steps"`
	Handoff Text       `json:"handoff"` // planner prompt offered at the end
}

// HotspotKey places a hotspot in the recorded frame (0..1 from the top
// left) at second T of the walk.
type HotspotKey struct {
	T float64 `json:"t"`
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// Hotspot is a labelled place along the walk. Reviewed is false until
// someone knowledgeable has checked the text; the client marks it "draft".
type Hotspot struct {
	ID       string       `json:"id"`
	Title    Text         `json:"title"`
	Text     Text         `json:"text"`
	Keys     []HotspotKey `json:"keys"`
	Reviewed bool         `json:"reviewed"`
}

// Walk is a walkable 3D reconstruction (Gaussian splat) of a real place.
type Walk struct {
	ID       string    `json:"id"`
	Place    string    `json:"place"`
	Title    Text      `json:"title"`
	Subtitle Text      `json:"subtitle"`
	Splat    string    `json:"splat"` // lod-meta.json, relative to the web origin
	Path     string    `json:"path"`  // camera path
	Audio    string    `json:"audio"`
	SH       int       `json:"sh"`
	Hotspots []Hotspot `json:"hotspots"`
	Honesty  Text      `json:"honesty"`
	Credits  Text      `json:"credits"`
	Source   string    `json:"source"`
}

// Profile is everything the client needs to draw the explorer.
type Profile struct {
	Cities []City  `json:"cities"`
	Places []Place `json:"places"`
	Areas  []Area  `json:"areas"`
	Hotels []Hotel `json:"hotels"`
	Paths  []Path  `json:"paths"`
	Tours  []Tour  `json:"tours"`
	Walks  []Walk  `json:"walks"`
	// Pois are real restaurants, cafés, parks, mosques and attractions.
	Pois []Poi `json:"pois"`

	poiIndex map[string]int
}

// Build assembles the Saudi profile. A city with mapped places (osm) shows
// its real hotels and places; otherwise the supplier's directory hotels are
// placed by area and walking distance. Unknown cities or areas are skipped.
func Build(dir []DirectoryHotel, osm map[string][]Poi) *Profile {
	p := &Profile{
		Cities: saudiCities, Places: saudiPlaces, Areas: saudiAreas,
		Paths: saudiPaths, Tours: saudiTours, Walks: saudiWalks,
	}
	for city, ps := range osm {
		c, ok := p.City(city)
		if !ok || c.Mosque == "" {
			continue
		}
		m, _ := p.Place(c.Mosque)
		for _, x := range ps {
			if x.Kind == "hotel" {
				p.Hotels = append(p.Hotels, hotelFromPoi(x, c, m))
			} else {
				p.Pois = append(p.Pois, x)
			}
		}
	}
	seen := map[string]int{}
	for _, h := range dir {
		c, ok := p.City(h.City)
		if !ok || c.Mosque == "" || len(osm[h.City]) > 0 {
			continue
		}
		a, ok := p.area(h.City, h.Area)
		if !ok {
			continue
		}
		m, _ := p.Place(c.Mosque)
		id := "h-" + strings.ToLower(h.City) + "-" + slug(h.Name)
		if seen[id]++; seen[id] > 1 {
			id = fmt.Sprintf("%s-%d", id, seen[id])
		}
		// Spread hotels of one area over its sector, deterministically.
		f := fnv.New32a()
		_, _ = f.Write([]byte(h.Name))
		u := float64(f.Sum32()%1000)/1000 - 0.5
		spread := 50.0
		if h.WalkM > 2000 {
			spread = 24
		}
		dist := c.MosqueRadius + float64(h.WalkM)/walkDetour
		lat, lon := Destination(m.Lat, m.Lon, a.Bearing+u*spread, dist)
		p.Hotels = append(p.Hotels, Hotel{
			ID: id, City: h.City, Name: h.Name, Area: h.Area, Stars: float64(h.Stars), Rating: h.Rating,
			WalkM: h.WalkM, Note: h.Note, Lat: round6(lat), Lon: round6(lon), Source: "sandbox",
		})
	}
	sort.SliceStable(p.Hotels, func(i, j int) bool {
		if p.Hotels[i].City != p.Hotels[j].City {
			return p.Hotels[i].City < p.Hotels[j].City
		}
		return p.Hotels[i].WalkM < p.Hotels[j].WalkM
	})
	return p
}

// City finds a scene by ID.
func (p *Profile) City(id string) (City, bool) {
	for _, c := range p.Cities {
		if c.ID == id {
			return c, true
		}
	}
	return City{}, false
}

// Place finds a landmark by ID.
func (p *Profile) Place(id string) (Place, bool) {
	for _, x := range p.Places {
		if x.ID == id {
			return x, true
		}
	}
	return Place{}, false
}

// Hotel finds a hotel by ID.
func (p *Profile) Hotel(id string) (Hotel, bool) {
	for _, h := range p.Hotels {
		if h.ID == id {
			return h, true
		}
	}
	return Hotel{}, false
}

// HotelByName finds a hotel by its exact (case-insensitive) name, so the
// planner's stay cards can open the explorer on the same hotel.
func (p *Profile) HotelByName(name string) (Hotel, bool) {
	for _, h := range p.Hotels {
		if strings.EqualFold(h.Name, strings.TrimSpace(name)) {
			return h, true
		}
	}
	return Hotel{}, false
}

// Tour finds a tour by ID.
func (p *Profile) Tour(id string) (Tour, bool) {
	for _, t := range p.Tours {
		if t.ID == id {
			return t, true
		}
	}
	return Tour{}, false
}

// Walk finds a walkable zone by ID.
func (p *Profile) Walk(id string) (Walk, bool) {
	for _, w := range p.Walks {
		if w.ID == id {
			return w, true
		}
	}
	return Walk{}, false
}

func (p *Profile) area(city, name string) (Area, bool) {
	for _, a := range p.Areas {
		if a.City == city && strings.EqualFold(a.Name, name) {
			return a, true
		}
	}
	return Area{}, false
}

// Point is anything on the map an action can refer to.
type Point struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	Kind  string  `json:"kind"`
	City  string  `json:"city"`
	Lat   float64 `json:"lat"`
	Lon   float64 `json:"lon"`
	WalkM int     `json:"walk_m,omitempty"` // hotels only
}

// Point resolves a place or hotel ID.
func (p *Profile) Point(id, locale string) (Point, bool) {
	if x, ok := p.Place(id); ok {
		return Point{ID: x.ID, Name: x.Name.In(locale), Kind: x.Kind, City: x.City, Lat: x.Lat, Lon: x.Lon}, true
	}
	if h, ok := p.Hotel(id); ok {
		return Point{ID: h.ID, Name: h.Name, Kind: "hotel", City: h.City, Lat: h.Lat, Lon: h.Lon, WalkM: h.WalkM}, true
	}
	if x, ok := p.Poi(id); ok {
		return Point{ID: x.ID, Name: x.DisplayName(), Kind: x.Kind, City: x.City, Lat: x.Lat, Lon: x.Lon}, true
	}
	return Point{}, false
}

func slug(s string) string {
	var b strings.Builder
	dash := false
	for _, r := range strings.ToLower(s) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
			dash = false
		case !dash && b.Len() > 0:
			b.WriteByte('-')
			dash = true
		}
	}
	return strings.TrimSuffix(b.String(), "-")
}

func round6(f float64) float64 { return math.Round(f*1e6) / 1e6 }
