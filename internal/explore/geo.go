package explore

import "math"

const (
	earthM = 6371000.0
	// walkDetour turns a straight line into a walking distance through
	// streets and plazas (a typical factor for dense old centres).
	walkDetour = 1.25
	// roadDetour does the same for a taxi or bus.
	roadDetour = 1.35
	// walkMPerMin is a relaxed pilgrim pace, 4.5 km/h; slowMPerMin is the
	// pace of elderly walkers or a crowd before prayer, 3 km/h.
	walkMPerMin = 75.0
	slowMPerMin = 50.0
	// roadKmh is an average city speed including traffic lights.
	roadKmh = 25.0
	// walkAdvisoryM is where the companion suggests a taxi or bus instead.
	walkAdvisoryM = 3500
)

func rad(d float64) float64 { return d * math.Pi / 180 }
func deg(r float64) float64 { return r * 180 / math.Pi }

// Distance is the great-circle distance in metres.
func Distance(lat1, lon1, lat2, lon2 float64) float64 {
	dlat, dlon := rad(lat2-lat1), rad(lon2-lon1)
	a := math.Sin(dlat/2)*math.Sin(dlat/2) + math.Cos(rad(lat1))*math.Cos(rad(lat2))*math.Sin(dlon/2)*math.Sin(dlon/2)
	return 2 * earthM * math.Asin(math.Min(1, math.Sqrt(a)))
}

// Bearing is the initial bearing from point 1 to point 2, degrees from north.
func Bearing(lat1, lon1, lat2, lon2 float64) float64 {
	y := math.Sin(rad(lon2-lon1)) * math.Cos(rad(lat2))
	x := math.Cos(rad(lat1))*math.Sin(rad(lat2)) - math.Sin(rad(lat1))*math.Cos(rad(lat2))*math.Cos(rad(lon2-lon1))
	return math.Mod(deg(math.Atan2(y, x))+360, 360)
}

// Destination is the point reached from (lat, lon) after dist metres on bearing.
func Destination(lat, lon, bearing, dist float64) (float64, float64) {
	d := dist / earthM
	b := rad(bearing)
	la := math.Asin(math.Sin(rad(lat))*math.Cos(d) + math.Cos(rad(lat))*math.Sin(d)*math.Cos(b))
	lo := rad(lon) + math.Atan2(math.Sin(b)*math.Sin(d)*math.Cos(rad(lat)), math.Cos(d)-math.Sin(rad(lat))*math.Sin(la))
	return deg(la), deg(lo)
}

// PolylineM is the length of a [lat, lon] polyline in metres.
func PolylineM(pts [][2]float64) float64 {
	var m float64
	for i := 1; i < len(pts); i++ {
		m += Distance(pts[i-1][0], pts[i-1][1], pts[i][0], pts[i][1])
	}
	return m
}

// walkMinutes rounds up, never below one minute.
func walkMinutes(m, perMin float64) int {
	return int(math.Max(1, math.Ceil(m/perMin)))
}

func roadMinutes(m float64) int {
	return int(math.Ceil(m/1000/roadKmh*60)) + 5 // + finding a taxi, drop-off
}

// roundM rounds a distance the way people say it: to 10 m below a kilometre,
// to 50 m below 5 km, to 100 m above.
func roundM(m float64) int {
	switch {
	case m < 1000:
		return int(math.Round(m/10) * 10)
	case m < 5000:
		return int(math.Round(m/50) * 50)
	}
	return int(math.Round(m/100) * 100)
}
