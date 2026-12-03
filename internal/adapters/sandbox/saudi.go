package sandbox

// The Saudi market of the sandbox: round trips from any origin airport in
// reference.Origins to Jeddah and Madinah, and hotels in Makkah, Madinah and
// Jeddah. Prices follow distance, carrier type, the Islamic calendar
// (Ramadan, the Hajj pause) and school holidays. Most hotel names are
// invented; the Niyvaru partner hotels (partnerClass) are the real
// properties the web shows with photos and walking minutes
// (web/src/features/lite/pack/stays.ts, same names). Their prices here are
// simulated like every other sandbox price.

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/koraai/koraai/internal/domain"
	"github.com/koraai/koraai/internal/platform"
	"github.com/koraai/koraai/internal/ports"
	"github.com/koraai/koraai/internal/reference"
)

// saudiDest maps a destination code to its outbound and inbound airports.
// The Umrah trip flies into Jeddah (for Makkah) and home from Madinah.
var saudiDest = map[string][2]string{
	reference.UmrahCode: {"JED", "MED"},
	"MAK":               {"JED", "JED"},
	"MED":               {"MED", "MED"},
	"JED":               {"JED", "JED"},
}

// saudiCarrier is one airline of the model.
type saudiCarrier struct {
	code, name string
	// hub is where connections are made ("" = only direct flights).
	hub string
	// direct lists origin countries (or IATA codes) served non-stop.
	direct map[string]bool
	// connect lists origin countries routed through the hub; "*" = any.
	connect   map[string]bool
	perKmUSD  float64 // round-trip fare per great-circle km, economy
	fixedUSD  float64
	currency  string // quote currency
	checkedKg int
	zamzam    bool // 5 L Zamzam allowance on the way home
	depHours  []int
}

func set(xs ...string) map[string]bool {
	m := map[string]bool{}
	for _, x := range xs {
		m[x] = true
	}
	return m
}

var saudiCarriers = []saudiCarrier{
	{code: "SV", name: "Saudia", hub: "RUH",
		direct:  set("ID", "MY", "SG", "BN", "PK", "IN", "BD", "LK", "EG", "SD", "ET", "KE", "NG", "MA", "DZ", "TN", "TR", "AE", "QA", "BH", "KW", "OM", "JO", "IQ", "GB", "FR", "DE", "IT", "ES", "CH", "AT", "US", "CA", "UZ", "KZ", "AF", "PH"),
		connect: set("*"), perKmUSD: 0.105, fixedUSD: 140, currency: "SAR", checkedKg: 46, zamzam: true, depHours: []int{1, 9, 14, 23}},
	{code: "XY", name: "flynas", hub: "",
		direct:   set("EG", "TR", "PK", "IN", "BD", "AE", "QA", "KW", "BH", "OM", "JO", "IQ", "MA", "DZ", "TN", "SD", "ET", "KE", "UZ", "KZ", "TJ", "KG", "AZ", "ID", "MY", "GB", "AT", "IT", "FR"),
		perKmUSD: 0.068, fixedUSD: 70, currency: "SAR", checkedKg: 20, depHours: []int{3, 11, 19}},
	{code: "F3", name: "flyadeal", hub: "",
		direct:   set("EG", "TR", "PK", "AE", "QA", "KW", "BH", "JO", "SD", "IQ", "MA"),
		perKmUSD: 0.062, fixedUSD: 55, currency: "SAR", checkedKg: 0, depHours: []int{6, 16}},
	{code: "GA", name: "Garuda Indonesia", direct: set("ID"), perKmUSD: 0.1, fixedUSD: 120, currency: "IDR", checkedKg: 46, zamzam: true, depHours: []int{0, 13}},
	{code: "JT", name: "Lion Air", direct: set("ID"), perKmUSD: 0.071, fixedUSD: 80, currency: "IDR", checkedKg: 30, zamzam: true, depHours: []int{2, 20}},
	{code: "MH", name: "Malaysia Airlines", hub: "KUL", direct: set("MY"), connect: set("ID", "SG", "BN", "TH", "PH", "VN", "MM", "AU", "NZ", "CN", "HK", "KR", "JP"),
		perKmUSD: 0.095, fixedUSD: 110, currency: "MYR", checkedKg: 35, zamzam: true, depHours: []int{2, 15}},
	{code: "D7", name: "AirAsia X", direct: set("MY"), perKmUSD: 0.06, fixedUSD: 60, currency: "MYR", checkedKg: 0, depHours: []int{22}},
	{code: "PK", name: "Pakistan International", direct: set("PK"), perKmUSD: 0.082, fixedUSD: 70, currency: "USD", checkedKg: 40, zamzam: true, depHours: []int{4, 18}},
	{code: "6E", name: "IndiGo", direct: set("IN"), perKmUSD: 0.066, fixedUSD: 60, currency: "USD", checkedKg: 30, depHours: []int{5, 21}},
	{code: "BG", name: "Biman Bangladesh", direct: set("BD"), perKmUSD: 0.08, fixedUSD: 70, currency: "USD", checkedKg: 40, zamzam: true, depHours: []int{10}},
	{code: "MS", name: "EgyptAir", hub: "CAI", direct: set("EG"), connect: set("SD", "ET", "KE", "NG", "GH", "SN", "ML", "NE", "TD", "CM", "MA", "DZ", "TN", "LY", "GB", "FR", "DE", "IT", "ES", "GR", "US", "CA"),
		perKmUSD: 0.085, fixedUSD: 90, currency: "USD", checkedKg: 46, depHours: []int{8, 17}},
	{code: "TK", name: "Turkish Airlines", hub: "IST", direct: set("TR"), connect: set("*"), perKmUSD: 0.092, fixedUSD: 130, currency: "EUR", checkedKg: 30, depHours: []int{7, 12, 22}},
	{code: "EK", name: "Emirates", hub: "DXB", direct: set("AE"), connect: set("*"), perKmUSD: 0.1, fixedUSD: 150, currency: "USD", checkedKg: 30, depHours: []int{2, 9, 15, 21}},
	{code: "QR", name: "Qatar Airways", hub: "DOH", direct: set("QA"), connect: set("*"), perKmUSD: 0.098, fixedUSD: 145, currency: "USD", checkedKg: 30, depHours: []int{1, 8, 16, 20}},
	{code: "EY", name: "Etihad Airways", hub: "AUH", direct: set("AE"), connect: set("*"), perKmUSD: 0.094, fixedUSD: 135, currency: "USD", checkedKg: 30, depHours: []int{3, 14}},
	{code: "ET", name: "Ethiopian Airlines", hub: "ADD", direct: set("ET"), connect: set("KE", "TZ", "UG", "SO", "DJ", "NG", "GH", "SN", "ML", "NE", "TD", "CM", "ZA", "MU", "US", "CA", "BR"),
		perKmUSD: 0.08, fixedUSD: 95, currency: "USD", checkedKg: 46, depHours: []int{0, 10}},
	{code: "WY", name: "Oman Air", hub: "MCT", direct: set("OM"), connect: set("PK", "IN", "BD", "LK", "MY", "TH", "GB", "DE"), perKmUSD: 0.088, fixedUSD: 110, currency: "USD", checkedKg: 30, depHours: []int{4, 13}},
	{code: "HY", name: "Uzbekistan Airways", direct: set("UZ"), perKmUSD: 0.075, fixedUSD: 70, currency: "USD", checkedKg: 23, depHours: []int{6}},
	{code: "KC", name: "Air Astana", direct: set("KZ"), perKmUSD: 0.078, fixedUSD: 80, currency: "USD", checkedKg: 23, depHours: []int{7}},
	{code: "RJ", name: "Royal Jordanian", hub: "AMM", direct: set("JO"), connect: set("LB", "SY", "IQ", "GB", "DE", "FR", "US", "CA"), perKmUSD: 0.086, fixedUSD: 95, currency: "USD", checkedKg: 30, depHours: []int{11}},
}

// Hub coordinates for connection routing.
var hubs = map[string][3]float64{ // lat, lon, utc minutes
	"RUH": {24.9576, 46.6988, 180}, "KUL": {2.7456, 101.7099, 480}, "CAI": {30.1219, 31.4056, 120}, "IST": {41.2753, 28.7519, 180},
	"DXB": {25.2532, 55.3657, 240}, "DOH": {25.2731, 51.6081, 180}, "AUH": {24.433, 54.6511, 240}, "ADD": {8.9779, 38.7993, 180},
	"MCT": {23.5933, 58.2844, 240}, "AMM": {31.7226, 35.9932, 180},
}

func haversineKm(lat1, lon1, lat2, lon2 float64) float64 {
	const r = 6371.0
	rad := math.Pi / 180
	dlat, dlon := (lat2-lat1)*rad, (lon2-lon1)*rad
	a := math.Sin(dlat/2)*math.Sin(dlat/2) + math.Cos(lat1*rad)*math.Cos(lat2*rad)*math.Sin(dlon/2)*math.Sin(dlon/2)
	return 2 * r * math.Asin(math.Sqrt(a))
}

func flightMinutes(km float64) int { return int(km/820*60) + 35 }

func zone(min int) *time.Location { return time.FixedZone(fmt.Sprintf("UTC%+d", min/60), min*60) }

// saudiDemand is the fare multiplier (per mille) for a departure date.
func saudiDemand(d domain.Date) int64 {
	switch domain.IslamicPeriod(d) {
	case "ramadan_last_ten":
		return 1850
	case "ramadan":
		return 1400
	case "hajj":
		return 1600
	}
	switch {
	case d.Month == time.December && d.Day >= 15, d.Month == time.January && d.Day <= 10:
		return 1250
	case d.Month == time.June && d.Day >= 20, d.Month == time.July, d.Month == time.August && d.Day <= 20:
		return 1150
	case d.Month == time.February, d.Month == time.October, d.Month == time.November:
		return 1050
	}
	return 1000
}

func (s *Suppliers) searchSaudi(q ports.FlightQuery, now time.Time) ([]domain.FlightOffer, error) {
	org, ok := reference.Airport(q.Origin)
	if !ok || org.Lat == 0 && org.Lon == 0 {
		return nil, fmt.Errorf("%w: origin %s not served", ports.ErrInvalidQuery, q.Origin)
	}
	ports2 := saudiDest[q.Destination]
	arrAp, depAp := reference.SaudiAirports[ports2[0]], reference.SaudiAirports[ports2[1]]
	if org.Code == arrAp.Code || org.Code == depAp.Code {
		return nil, fmt.Errorf("%w: origin equals destination", ports.ErrInvalidQuery)
	}
	today := domain.DateOf(now)
	orgTZ, saTZ := zone(org.UTCOffsetMin), zone(180)
	var out []domain.FlightOffer
	for _, c := range saudiCarriers {
		viaDirect := c.direct[org.Country] || c.direct[org.Code]
		viaHub := c.hub != "" && !viaDirect && (c.connect["*"] || c.connect[org.Country]) && c.hub != org.Code
		if !viaDirect && !viaHub {
			continue
		}
		if viaHub && q.MaxStops == 0 {
			continue
		}
		dOut := haversineKm(org.Lat, org.Lon, arrAp.Lat, arrAp.Lon)
		dIn := haversineKm(depAp.Lat, depAp.Lon, org.Lat, org.Lon)
		// Low-cost carriers do not fly long-haul.
		if c.fixedUSD < 85 && dOut > 7500 && viaDirect && org.Country != "ID" && org.Country != "MY" {
			continue
		}
		h := hash(c.code, q.Origin, q.Destination, q.DepartDate.String(), q.ReturnDate.String())
		if h%6 == 0 {
			continue // sold out on these dates
		}
		var hub [3]float64
		if viaHub {
			hub = hubs[c.hub]
			// A hub that makes the trip absurdly long is not offered.
			legA := haversineKm(org.Lat, org.Lon, hub[0], hub[1])
			legB := haversineKm(hub[0], hub[1], arrAp.Lat, arrAp.Lon)
			if legA+legB > dOut*1.6+600 {
				continue
			}
		}
		km := (dOut + dIn) / 2
		usd := c.fixedUSD + c.perKmUSD*km
		if viaHub {
			usd = usd * 93 / 100
		}
		price := int64(usd*100) * saudiDemand(q.DepartDate) / 1000 * jitter(h>>8, 10) / 1000 // USD cents
		if lead := today.DaysUntil(q.DepartDate); lead < 21 {
			price = price * 125 / 100
		}
		if q.Cabin == "business" {
			price *= 3
		}
		total := price*int64(q.Pax.Adults) + price*75/100*int64(q.Pax.Children)
		amount := quote(total, c.currency)

		dep := c.depHours[int(h%uint64(len(c.depHours)))]
		outDep := time.Date(q.DepartDate.Year, q.DepartDate.Month, q.DepartDate.Day, dep, int(h%4)*15, 0, 0, orgTZ)
		retHour := c.depHours[int((h>>3)%uint64(len(c.depHours)))]
		retDep := time.Date(q.ReturnDate.Year, q.ReturnDate.Month, q.ReturnDate.Day, retHour, int((h>>5)%4)*15, 0, 0, saTZ)
		seg := func(from, to string, a, b time.Time, n int) domain.Segment {
			return domain.Segment{Carrier: c.code, CarrierName: c.name, FlightNumber: fmt.Sprintf("%s%d", c.code, 100+int(h%800)+n), From: from, To: to, DepartAt: a, ArriveAt: b}
		}
		var outSegs, inSegs []domain.Segment
		var outMins, inMins, stops int
		if viaDirect {
			outMins, inMins = flightMinutes(dOut), flightMinutes(dIn)
			outArr := outDep.Add(time.Duration(outMins) * time.Minute).In(saTZ)
			retArr := retDep.Add(time.Duration(inMins) * time.Minute).In(orgTZ)
			outSegs = []domain.Segment{seg(org.Code, arrAp.Code, outDep, outArr, 0)}
			inSegs = []domain.Segment{seg(depAp.Code, org.Code, retDep, retArr, 1)}
		} else {
			stops = 1
			hubTZ := zone(int(hub[2]))
			layA := time.Duration(90+int(h%5)*30) * time.Minute
			layB := time.Duration(80+int((h>>6)%5)*35) * time.Minute
			a1 := flightMinutes(haversineKm(org.Lat, org.Lon, hub[0], hub[1]))
			a2 := flightMinutes(haversineKm(hub[0], hub[1], arrAp.Lat, arrAp.Lon))
			b1 := flightMinutes(haversineKm(depAp.Lat, depAp.Lon, hub[0], hub[1]))
			b2 := flightMinutes(haversineKm(hub[0], hub[1], org.Lat, org.Lon))
			m1 := outDep.Add(time.Duration(a1) * time.Minute).In(hubTZ)
			m2 := m1.Add(layA)
			outArr := m2.Add(time.Duration(a2) * time.Minute).In(saTZ)
			r1 := retDep.Add(time.Duration(b1) * time.Minute).In(hubTZ)
			r2 := r1.Add(layB)
			retArr := r2.Add(time.Duration(b2) * time.Minute).In(orgTZ)
			outSegs = []domain.Segment{seg(org.Code, c.hub, outDep, m1, 0), seg(c.hub, arrAp.Code, m2, outArr, 2)}
			inSegs = []domain.Segment{seg(depAp.Code, c.hub, retDep, r1, 1), seg(c.hub, org.Code, r2, retArr, 3)}
			outMins = a1 + a2 + int(layA.Minutes())
			inMins = b1 + b2 + int(layB.Minutes())
		}
		ref := fmt.Sprintf("sbx_off_%x", h)
		bag := domain.BaggageInfo{CheckedKg: c.checkedKg, Cabin: true}
		switch {
		case c.checkedKg == 0:
			bag.Note = "Cabin bag only; checked baggage costs extra"
		case c.zamzam:
			bag.Note = "Includes 5 L Zamzam water allowance on the return flight"
		}
		out = append(out, domain.FlightOffer{
			ID: platform.NewID(), Supplier: "sandbox", SupplierRef: ref,
			Price: amount, Outbound: outSegs, Inbound: inSegs, Stops: stops,
			Duration: time.Duration(outMins+inMins) * time.Minute, Baggage: bag, Cabin: cabinOr(q.Cabin),
			Pax: q.Pax, FetchedAt: now, ExpiresAt: now.Add(s.FlightTTL),
			Raw: []byte(fmt.Sprintf(`{"sandbox":true,"ref":%q,"carrier":%q}`, ref, c.code)),
		})
	}
	if q.MaxStops > 0 {
		filtered := out[:0]
		for _, o := range out {
			if o.Stops <= q.MaxStops {
				filtered = append(filtered, o)
			}
		}
		out = filtered
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Duration < out[j].Duration })
	return out, nil
}

// usdPer approximates each quote currency per USD, only to express sandbox
// fares in the "supplier currency"; the app converts back with its own rates.
var usdPer = map[string]float64{"USD": 1, "SAR": 3.75, "IDR": 16400, "MYR": 4.4, "EUR": 0.92}

func quote(usdCents int64, currency string) domain.Money {
	r, ok := usdPer[currency]
	if !ok || currency == "USD" {
		return domain.Money{Amount: usdCents, Currency: "USD"}
	}
	if currency == "IDR" {
		return domain.Money{Amount: int64(float64(usdCents)/100*r) / 1000 * 1000, Currency: "IDR"}
	}
	return domain.Money{Amount: int64(float64(usdCents) * r), Currency: currency}
}

// ------------------------------------------------------------------ stays --

type saudiHotel struct {
	name, area string
	stars      int
	rating     float64
	distM      int // walking distance to the Haram (Makkah) or Masjid an-Nabawi (Madinah)
	nightlySAR int64
	note       string
}

// partnerClass marks the Niyvaru partner hotels by name: "luxury" or
// "upscale" pairs a partner with a partner of the same class in the other
// city.
var partnerClass = map[string]string{}

// niyvaru is a partner hotel row (distances from the map, as the web pack).
func niyvaru(name, area string, stars int, rating float64, distM int, nightlySAR int64, class, note string) saudiHotel {
	partnerClass[name] = class
	return saudiHotel{name: name, area: area, stars: stars, rating: rating, distM: distM, nightlySAR: nightlySAR, note: note}
}

// Niyvaru's partner hotels, appended to the invented ones below.
var niyvaruHotels = map[string][]saudiHotel{
	"MAK": {
		niyvaru("Raffles Makkah Palace", "Clock Tower", 5, 9.5, 230, 3400, "luxury", "Lobby opens onto the Haram's south plaza; all suites"),
		niyvaru("Fairmont Makkah Clock Royal Tower", "Clock Tower", 5, 9.2, 400, 1850, "luxury", "Inside the Clock Tower, on the Haram plaza"),
		niyvaru("Dar Al Tawhid InterContinental", "Clock Tower", 5, 9.1, 180, 1450, "luxury", "About three minutes on foot to the mosque"),
		niyvaru("Conrad Makkah", "Jabal Omar", 5, 9.1, 370, 1550, "luxury", "Jabal Omar, a short walk to the west gates"),
		niyvaru("Jumeirah Jabal Omar Makkah", "Jabal Omar", 5, 9.0, 400, 1650, "luxury", "Jabal Omar, quiet floors above the walkways"),
		niyvaru("Swissôtel Makkah", "Clock Tower", 5, 8.9, 390, 1250, "upscale", "Haram plaza at the door, mall below"),
		niyvaru("Swissôtel Al Maqam Makkah", "Clock Tower", 5, 8.8, 340, 1150, "upscale", "Haram plaza at the door; connecting family rooms"),
		niyvaru("Pullman ZamZam Makkah", "Clock Tower", 5, 8.7, 360, 1080, "upscale", "Haram plaza at the door"),
		niyvaru("Mövenpick Hajar Tower Makkah", "Clock Tower", 5, 8.7, 380, 1050, "upscale", "Haram plaza at the door"),
		niyvaru("Al Marwa Rayhaan by Rotana", "Clock Tower", 5, 8.6, 260, 920, "upscale", "Close to the Marwa side of the mosque"),
		niyvaru("Hilton Suites Makkah", "Ibrahim Al Khalil", 5, 8.6, 350, 980, "upscale", "Suites a few minutes from the west gates"),
		niyvaru("Jabal Omar Hyatt Regency Makkah", "Jabal Omar", 5, 8.7, 320, 900, "upscale", "Jabal Omar, covered walk to the mosque"),
		niyvaru("Jabal Omar Marriott Makkah", "Jabal Omar", 5, 8.5, 700, 850, "upscale", "Jabal Omar, around ten minutes' walk"),
		niyvaru("Sheraton Makkah Jabal Al Kaaba", "Jabal Omar", 5, 8.4, 750, 760, "upscale", "Calmer side, around ten minutes' walk"),
		niyvaru("Anjum Hotel Makkah", "Jabal Omar", 5, 8.4, 680, 780, "upscale", "West side, around nine minutes' walk"),
		niyvaru("DoubleTree by Hilton Jabal Omar", "Jabal Omar", 5, 8.3, 840, 720, "upscale", "Jabal Omar, a longer flat walk"),
	},
	"MED": {
		niyvaru("Dar Al-Taqwa", "Markaziyah North", 5, 9.2, 190, 1250, "luxury", "Across from the north gates of the mosque"),
		niyvaru("Dar Al Iman InterContinental", "Markaziyah North", 5, 9.1, 240, 1100, "luxury", "A few steps from the north-west gates"),
		niyvaru("Anwar Al Madinah Mövenpick", "Markaziyah North", 5, 8.8, 320, 900, "upscale", "Shopping arcade below, gates across the street"),
		niyvaru("Madinah Hilton", "Markaziyah North", 5, 8.7, 330, 850, "upscale", "North side, close to the gates"),
		niyvaru("Maden Hotel Madinah", "Markaziyah North", 5, 8.8, 440, 900, "upscale", "Quieter north side, six minutes' walk"),
		niyvaru("Dar Al Hijra InterContinental", "Markaziyah North", 5, 8.6, 530, 820, "upscale", "North side, seven minutes' walk"),
		niyvaru("Shaza Regency Plaza", "Markaziyah North", 5, 8.5, 550, 760, "upscale", "North side, seven minutes' walk"),
		niyvaru("Makarem Haram View Suites", "Markaziyah North", 5, 8.6, 220, 680, "upscale", "Suites three minutes from the gates"),
		niyvaru("Elaf Al Taqwa", "Markaziyah South", 5, 8.4, 520, 600, "upscale", "South-west side, seven minutes' walk"),
		niyvaru("Pullman Zamzam Madinah", "Markaziyah South", 4, 8.5, 420, 700, "upscale", "South side, six minutes' walk"),
		niyvaru("Sofitel Shahd Al Madinah", "Markaziyah North", 4, 8.5, 330, 760, "upscale", "North side, five minutes' walk"),
		niyvaru("Diyar Ajwa, Tapestry Collection by Hilton", "Markaziyah North", 4, 8.3, 330, 520, "upscale", "North-west side, five minutes' walk"),
		niyvaru("Leader Al Muna Kareem", "Markaziyah North", 4, 8.2, 430, 480, "upscale", "North-east side, six minutes' walk"),
	},
}

func init() {
	for city, list := range niyvaruHotels {
		saudiHotels[city] = append(saudiHotels[city], list...)
	}
}

var saudiHotels = map[string][]saudiHotel{
	"MAK": {
		{"Bab Al-Saa Royal Tower", "Clock Tower", 5, 9.3, 60, 1750, "Kaaba-view rooms on high floors"},
		{"Nujoom Al-Haram Grand", "Clock Tower", 5, 9.1, 90, 1480, "Direct access to the Haram plaza"},
		{"Dar Al-Tawhid Residence", "Clock Tower", 5, 9.0, 120, 1320, "Prayer hall connected to the Haram courtyard"},
		{"Ajyad Pearl Hotel", "Ajyad", 4, 8.7, 180, 820, "Five minutes' walk to King Abdulaziz Gate"},
		{"Qasr Al-Diyafa Ajyad", "Ajyad", 4, 8.5, 260, 690, ""},
		{"Al-Safwah Gardens Suites", "Ajyad", 4, 8.4, 350, 610, "Family suites with kitchenette"},
		{"Jabal Omar Sakina Hotel", "Jabal Omar", 5, 9.0, 220, 1080, ""},
		{"Omar Heights Towers", "Jabal Omar", 5, 8.8, 300, 950, "Shuttle to the Haram at peak hours"},
		{"Bayt Al-Rahma Jabal Omar", "Jabal Omar", 4, 8.6, 380, 720, ""},
		{"Ibrahim Khalil Plaza Hotel", "Ibrahim Al Khalil", 4, 8.3, 450, 560, ""},
		{"Al-Marwa Light Hotel", "Ibrahim Al Khalil", 4, 8.2, 600, 480, ""},
		{"Diyar Al-Iman Hotel", "Ibrahim Al Khalil", 3, 8.0, 750, 360, ""},
		{"Al-Masjid Gate Inn", "Ibrahim Al Khalil", 3, 7.8, 900, 310, ""},
		{"Misfalah Bayt Al-Ikram", "Misfalah", 3, 7.9, 900, 290, "Uphill walk on the way back"},
		{"Nur Al-Misfalah Hotel", "Misfalah", 3, 7.6, 1100, 250, ""},
		{"Hijrah Rest House", "Misfalah", 2, 7.2, 1400, 185, ""},
		{"Aziziyah Tower Hotel", "Aziziyah", 4, 8.4, 4200, 380, "24-hour bus to the Haram"},
		{"Al-Aziziyah Family Suites", "Aziziyah", 3, 8.1, 4600, 240, "Apartments for families of 4–6, bus to the Haram"},
		{"Mina Road Comfort Inn", "Aziziyah", 3, 7.7, 5000, 195, "Shuttle every 30 minutes"},
		{"Kudai Pilgrims Hotel", "Kudai", 3, 7.6, 2400, 210, "Free shuttle to Kudai bus station"},
		{"Bab Kudai Economy", "Kudai", 2, 7.1, 2700, 140, "Shuttle to the Haram"},
		{"Al-Sabeel Hostel Makkah", "Kudai", 1, 6.8, 3000, 95, "Shared rooms, men's and women's floors"},
		{"Zahrat Al-Haram Apartments", "Misfalah", 2, 7.4, 1300, 160, "Self-catering apartments"},
		{"Jiwar Al-Bait Hotel", "Ajyad", 3, 8.1, 500, 420, ""},
		{"Salam Makkah Suites", "Jabal Omar", 3, 8.2, 650, 390, ""},
		{"Rawabi Al-Haram Hotel", "Clock Tower", 4, 8.8, 150, 990, ""},
	},
	"MED": {
		{"Bab Al-Salam Grand", "Bab Al Salam", 5, 9.2, 70, 1150, "Steps from Bab Al-Salam gate"},
		{"Nabawi Light Hotel", "Markaziyah North", 5, 9.1, 80, 1050, "Views of the green dome from upper floors"},
		{"Dar Al-Hijra Tower", "Markaziyah North", 5, 9.0, 110, 960, ""},
		{"Rawdah Gate Residence", "Markaziyah North", 4, 8.7, 160, 640, "Close to the women's gates 24/25"},
		{"Al-Ansar Golden Hotel", "Markaziyah North", 4, 8.5, 220, 560, ""},
		{"Qiblatain Plaza Madinah", "Markaziyah South", 5, 8.9, 150, 880, ""},
		{"Taibah Pearl Hotel", "Markaziyah South", 4, 8.6, 200, 590, ""},
		{"Al-Muhajirin Suites", "Markaziyah South", 4, 8.4, 280, 500, "Family suites"},
		{"Sakinah Madinah Hotel", "Markaziyah South", 3, 8.2, 350, 380, ""},
		{"Diyafat Taibah", "Bab Al Salam", 4, 8.5, 190, 610, ""},
		{"Al-Baqi View Hotel", "Bab Al Salam", 3, 8.1, 300, 360, "Near Jannat al-Baqi"},
		{"Sultana Inn", "Sultana", 3, 7.9, 900, 260, ""},
		{"Al-Madina Family Apartments", "Sultana", 3, 8.0, 1100, 230, "Apartments for families"},
		{"Sultana Economy Hotel", "Sultana", 2, 7.3, 1300, 160, ""},
		{"Quba Gardens Hotel", "Quba", 4, 8.5, 3600, 330, "Walk to Masjid Quba; bus to the Haram"},
		{"Bayt Quba Residence", "Quba", 3, 8.0, 3800, 220, ""},
		{"King Abdullah Road Comfort", "King Abdullah Road", 3, 7.8, 4200, 200, "Shuttle to the Haram"},
		{"Uhud Mountain View Hotel", "King Abdullah Road", 3, 7.7, 4800, 190, "Near Mount Uhud"},
		{"Madinah Pilgrim Hostel", "Sultana", 1, 6.9, 1500, 90, "Shared rooms"},
		{"Al-Salam Budget Rooms", "King Abdullah Road", 2, 7.1, 4500, 120, "Shuttle to the Haram"},
		{"Nur Taibah Hotel", "Markaziyah North", 3, 8.3, 300, 420, ""},
		{"Al-Haram Al-Nabawi Suites", "Bab Al Salam", 5, 9.4, 50, 1280, "Closest suites to the Prophet's Mosque"},
	},
	"JED": {
		{"Corniche Pearl Resort", "Corniche", 5, 9.1, 0, 1180, "Private beach and Red Sea views"},
		{"Red Sea Waterfront Hotel", "Corniche", 5, 8.9, 0, 980, "Opposite the Jeddah Waterfront promenade"},
		{"Fountain View Towers", "Corniche", 4, 8.6, 0, 620, "Views of King Fahd's Fountain"},
		{"Al-Hamra Business Hotel", "Al Hamra", 4, 8.4, 0, 520, ""},
		{"Hamra Gardens Suites", "Al Hamra", 4, 8.3, 0, 470, "Family suites"},
		{"Tahlia Street Hotel", "Tahlia", 4, 8.5, 0, 460, "Shopping and cafés on Tahlia Street"},
		{"Tahlia Boutique Inn", "Tahlia", 3, 8.1, 0, 310, ""},
		{"Bayt Al-Balad Heritage House", "Al Balad", 3, 8.7, 0, 380, "Restored coral-stone house in old Jeddah"},
		{"Al-Balad Souq Hotel", "Al Balad", 3, 7.9, 0, 260, ""},
		{"Old Gate Guesthouse", "Al Balad", 2, 7.6, 0, 170, ""},
		{"Obhur Bay Resort", "Obhur", 5, 9.0, 0, 1250, "Beach resort with diving centre"},
		{"Obhur Family Chalets", "Obhur", 4, 8.4, 0, 640, "Chalets with private pool"},
		{"Airport Transit Hotel Jeddah", "Airport District", 3, 7.8, 0, 290, "Ten minutes to King Abdulaziz Airport"},
		{"Haramain Station Inn", "Airport District", 3, 7.7, 0, 240, "Near Jeddah Haramain train station"},
		{"Jeddah Economy Rooms", "Airport District", 2, 7.0, 0, 150, ""},
		{"Al-Rawdah Suites", "Al Hamra", 3, 8.0, 0, 280, ""},
		{"Corniche Family Apartments", "Corniche", 3, 8.2, 0, 340, "Apartments near the sea"},
		{"Prince Sultan Road Hotel", "Tahlia", 3, 7.9, 0, 270, ""},
	},
}

// saudiHotelSeason is the room-rate multiplier (per mille) for a check-in.
func saudiHotelSeason(city string, d domain.Date) int64 {
	p := domain.IslamicPeriod(d)
	switch city {
	case "MAK":
		switch p {
		case "ramadan_last_ten":
			return 3400
		case "ramadan":
			return 2000
		case "hajj":
			return 3000
		}
	case "MED":
		switch p {
		case "ramadan_last_ten":
			return 2200
		case "ramadan":
			return 1700
		case "hajj":
			return 1800
		}
	case "JED":
		if p == "ramadan" || p == "ramadan_last_ten" {
			return 1150
		}
	}
	switch {
	case d.Month == time.December && d.Day >= 15, d.Month == time.January && d.Day <= 10:
		return 1300
	case d.Month == time.June && d.Day >= 20, d.Month == time.July:
		if city == "JED" {
			return 1200
		}
		return 1100
	}
	return 1000
}

func (s *Suppliers) searchSaudiStays(q ports.StayQuery, now time.Time, nights int) ([]domain.StayOffer, error) {
	city := strings.ToUpper(q.City)
	guests := q.Guests.Total()
	rooms := (guests + 1) / 2
	if city == reference.UmrahCode {
		return s.umrahBundles(q, now, nights, guests, rooms), nil
	}
	list, ok := saudiHotels[city]
	if !ok {
		return nil, fmt.Errorf("%w: city %s", ports.ErrInvalidQuery, q.City)
	}
	var out []domain.StayOffer
	for _, h := range list {
		if q.Area != "" && !strings.EqualFold(h.area, q.Area) {
			continue
		}
		if q.MinRating > 0 && h.rating < q.MinRating {
			continue
		}
		hh := hash(h.name, q.CheckIn.String(), q.CheckOut.String())
		if !AlwaysAvailable && (hh%8 == 0 || (domain.IslamicPeriod(q.CheckIn) == "ramadan_last_ten" && hh%3 == 0)) {
			continue // fully booked
		}
		nightly := h.nightlySAR * saudiHotelSeason(city, q.CheckIn) / 1000 * jitter(hh>>8, 8) / 1000
		out = append(out, s.saudiOffer(city, h.name, h.area, h.stars, h.rating, h.distM, h.note, nightly*int64(rooms), nightly*int64(rooms)*int64(nights), q, now, guests, rooms, hh))
	}
	sort.Slice(out, func(i, j int) bool { return out[i].PriceTotal.Amount < out[j].PriceTotal.Amount })
	if q.Limit > 0 && len(out) > q.Limit {
		out = out[:q.Limit]
	}
	return out, nil
}

// umrahBundles pairs a Makkah hotel with a Madinah hotel of similar class:
// the first part of the stay in Makkah, the rest in Madinah (the traveller
// flies home from Madinah).
func (s *Suppliers) umrahBundles(q ports.StayQuery, now time.Time, nights, guests, rooms int) []domain.StayOffer {
	mkN, mdN := reference.UmrahSplit(nights)
	madinahIn := q.CheckIn.AddDays(mkN)
	var out []domain.StayOffer
	for _, mk := range saudiHotels["MAK"] {
		if q.MinRating > 0 && mk.rating < q.MinRating {
			continue
		}
		hh := hash("UMR", mk.name, q.CheckIn.String(), q.CheckOut.String())
		if !AlwaysAvailable && hh%8 == 0 {
			continue
		}
		// The Madinah partner: a Niyvaru partner of the same class for a
		// partner hotel, otherwise an invented hotel of the same stars;
		// picked by hash.
		var same []saudiHotel
		for _, md := range saudiHotels["MED"] {
			mkClass, mdClass := partnerClass[mk.name], partnerClass[md.name]
			match := md.stars == mk.stars && mdClass == ""
			if mkClass != "" {
				match = mdClass == mkClass
			}
			// A hotel at the Haram's door pairs with one in walking
			// distance of Masjid an-Nabawi, as a real package would.
			if mk.distM <= 700 && md.distM > 600 {
				match = false
			}
			if match && (q.MinRating == 0 || md.rating >= q.MinRating) {
				same = append(same, md)
			}
		}
		if len(same) == 0 {
			continue
		}
		md := same[int(hh%uint64(len(same)))]
		if q.Area != "" && !strings.EqualFold(mk.area, q.Area) && !strings.EqualFold(md.area, q.Area) {
			continue
		}
		mkNightly := mk.nightlySAR * saudiHotelSeason("MAK", q.CheckIn) / 1000 * jitter(hh>>8, 8) / 1000
		total := mkNightly * int64(mkN)
		if mdN > 0 {
			mdNightly := md.nightlySAR * saudiHotelSeason("MED", madinahIn) / 1000 * jitter(hh>>16, 8) / 1000
			total += mdNightly * int64(mdN)
		}
		total *= int64(rooms)
		name := fmt.Sprintf("Makkah: %s (%d nights) + Madinah: %s (%d nights)", mk.name, mkN, md.name, mdN)
		if mdN == 0 {
			name = fmt.Sprintf("Makkah: %s (%d nights)", mk.name, mkN)
		}
		note := fmt.Sprintf("Makkah %dm from the Haram; Madinah %dm from Masjid an-Nabawi", mk.distM, md.distM)
		rating := math.Round((mk.rating+md.rating)/2*10) / 10
		o := s.saudiOffer(reference.UmrahCode, name, mk.area+" / "+md.area, mk.stars, rating, mk.distM, note, total/int64(nights), total, q, now, guests, rooms, hh)
		out = append(out, o)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].PriceTotal.Amount < out[j].PriceTotal.Amount })
	if q.Limit > 0 && len(out) > q.Limit {
		out = out[:q.Limit]
	}
	return out
}

func (s *Suppliers) saudiOffer(city, name, area string, stars int, rating float64, distM int, note string, perNightSAR, totalSAR int64, q ports.StayQuery, now time.Time, guests, rooms int, hh uint64) domain.StayOffer {
	ref := fmt.Sprintf("sbx_htl_%x", hh)
	o := domain.StayOffer{
		ID: platform.NewID(), Supplier: "sandbox", SupplierRef: ref,
		Name: name, City: city, Area: area, Rating: rating, Stars: stars,
		// SAR has two decimals: amounts are in halalas.
		PricePerNight: domain.Money{Amount: perNightSAR * 100, Currency: "SAR"},
		PriceTotal:    domain.Money{Amount: totalSAR * 100, Currency: "SAR"},
		CheckIn:       q.CheckIn, CheckOut: q.CheckOut, Guests: guests,
		RoomName:       saudiRoomName(guests, rooms, stars),
		RefundableNote: "Free cancellation up to 7 days before check-in (simulated)",
		FetchedAt:      now, ExpiresAt: now.Add(s.StayTTL),
		Raw: []byte(fmt.Sprintf(`{"sandbox":true,"ref":%q,"note":%q}`, ref, note)),
	}
	if distM > 0 {
		d := distM
		o.DistanceToStationM = &d
	}
	return o
}

func saudiRoomName(guests, rooms, stars int) string {
	switch {
	case guests >= 3 && stars <= 3:
		return fmt.Sprintf("%d quad/triple rooms", max(1, (guests+3)/4))
	case rooms > 1:
		return fmt.Sprintf("%d twin rooms", rooms)
	case guests == 1:
		return "Single room"
	}
	return "Double room"
}

// Search and SearchStays dispatch here for Saudi destinations.
func isSaudi(code string) bool { _, ok := saudiDest[strings.ToUpper(code)]; return ok }

// DirectoryHotel is one invented hotel as the 3D explorer lists it: name,
// area and walking distance, never a price.
type DirectoryHotel struct {
	City, Name, Area string
	Stars            int
	Rating           float64
	WalkM            int
	Note             string
}

// SaudiHotelDirectory lists the sandbox's Makkah and Madinah hotels, so the
// explorer shows the same hotels the planner's stay cards do.
func SaudiHotelDirectory() []DirectoryHotel {
	var out []DirectoryHotel
	for _, city := range []string{"MAK", "MED"} {
		for _, h := range saudiHotels[city] {
			out = append(out, DirectoryHotel{City: city, Name: h.name, Area: h.area, Stars: h.stars, Rating: h.rating, WalkM: h.distM, Note: h.note})
		}
	}
	return out
}
