package explore

import (
	"context"
	"encoding/json"
	"math"
	"strings"
	"testing"

	"github.com/koraai/koraai/internal/ports"
)

func testProfile() *Profile {
	return Build([]DirectoryHotel{
		{City: "MAK", Name: "Bab Al-Saa Royal Tower", Area: "Clock Tower", Stars: 5, Rating: 9.3, WalkM: 60},
		{City: "MAK", Name: "Aziziyah Tower Hotel", Area: "Aziziyah", Stars: 4, Rating: 8.4, WalkM: 4200},
		{City: "MED", Name: "Nabawi Light Hotel", Area: "Markaziyah North", Stars: 5, Rating: 9.1, WalkM: 80},
		{City: "MED", Name: "Sultana Inn", Area: "Sultana", Stars: 3, Rating: 7.9, WalkM: 900},
		{City: "MED", Name: "Nowhere Inn", Area: "Unknown Area", Stars: 3, WalkM: 900},
		{City: "JED", Name: "Corniche Pearl Resort", Area: "Corniche", Stars: 5},
	}, nil)
}

func TestGeo(t *testing.T) {
	// Masjid an-Nabawi → Masjid Quba is a little over 3 km.
	d := Distance(24.4672, 39.6112, 24.4393, 39.6173)
	if d < 3000 || d > 3300 {
		t.Fatalf("nabawi→quba = %.0f m", d)
	}
	lat, lon := Destination(24.4672, 39.6112, 90, 1000)
	if back := Distance(24.4672, 39.6112, lat, lon); math.Abs(back-1000) > 1 {
		t.Fatalf("destination round trip = %.1f m", back)
	}
	if b := Bearing(24.4672, 39.6112, 24.4393, 39.6173); b < 160 || b > 200 {
		t.Fatalf("quba bearing = %.0f", b)
	}
	if roundM(1234) != 1250 || roundM(644) != 640 || roundM(12340) != 12300 {
		t.Fatal("roundM")
	}
}

func TestBuildPlacesHotels(t *testing.T) {
	p := testProfile()
	if len(p.Hotels) != 4 {
		t.Fatalf("hotels = %d, want 4 (unknown area and Jeddah skipped)", len(p.Hotels))
	}
	h, ok := p.HotelByName("nabawi light hotel")
	if !ok || h.ID != "h-med-nabawi-light-hotel" {
		t.Fatalf("hotel by name: %+v", h)
	}
	// A hotel listed 80 m from the mosque sits just outside its plazas.
	m, _ := p.Place("nabawi")
	if d := Distance(m.Lat, m.Lon, h.Lat, h.Lon); d < 190 || d > 300 {
		t.Fatalf("hotel to mosque centre = %.0f m", d)
	}
	for _, pl := range p.Places {
		if _, ok := p.City(pl.City); !ok {
			t.Fatalf("place %s in unknown city %s", pl.ID, pl.City)
		}
	}
	for _, tr := range p.Tours {
		for _, st := range tr.Steps {
			if _, ok := p.Point(st.Target, "en"); !ok {
				t.Fatalf("tour %s targets unknown %s", tr.ID, st.Target)
			}
			if st.Path != "" {
				found := false
				for _, x := range p.Paths {
					found = found || x.ID == st.Path
				}
				if !found {
					t.Fatalf("tour %s uses unknown path %s", tr.ID, st.Path)
				}
			}
		}
	}
	for _, x := range p.Paths {
		if _, ok := p.Point(x.From, "en"); !ok {
			t.Fatalf("path %s from unknown %s", x.ID, x.From)
		}
		if _, ok := p.Point(x.To, "en"); !ok {
			t.Fatalf("path %s to unknown %s", x.ID, x.To)
		}
	}
}

func TestRouteHotelUsesListedWalk(t *testing.T) {
	p := testProfile()
	a, d, say, err := p.Exec(Command{Op: "route", From: "h-mak-bab-al-saa-royal-tower", To: "haram", Mode: "walk"}, "en")
	if err != nil {
		t.Fatal(err)
	}
	if a.DistanceM != 60 || a.Minutes != 1 || d["distance_m"] != 60 {
		t.Fatalf("route = %+v", a)
	}
	if a.To.Kind != "gate" {
		t.Fatalf("route should end at a gate, got %s", a.To.ID)
	}
	if !strings.Contains(say, "60 m") {
		t.Fatalf("say = %q", say)
	}
}

func TestRouteCuratedAndAdvice(t *testing.T) {
	p := testProfile()
	a, _, _, err := p.Exec(Command{Op: "route", From: "quba", To: "nabawi", Mode: "walk"}, "id")
	if err != nil {
		t.Fatal(err)
	}
	if a.Curated != "quba-walk" || a.Points[0][0] > a.Points[len(a.Points)-1][0] {
		t.Fatalf("curated reversed path expected: %+v", a.Points)
	}
	if a.DistanceM < 2800 || a.DistanceM > 3400 || a.SlowMinutes <= a.Minutes {
		t.Fatalf("quba walk = %d m, %d/%d min", a.DistanceM, a.Minutes, a.SlowMinutes)
	}
	far, _, say, err := p.Exec(Command{Op: "route", From: "haram", To: "arafat", Mode: "walk"}, "en")
	if err != nil {
		t.Fatal(err)
	}
	if far.Advice != "taxi" || !strings.Contains(say, "taxi") {
		t.Fatalf("long walk should advise a taxi: %+v %q", far, say)
	}
	if _, _, _, err := p.Exec(Command{Op: "route", From: "haram", To: "quba"}, "en"); err == nil {
		t.Fatal("cross-city route must fail")
	}
	tr, _, _, err := p.Exec(Command{Op: "route", From: "hjz-madinah", To: "hjz-makkah", Mode: "train"}, "en")
	if err != nil || tr.Minutes != 135 || tr.DistanceM != 453000 {
		t.Fatalf("haramain = %+v %v", tr, err)
	}
}

func TestRadius(t *testing.T) {
	p := testProfile()
	a, d, _, err := p.Exec(Command{Op: "radius", Target: "h-med-nabawi-light-hotel", RadiusM: 1000}, "en")
	if err != nil {
		t.Fatal(err)
	}
	if !a.MosqueInside || d["main_mosque_inside"] != true {
		t.Fatal("the mosque must be inside 1 km of a hotel 80 m away")
	}
	ids := map[string]bool{}
	for _, n := range a.Inside {
		ids[n.ID] = true
	}
	if !ids["baqi"] || !ids["green-dome"] || ids["quba"] {
		t.Fatalf("inside = %+v", a.Inside)
	}
	if _, _, _, err := p.Exec(Command{Op: "radius", Target: "nabawi", RadiusM: 20000}, "en"); err == nil {
		t.Fatal("radius above 5 km must fail")
	}
}

func TestHotelsFilter(t *testing.T) {
	p := testProfile()
	a, _, _, _ := p.Exec(Command{Op: "hotels", City: "MED", MaxWalkM: 300}, "en")
	if len(a.IDs) != 1 || a.IDs[0] != "h-med-nabawi-light-hotel" {
		t.Fatalf("hotels = %v", a.IDs)
	}
}

func TestGrounding(t *testing.T) {
	allowed := numbersIn(`{"distance_m":1250,"minutes":17}`)
	cases := map[string]bool{
		"It's about 1,250 m.":              true,
		"Roughly 1.3 km, 17 minutes.":      true,
		"Sekitar 1,25 km.":                 true,
		"About 18 minutes on foot.":        true, // within 10%
		"Walk seven circuits, 7 times.":    true,
		"It's 4 km away.":                  false,
		"Rooms cost about 900 SAR.":        false,
		"Ten minarets, fourteen centuries": true,
	}
	for s, want := range cases {
		if got := grounded(s, allowed); got != want {
			t.Errorf("grounded(%q) = %v, want %v", s, got, want)
		}
	}
	var out []string
	g := newGrounder(allowed, nil, func(s string) { out = append(out, s) })
	g.write("It is 1.2")
	g.write("5 km away. It costs 900 riyals. Enjoy")
	g.write(" the walk!")
	g.flush()
	if len(out) != 2 || g.dropped != 1 || !strings.Contains(out[0], "1.25 km") {
		t.Fatalf("grounder out = %q dropped = %d", out, g.dropped)
	}
}

func TestIntent(t *testing.T) {
	p := testProfile()
	cases := []struct {
		msg, city, focus string
		want             string
	}{
		{"Show me 1 km around Nabawi Light Hotel", "MED", "", "radius:h-med-nabawi-light-hotel:1000"},
		{"berapa jauh dari Masjid Nabawi ke Quba?", "MED", "", "route:nabawi:quba:walk"},
		{"rute jalan ke masjid", "MED", "h-med-sultana-inn", "route:h-med-sultana-inn:nabawi:walk"},
		{"where is the cave of hira", "MED", "", "city:MAK|fly:jabal-nour"},
		{"I want to walk at Uhud in 3D", "MED", "", "walk:uhud"},
		{"hotel dekat masjid bintang 5", "MAK", "", "hotels:MAK:300:5"},
		{"show me around", "MAK", "", "tour:makkah"},
		{"berapa harga paket umrah 9 malam?", "MAK", "", "handoff"},
		{"berapa lama naik kereta dari Madinah ke Makkah?", "HJZ", "", "route:hjz-madinah:hjz-makkah:train"},
		{"Saya menginap di Sultana Inn, seberapa jauh jalan kaki ke Masjid Nabawi? tunjukkan juga area 1,5 km", "MED", "", "route:h-med-sultana-inn:nabawi:walk|radius:h-med-sultana-inn:1500"},
		{"seberapa jauh jalan kaki ke Masjid Nabawi? tunjukkan juga area 1 km", "MED", "h-med-sultana-inn", "route:h-med-sultana-inn:nabawi:walk|radius:h-med-sultana-inn:1000"},
	}
	for _, c := range cases {
		var got []string
		for _, cmd := range p.Intent(c.msg, c.city, c.focus, "en") {
			switch cmd.Op {
			case "radius":
				got = append(got, "radius:"+cmd.Target+":"+itoa(cmd.RadiusM))
			case "route":
				got = append(got, "route:"+cmd.From+":"+cmd.To+":"+cmd.Mode)
			case "city":
				got = append(got, "city:"+cmd.City)
			case "fly":
				got = append(got, "fly:"+cmd.Target)
			case "walk":
				got = append(got, "walk:"+cmd.Zone)
			case "hotels":
				got = append(got, "hotels:"+cmd.City+":"+itoa(cmd.MaxWalkM)+":"+itoa(cmd.MinStars))
			case "tour":
				got = append(got, "tour:"+cmd.Tour)
			default:
				got = append(got, cmd.Op)
			}
		}
		if g := strings.Join(got, "|"); g != c.want {
			t.Errorf("Intent(%q) = %s, want %s", c.msg, g, c.want)
		}
	}
}

func itoa(n int) string { b, _ := json.Marshal(n); return string(b) }

// fakeModel answers the first call with tool calls and the second with text.
type fakeModel struct {
	calls []ports.ToolCall
	text  string
	n     int
}

func (f *fakeModel) Generate(_ context.Context, _ ports.GenerateRequest) (ports.GenerateResult, error) {
	f.n++
	return ports.GenerateResult{ToolCalls: f.calls}, nil
}

func (f *fakeModel) Stream(_ context.Context, _ ports.GenerateRequest, on func(string)) (ports.GenerateResult, error) {
	f.n++
	for _, w := range strings.SplitAfter(f.text, " ") {
		on(w)
	}
	return ports.GenerateResult{Text: f.text}, nil
}

func TestTurnStreamsActionsThenGroundedSpeech(t *testing.T) {
	m := &fakeModel{
		calls: []ports.ToolCall{{CallID: "1", Name: "show_route", Arguments: json.RawMessage(`{"from":"nabawi","to":"quba","mode":"walk"}`)}},
		text:  "The Quba Walk takes you there in about 40 minutes. Rooms nearby cost 300 riyals. Enjoy it after Asr.",
	}
	s := &Service{Profile: testProfile(), Model: m}
	var types []string
	var said string
	err := s.Turn(context.Background(), TurnInput{City: "MED", Message: "How do I walk to Quba?", Locale: "en"}, func(e Event) {
		types = append(types, e.Type)
		if e.Type == "say" {
			said = e.Data.(map[string]string)["text"]
		}
	})
	if err != nil {
		t.Fatal(err)
	}
	if types[0] != "thinking" || types[1] != "action" || types[len(types)-1] != "done" {
		t.Fatalf("event order = %v", types)
	}
	if strings.Contains(said, "300") || !strings.Contains(said, "Asr") {
		t.Fatalf("ungrounded sentence must be dropped: %q", said)
	}
}

func TestTurnWithoutModelUsesRules(t *testing.T) {
	s := &Service{Profile: testProfile()}
	var acts int
	err := s.Turn(context.Background(), TurnInput{City: "MED", Message: "seberapa jauh ke Quba", Locale: "id"}, func(e Event) {
		if e.Type == "action" {
			acts++
		}
	})
	if err != nil || acts != 1 {
		t.Fatalf("rule turn: err=%v actions=%d", err, acts)
	}
	if err := s.Turn(context.Background(), TurnInput{City: "XXX", Message: "hi"}, func(Event) {}); err != ErrUnknownCity {
		t.Fatalf("unknown city err = %v", err)
	}
}

func TestSafetyNetAddsForgottenAction(t *testing.T) {
	m := &fakeModel{
		calls: []ports.ToolCall{{CallID: "1", Name: "show_route", Arguments: json.RawMessage(`{"from":"h-med-sultana-inn","to":"nabawi","mode":"walk"}`)}},
		text:  "Here is the walk (show_route) and the area around your hotel (h-med-sultana-inn).",
	}
	s := &Service{Profile: testProfile(), Model: m}
	var kinds []string
	var said string
	err := s.Turn(context.Background(), TurnInput{City: "MED", Locale: "en", Focus: "h-med-sultana-inn",
		Message: "how far is the walk to the mosque? also show me 1 km around it"}, func(e Event) {
		if e.Type == "action" {
			kinds = append(kinds, e.Data.(Action).Type)
		}
		if e.Type == "say" {
			said = e.Data.(map[string]string)["text"]
		}
	})
	if err != nil || strings.Join(kinds, ",") != "route,radius" {
		t.Fatalf("actions = %v err = %v", kinds, err)
	}
	if strings.Contains(said, "show_route") || strings.Contains(said, "h-med-") || strings.Contains(said, "()") {
		t.Fatalf("ids and tool names must be cleaned: %q", said)
	}
}

func TestGrounderKeepsSplitRunes(t *testing.T) {
	var out []string
	g := newGrounder(map[float64]bool{}, nil, func(s string) { out = append(out, s) })
	q := "Say “Labbayk” softly. Then walk on."
	b := []byte(q)
	for i := 0; i < len(b); i += 3 { // deltas that cut multi-byte characters
		j := i + 3
		if j > len(b) {
			j = len(b)
		}
		g.write(string(b[i:j]))
	}
	g.flush()
	if got := strings.TrimSpace(strings.Join(out, "")); got != q {
		t.Fatalf("got %q", got)
	}
}

func TestRealPlaces(t *testing.T) {
	p := Build(nil, LoadOSM())
	mak := 0
	for _, h := range p.Hotels {
		if h.City == "MAK" {
			mak++
			if h.Source != "osm" || !h.Estimated || h.WalkM <= 0 {
				t.Fatalf("osm hotel %+v", h)
			}
		}
	}
	if mak < 300 || len(p.Pois) < 200 {
		t.Fatalf("hotels MAK = %d, pois = %d", mak, len(p.Pois))
	}
	// Places to eat near the Haram carry what they sell and an estimated band.
	a, d, _, err := p.Exec(Command{Op: "food", City: "MAK", RadiusM: 1500}, "en")
	if err != nil || a.Type != "pois" || len(a.IDs) == 0 {
		t.Fatalf("food: %+v %v", a, err)
	}
	first := d["places"].([]map[string]any)[0]
	if first["sells"] == nil || first["price_sar_per_person_estimate"] == nil {
		t.Fatalf("food digest %+v", first)
	}
	// Search by a real hotel name flies there.
	s, _, _, err := p.Exec(Command{Op: "search", City: "MAK", Query: "Raffles"}, "en")
	if err != nil || s.Type != "fly" || !strings.HasPrefix(s.Target, "osm-") {
		t.Fatalf("search: %+v %v", s, err)
	}
	// A ring around the closest hotel counts real hotels and places to eat.
	h, _, _, _ := p.Exec(Command{Op: "hotels", City: "MAK", Limit: 1}, "en")
	r, rd, _, _ := p.Exec(Command{Op: "radius", Target: h.IDs[0], RadiusM: 800}, "en")
	if !r.MosqueInside || rd["hotels_inside"].(int) == 0 {
		t.Fatalf("radius digest %+v", rd)
	}
	// Names match without punctuation or the word "hotel", and a hotel
	// literally called "hotel" never hijacks a message.
	if hits := p.search("dar al taqwa", "MED", "en"); len(hits) == 0 || hits[0].Name != "Dar Al-Taqwa Hotel" {
		t.Fatalf("search dar al taqwa: %+v", hits)
	}
	if c := p.Intent("Tunjukkan hotel Dar Al-Taqwa dan apa saja dalam 500 m", "MED", "", "id"); len(c) == 0 || c[0].Op != "radius" || c[0].Target != "osm-w629631732" {
		t.Fatalf("intent hotel: %+v", c)
	}
	// Rules understand a food request.
	cmds := p.Intent("restoran murah dekat masjid nabawi", "MED", "", "id")
	if len(cmds) == 0 || cmds[len(cmds)-1].Op != "food" || cmds[len(cmds)-1].Band != "budget" {
		t.Fatalf("intent %+v", cmds)
	}
}
