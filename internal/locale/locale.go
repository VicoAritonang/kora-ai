// Package locale holds the two process-wide presentation settings of a
// market: the default reply language and the display currency. Every amount
// is computed in IDR (the accounting currency of the package builder and the
// database); Money converts it to the display currency at one fixed rate, so
// the narrator, the verifier and the web client always show the same number.
package locale

import (
	"strconv"
	"strings"
	"sync/atomic"
)

// Languages the agent writes in.
const (
	ID = "id"
	EN = "en"
)

var defaultLang atomic.Value // string

func init() { defaultLang.Store(EN) }

// SetDefault sets the market's default language (used when the user's
// language is unknown or unsupported).
func SetDefault(lang string) {
	if lang != ID {
		lang = EN
	}
	defaultLang.Store(lang)
}

// Default is the market's default language.
func Default() string { return defaultLang.Load().(string) }

// Norm maps a detected language to a supported one: "id" and "en" stay,
// anything else becomes the market default.
func Norm(lang string) string {
	switch lang {
	case ID, EN:
		return lang
	}
	return Default()
}

// Pick returns the text for lang (Indonesian or English).
func Pick(lang, id, en string) string {
	if Norm(lang) == ID {
		return id
	}
	return en
}

var (
	monthsID = []string{"", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"}
	monthsEN = []string{"", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"}
)

// Month names month (1–12) in lang.
func Month(lang string, m int) string {
	if m < 1 || m > 12 {
		return ""
	}
	if Norm(lang) == ID {
		return monthsID[m]
	}
	return monthsEN[m]
}

// Display is the currency amounts are shown in and its fixed rate.
type Display struct {
	Currency   string `json:"currency"`     // IDR or USD
	IDRPerUnit int64  `json:"idr_per_unit"` // 1 for IDR
}

var display atomic.Value // Display

func init() { display.Store(Display{Currency: "IDR", IDRPerUnit: 1}) }

// SetDisplay sets the display currency. A non-positive rate or IDR resets
// to rupiah.
func SetDisplay(d Display) {
	d.Currency = strings.ToUpper(d.Currency)
	if d.Currency == "" || d.Currency == "IDR" || d.IDRPerUnit <= 0 {
		d = Display{Currency: "IDR", IDRPerUnit: 1}
	}
	display.Store(d)
}

// Current is the display setting.
func Current() Display { return display.Load().(Display) }

// Units converts an IDR amount to whole display units, rounded half up.
func Units(idr int64) int64 {
	d := Current()
	if d.IDRPerUnit <= 1 {
		return idr
	}
	if idr < 0 {
		return -Units(-idr)
	}
	return (idr + d.IDRPerUnit/2) / d.IDRPerUnit
}

// Money formats an IDR amount in the display currency: "Rp 1.250.000" or
// "$1,250".
func Money(idr int64) string {
	d := Current()
	v := Units(idr)
	neg := v < 0
	if neg {
		v = -v
	}
	switch d.Currency {
	case "IDR":
		s := "Rp " + group(v, '.')
		if neg {
			return "-" + s
		}
		return s
	case "USD":
		s := "$" + group(v, ',')
		if neg {
			return "-" + s
		}
		return s
	}
	s := d.Currency + " " + group(v, ',')
	if neg {
		return "-" + s
	}
	return s
}

func group(v int64, sep byte) string {
	s := strconv.FormatInt(v, 10)
	var out []byte
	for i := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			out = append(out, sep)
		}
		out = append(out, s[i])
	}
	return string(out)
}
