package domain

// Islamic calendar periods that drive Umrah demand, as Gregorian dates.
// The dates are astronomical estimates; the actual start of each month
// depends on the moon sighting and can move by a day. Every user-facing use
// says so.

// SeasonRamadan is the Ramadan date window ("umrah in Ramadan").
const SeasonRamadan = "ramadan"

type hijriYear struct {
	ramadanStart, ramadanEnd Date // 1 Ramadan .. 29/30 Ramadan
	dhulHijjah1              Date // 1 Dhul Hijjah; Arafah is the 9th, Eid al-Adha the 10th
}

var hijri = map[int]hijriYear{
	2026: {Date{2026, 2, 18}, Date{2026, 3, 19}, Date{2026, 5, 18}},
	2027: {Date{2027, 2, 8}, Date{2027, 3, 9}, Date{2027, 5, 7}},
	2028: {Date{2028, 1, 28}, Date{2028, 2, 26}, Date{2028, 4, 26}},
	2029: {Date{2029, 1, 16}, Date{2029, 2, 13}, Date{2029, 4, 15}},
	2030: {Date{2030, 1, 5}, Date{2030, 2, 3}, Date{2030, 4, 4}},
}

// RamadanRange returns the estimated first and last day of Ramadan that
// starts in Gregorian year y.
func RamadanRange(y int) (Date, Date, bool) {
	h, ok := hijri[y]
	return h.ramadanStart, h.ramadanEnd, ok
}

// IslamicPeriod names the demand period a date falls in: "ramadan_last_ten",
// "ramadan", "hajj" (Umrah paused for Hajj: roughly 15 Dhul Qadah to
// 14 Dhul Hijjah) or "" for an ordinary date.
func IslamicPeriod(d Date) string {
	h, ok := hijri[d.Year]
	if !ok {
		return ""
	}
	if !d.Before(h.ramadanStart) && !d.After(h.ramadanEnd) {
		if !d.Before(h.ramadanEnd.AddDays(-9)) {
			return "ramadan_last_ten"
		}
		return "ramadan"
	}
	if !d.Before(h.dhulHijjah1.AddDays(-15)) && !d.After(h.dhulHijjah1.AddDays(13)) {
		return "hajj"
	}
	return ""
}
