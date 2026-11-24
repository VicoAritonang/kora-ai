package reference

import "testing"

func TestSaudiMarket(t *testing.T) {
	if err := Use(MarketSaudi); err != nil {
		t.Fatal(err)
	}
	defer Use(MarketJapan)

	for in, want := range map[string]string{"London": "LHR", "gatwick": "LGW", "Jakarta (CGK)": "CGK", "Karachi, Pakistan": "KHI", "jfk": "JFK", "Kuala Lumpur": "KUL"} {
		if p, ok := Origin(in); !ok || p.Code != want {
			t.Errorf("Origin(%q) = %v %v, want %s", in, p, ok, want)
		}
	}
	for in, want := range map[string]string{"Umrah": UmrahCode, "umroh": UmrahCode, "Mecca": "MAK", "Medina": "MED", "Jeddah": "JED"} {
		if p, ok := Destination(in); !ok || p.Code != want {
			t.Errorf("Destination(%q) = %v %v, want %s", in, p, ok, want)
		}
	}
	if p, ok := Destination("Saudi Arabia"); !ok || p.Level != "country" {
		t.Errorf("country: %v %v", p, ok)
	}
	if name, ok := FindDestination("We want to visit Makkah and Madinah in March"); !ok || name != "Makkah & Madinah (Umrah)" {
		t.Errorf("FindDestination both cities = %q %v", name, ok)
	}
	if !IsUnsupported("Riyadh") || IsUnsupported("Dubai") {
		t.Error("Riyadh is out of scope; Dubai is an origin, not out of scope")
	}
	if mk, md := UmrahSplit(9); mk != 5 || md != 4 {
		t.Errorf("UmrahSplit(9) = %d, %d", mk, md)
	}
}

func TestArrivesNextDay(t *testing.T) {
	if err := Use(MarketSaudi); err != nil {
		t.Fatal(err)
	}
	defer Use(MarketJapan)
	for origin, want := range map[string]bool{"KHI": false, "CAI": false, "IST": false, "CGK": true, "JFK": true, "KUL": true} {
		if got := ArrivesNextDay(origin, UmrahCode); got != want {
			t.Errorf("ArrivesNextDay(%s) = %v, want %v", origin, got, want)
		}
	}
}
