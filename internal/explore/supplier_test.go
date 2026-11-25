package explore

import (
	"bufio"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/koraai/koraai/internal/ports"
)

func mapProfile(t *testing.T) *Profile {
	t.Helper()
	osm := LoadOSM()
	if len(osm["MAK"]) == 0 || len(osm["MED"]) == 0 {
		t.Fatal("embedded OSM data missing")
	}
	return Build(nil, osm)
}

func hotelNamed(t *testing.T, p *Profile, name string) Hotel {
	t.Helper()
	for _, h := range p.Hotels {
		if h.Name == name {
			return h
		}
	}
	t.Fatalf("no map hotel %q", name)
	return Hotel{}
}

// near is a supplier record for a map hotel, m metres off to the north-east.
func near(p *Profile, t *testing.T, city, supplierName, mapName string, m float64, hid int64) ports.HotelStatic {
	h := hotelNamed(t, p, mapName)
	lat, lon := Destination(h.Lat, h.Lon, 45, m)
	return ports.HotelStatic{ID: "etg-" + supplierName, HID: hid, Area: city, Name: supplierName, Lat: lat, Lon: lon, Stars: 5}
}

func TestNameSimilarity(t *testing.T) {
	m := newNameMatcher([]string{
		"Taiba Rose Hotel", "Taiba Madinah Hotel", "Taiba Hotel 4", "Rua Taibah Hotel", "Jawar Taibah Hotel", "Safa Taiba Hotel",
		"Kudi Tower Hotel 1", "Kudi Tower Hotel 2", "Hotel Pullmann ZamZam Makkah", "Swissôtel Makkah", "Swissôtel Al Maqam Makkah",
		"Sheraton Taiba Hotel - Tower 1", "Dar Al-Eiman InterContinental Hotel", "Mövenpick Hotel & Residence Hajar Tower Makkah",
	})
	same := [][2]string{
		{"Pullman ZamZam Makkah", "Hotel Pullmann ZamZam Makkah"},
		{"Swissotel Al Maqam Makkah", "Swissôtel Al Maqam Makkah"},
		{"Dar Al Iman InterContinental Madinah", "Dar Al-Eiman InterContinental Hotel"},
		{"Movenpick Hotel and Residences Hajar Tower Makkah", "Mövenpick Hotel & Residence Hajar Tower Makkah"},
		{"Rua Taiba", "Rua Taibah Hotel"},
		{"Almarwa Rayhaan", "Al Marwa Rayhaan"},
	}
	for _, c := range same {
		if s := m.similarity(c[0], c[1]); s < 0.75 {
			t.Errorf("%q ~ %q = %.2f, want a match", c[0], c[1], s)
		}
	}
	// A distinctive brand inside a longer name: a match only up close.
	if s := m.similarity("Sheraton Madinah Hotel", "Sheraton Taiba Hotel - Tower 1"); !accept(s, 30) || accept(s, 250) {
		t.Errorf("sheraton containment = %.2f", s)
	}
	different := [][2]string{
		{"Kudi Tower Hotel 2", "Kudi Tower Hotel 1"},
		{"Taiba Hotel", "Taiba Rose Hotel"},
		{"Safa Taiba Hotel", "Rua Taibah Hotel"},
		{"Swissotel Makkah", "Swissôtel Al Maqam Makkah"},
	}
	for _, c := range different {
		if s := m.similarity(c[0], c[1]); accept(s, 30) && c[0] != "Swissotel Makkah" {
			t.Errorf("%q ~ %q = %.2f, want no match", c[0], c[1], s)
		}
	}
	// Two Swissôtels 250 m apart: the brand alone must not cross the street.
	if s := m.similarity("Swissotel Makkah", "Swissôtel Al Maqam Makkah"); accept(s, 250) {
		t.Errorf("swissotel across the street accepted (%.2f)", s)
	}
}

func TestWithSupplierMapsOntoTheWorld(t *testing.T) {
	p := mapProfile(t)
	list := []ports.HotelStatic{
		near(p, t, "MAK", "Pullman ZamZam Makkah", "Hotel Pullmann ZamZam Makkah", 30, 1),
		near(p, t, "MAK", "Swissotel Makkah", "Swissôtel Makkah", 35, 2),
		near(p, t, "MAK", "Kudi Tower Hotel 2", "Kudi Tower Hotel 2", 20, 3),
		near(p, t, "MED", "Sheraton Madinah Hotel", "Sheraton Taiba Hotel - Tower 1", 20, 4),
		near(p, t, "MED", "Anwar Al Madinah Movenpick", "Anwar Al-Madinah Mövenpick Hotel", 45, 5),
		// Not on our map: stays off the world.
		{ID: "off", HID: 6, Area: "MAK", Name: "Nawazil Al Aziziyah Hotel", Lat: 21.4035, Lon: 39.8742},
		// ETG's test hotel is outside every area: never mapped.
		{ID: "test_hotel_do_not_book", HID: 8473727, Name: "Test Hotel (Do Not Book)", Lat: 52.52, Lon: 13.4},
	}
	np, rep := p.WithSupplier("etg", "mock", list)
	if rep.Matched["MAK"] != 3 || rep.Matched["MED"] != 2 || len(rep.OffMap) != 1 || rep.OffMap[0] != "Nawazil Al Aziziyah Hotel" {
		t.Fatalf("report = %+v", rep)
	}
	want := map[string]string{
		"Hotel Pullmann ZamZam Makkah": "Pullman ZamZam Makkah", "Swissôtel Makkah": "Swissotel Makkah",
		"Kudi Tower Hotel 2": "Kudi Tower Hotel 2", "Sheraton Taiba Hotel - Tower 1": "Sheraton Madinah Hotel",
		"Anwar Al-Madinah Mövenpick Hotel": "Anwar Al Madinah Movenpick",
	}
	linked := 0
	for i, h := range np.Hotels {
		old := p.Hotels[i]
		if old.Supplier != nil {
			t.Fatal("the base profile was changed")
		}
		if h.Supplier == nil {
			if !strings.EqualFold(h.Name, old.Name) || h.Lat != old.Lat || h.WalkM != old.WalkM {
				t.Fatalf("unmatched hotel changed: %+v", h)
			}
			continue
		}
		linked++
		if want[h.Name] != h.Supplier.Name {
			t.Errorf("%q mapped to %q", h.Name, h.Supplier.Name)
		}
		// The map keeps its own position and walk; the supplier adds content.
		if h.Lat != old.Lat || h.WalkM != old.WalkM || h.Supplier.Mode != "mock" || h.Supplier.Match.DistanceM > 60 {
			t.Errorf("%q: %+v", h.Name, h.Supplier)
		}
	}
	if linked != 5 {
		t.Fatalf("linked %d map hotels", linked)
	}
	// Kudi Tower 1 is 50 m away with the same words but another number.
	if h := hotelNamed(t, np, "Kudi Tower Hotel 1"); h.Supplier != nil {
		t.Fatal("Kudi Tower Hotel 1 took Kudi Tower Hotel 2's listing")
	}
	// The supplier's spelling finds the hotel OSM misspells ("Pullmann").
	pull := hotelNamed(t, np, "Hotel Pullmann ZamZam Makkah")
	if hits := p.search("Pullman ZamZam", "MAK", "en"); len(hits) > 0 && hits[0].ID == pull.ID {
		t.Log("the base profile already finds it")
	}
	if hits := np.search("Pullman ZamZam", "MAK", "en"); len(hits) == 0 || hits[0].ID != pull.ID {
		t.Fatalf("search by the supplier name: %+v", hits)
	}
	// The JSON the web reads.
	b, _ := json.Marshal(hotelNamed(t, np, "Swissôtel Makkah"))
	if !strings.Contains(string(b), `"supplier":{"provider":"etg","mode":"mock"`) {
		t.Fatalf("json: %s", b)
	}
	b, _ = json.Marshal(hotelNamed(t, np, "Kudi Tower Hotel 1"))
	if strings.Contains(string(b), "supplier") {
		t.Fatalf("unmapped hotel json: %s", b)
	}
}

// TestMockDumpMappingQuality maps the whole mock dump (scripts/etg-mock-dump.mjs)
// and checks every link against the map hotel each record was made from.
func TestMockDumpMappingQuality(t *testing.T) {
	f, err := os.Open("../adapters/etg/mockdata/dump.jsonl")
	if err != nil {
		t.Skip("mock dump not found:", err)
	}
	defer f.Close()
	p := mapProfile(t)
	areas := p.SupplierAreas()
	truth := map[string][]string{} // supplier id → map hotel ids
	var list []ports.HotelStatic
	sc := bufio.NewScanner(f)
	sc.Buffer(nil, 4<<20)
	for sc.Scan() {
		var r struct {
			ID   string   `json:"id"`
			HID  int64    `json:"hid"`
			Name string   `json:"name"`
			Lat  float64  `json:"latitude"`
			Lon  float64  `json:"longitude"`
			OSM  []string `json:"mock_osm_ids"`
		}
		if json.Unmarshal(sc.Bytes(), &r) != nil {
			continue
		}
		area := ""
		for _, a := range areas {
			if Distance(a.Lat, a.Lon, r.Lat, r.Lon) <= a.RadiusM {
				area = a.Code
			}
		}
		list = append(list, ports.HotelStatic{ID: r.ID, HID: r.HID, Area: area, Name: r.Name, Lat: r.Lat, Lon: r.Lon})
		truth[r.ID] = r.OSM
	}
	np, rep := p.WithSupplier("etg", "mock", list)
	onMap, right, wrong := 0, 0, 0
	for _, ids := range truth {
		if len(ids) > 0 {
			onMap++
		}
	}
	for _, h := range np.Hotels {
		if h.Supplier == nil {
			continue
		}
		ok := false
		for _, id := range truth[h.Supplier.ID] {
			ok = ok || id == h.ID
		}
		if ok {
			right++
		} else {
			wrong++
			t.Logf("wrong: %q (supplier) → %q (map), score %.2f, %d m", h.Supplier.Name, h.Name, h.Supplier.Match.Score, h.Supplier.Match.DistanceM)
		}
	}
	precision := float64(right) / float64(right+wrong)
	recall := float64(right) / float64(onMap)
	t.Logf("%s; precision %.3f, recall %.3f (%d right, %d wrong, %d on the map)", rep, precision, recall, right, wrong, onMap)
	// Records with no map hotel (off the map) count as wrong when linked.
	if precision < 0.98 || recall < 0.9 {
		t.Fatalf("mapping quality too low: precision %.3f, recall %.3f", precision, recall)
	}
}
