package pipeline

import (
	"fmt"
	"strings"

	"github.com/koraai/koraai/internal/domain"
	"github.com/koraai/koraai/internal/locale"
	"github.com/koraai/koraai/internal/reference"
	"github.com/koraai/koraai/internal/verifier"
)

// User-facing texts come from a dictionary keyed by code, in the user's
// language, without internal detail (ENGINEERING_STANDARDS §3.4).
var errorMessages = map[string][2]string{
	"blocked_by_guardrail": {"Maaf, permintaan ini tidak bisa saya proses. Coba tulis ulang kebutuhan perjalanan Anda.", "Sorry, I can't process this request. Please rephrase your travel question."},
	"model_unavailable":    {"Layanan AI sedang sibuk. Silakan coba lagi sebentar lagi.", "The AI service is busy. Please try again shortly."},
	"kg_unavailable":       {"Basis pengetahuan travel agent sedang tidak tersedia, jadi saya belum bisa menyusun rencana yang bisa dipertanggungjawabkan. Coba lagi nanti.", "The travel knowledge base is unavailable, so I can't build a reliable plan right now."},
	"budget_exceeded":      {"Permintaan ini melebihi batas biaya pemrosesan. Coba persempit permintaannya.", "This request exceeded the processing cost limit. Please narrow it down."},
	"step_limit_reached":   {"Rencana terlalu rumit untuk diselesaikan sekaligus. Coba persempit permintaannya.", "The plan was too complex to finish at once."},
	"timeout":              {"Waktu pemrosesan habis. Silakan kirim ulang pesan Anda.", "Processing timed out. Please send your message again."},
	"interrupted":          {"Pemrosesan terputus karena pemeliharaan server. Silakan kirim ulang.", "Processing was interrupted. Please send again."},
	"cancelled":            {"Dibatalkan.", "Cancelled."},
	"internal_error":       {"Terjadi kesalahan di sistem kami. Silakan coba lagi.", "Something went wrong on our side. Please try again."},
	"no_packages":          {"Saya belum bisa menyusun paket untuk permintaan ini.", "I couldn't build packages for this request."},
}

func userMessage(code, lang string) string {
	m, ok := errorMessages[code]
	if !ok {
		m = errorMessages["internal_error"]
	}
	return locale.Pick(lang, m[0], m[1])
}

var phaseLabels = map[string][2]string{
	"understanding":        {"Memahami permintaan Anda", "Understanding your request"},
	"retrieving_knowledge": {"Membuka pengetahuan travel agent", "Consulting the travel guide's knowledge"},
	"searching_flights":    {"Mencari penerbangan", "Searching flights"},
	"searching_stays":      {"Mencari penginapan", "Searching stays"},
	"planning":             {"Menyusun rencana perjalanan", "Planning the trip"},
	"researching_web":      {"Riset informasi terbaru", "Researching recent information"},
	"building_packages":    {"Menyusun paket dan menghitung biaya", "Building packages"},
	"verifying":            {"Memeriksa ulang angka dan tanggal", "Checking numbers and dates"},
	"writing":              {"Menulis penjelasan", "Writing the answer"},
	"estimating":           {"Menghitung perkiraan biaya destinasi", "Estimating destination costs"},
}

func phaseLabel(phase, lang string) string {
	l, ok := phaseLabels[phase]
	if !ok {
		return phase
	}
	return locale.Pick(lang, l[0], l[1])
}

// clarifyQuestion is the single clarifying question of FR-3, asking for
// what is missing (destination or budget, and the departure airport) with
// suggestion chips for the market.
func clarifyQuestion(lang string, missing []string) (string, []string) {
	needDest, needOrigin := false, false
	for _, m := range missing {
		switch m {
		case "budget_or_destination":
			needDest = true
		case "origin":
			needOrigin = true
		}
	}
	if !needDest && !needOrigin {
		needDest = true
	}
	if reference.Market() == reference.MarketSaudi {
		switch {
		case needDest && needOrigin:
			return locale.Pick(lang,
					"Dengan senang hati! Anda berangkat dari bandara mana, dan rencananya umrah (Makkah + Madinah), atau ada budget yang ingin dipakai?",
					"I'd be glad to help. Which airport will you fly from, and are you planning Umrah (Makkah + Madinah), or do you have a budget in mind?"),
				[]string{"Umrah from London, 10 nights", "Umrah from Jakarta in Ramadan, budget $2,500", "I have $1,800 — what can I do?"}
		case needOrigin:
			return locale.Pick(lang,
					"Anda berangkat dari bandara atau kota mana? Saya perlu itu untuk mencari penerbangan.",
					"Which airport or city will you fly from? I need it to search flights."),
				[]string{"From Jakarta (CGK)", "From London (LHR)", "From Karachi (KHI)", "From Kuala Lumpur (KUL)"}
		}
		return locale.Pick(lang,
				"Siap bantu! Mau umrah (Makkah + Madinah), ke Makkah atau Madinah saja, atau ada budget tertentu?",
				"Happy to help! Is it Umrah (Makkah + Madinah), Makkah or Madinah only, or do you have a budget in mind?"),
			[]string{"Umrah, 10 nights", "Madinah only, 4 nights", "I have $2,000 — what fits?"}
	}
	if locale.Norm(lang) == locale.EN {
		return "Happy to help! Do you already have a destination in mind, or a budget you'd like to stay within?",
			[]string{"I want to go to Osaka", "I have IDR 15 million — where can I go?"}
	}
	return "Siap bantu! Anda sudah punya tujuan, atau punya budget tertentu yang ingin dipakai?",
		[]string{"Saya mau ke Osaka", "Punya 15 juta, bisa ke mana?"}
}

func outOfScopeMessage(lang, unsupported string) string {
	saudi := reference.Market() == reference.MarketSaudi
	if unsupported != "" {
		if saudi {
			return locale.Pick(lang,
				fmt.Sprintf("Maaf, %s belum saya layani. Saat ini saya merencanakan perjalanan umrah dan wisata ke Makkah, Madinah, dan Jeddah dari bandara mana pun di dunia. Mau saya hitungkan salah satunya?", title(unsupported)),
				fmt.Sprintf("I don't cover %s yet. For now I plan Umrah and travel to Makkah, Madinah and Jeddah, from any airport in the world. Shall I price one of those?", title(unsupported)))
		}
		return locale.Pick(lang,
			fmt.Sprintf("Maaf, Kora belum mendukung %s. Saat ini saya bisa merencanakan perjalanan ke Jepang (Osaka, Kyoto, Tokyo) dari Jakarta, Surabaya, dan Denpasar. Mau saya hitungkan salah satunya?", title(unsupported)),
			fmt.Sprintf("Kora doesn't cover %s yet. For now I can plan trips to Japan (Osaka, Kyoto, Tokyo) from Jakarta, Surabaya and Denpasar. Want me to price one of those?", title(unsupported)))
	}
	if saudi {
		return locale.Pick(lang,
			"Maaf, saya khusus membantu merencanakan perjalanan umrah dan wisata ke Arab Saudi, jadi pertanyaan itu di luar kemampuan saya. Saya bisa menyusun paket umrah, atau menyarankan perjalanan yang muat dengan budget Anda.",
			"I'm a travel planner for Umrah and trips to Saudi Arabia, so I can't help with that. I can build an Umrah package, or suggest a trip that fits your budget.")
	}
	return locale.Pick(lang,
		"Maaf, saya khusus membantu merencanakan perjalanan, jadi pertanyaan itu di luar kemampuan saya. Saya bisa menghitung budget perjalanan ke Jepang, atau menyarankan tujuan yang muat dengan budget Anda.",
		"I'm a travel-planning assistant, so I can't help with that. I can estimate a trip budget to Japan, or suggest where a budget can take you.")
}

func title(s string) string {
	words := strings.Fields(s)
	for i, w := range words {
		if len(w) > 0 {
			words[i] = strings.ToUpper(w[:1]) + w[1:]
		}
	}
	return strings.Join(words, " ")
}

// templateNarration is the deterministic fallback when the narrator model
// fails or its output does not pass checks. Every number comes from the
// packages.
func templateNarration(lang string, pkgs []domain.Package, notices []string, sandbox bool) string {
	t := func(id, en string) string { return locale.Pick(lang, id, en) }
	var b strings.Builder
	if len(pkgs) == 0 {
		return userMessage("no_packages", lang)
	}
	first := pkgs[0]
	if first.Feasibility == domain.FeasibilityOverBudget {
		fmt.Fprintf(&b, t("Budget Anda belum cukup untuk perjalanan ini: paket termurah totalnya %s, dengan kekurangan sekitar %s setelah penyangga.\n\n",
			"Your budget does not cover this trip yet: the cheapest package totals %s, about %s short after the safety buffer.\n\n"),
			verifier.Rupiah(first.TotalIDR), verifier.Rupiah(first.ShortfallIDR))
	} else {
		fmt.Fprintf(&b, t("Berikut %d pilihan paket yang saya susun.\n\n", "Here are the %d packages I put together.\n\n"), len(pkgs))
	}
	for _, p := range pkgs {
		fmt.Fprintf(&b, t("%s: total %s (live %s, estimasi %s).", "%s: total %s (live %s, estimated %s)."), p.Title, verifier.Rupiah(p.TotalIDR), verifier.Rupiah(p.LiveIDR), verifier.Rupiah(p.EstimateIDR))
		if p.BudgetIDR != nil && p.Feasibility != domain.FeasibilityOverBudget {
			fmt.Fprintf(&b, t(" Sisa budget setelah penyangga %s: %s.", " Left after the %s buffer: %s."), verifier.Rupiah(p.BufferIDR), verifier.Rupiah(p.RemainingIDR()))
		}
		b.WriteString("\n\n")
	}
	if len(first.Alternatives) > 0 {
		b.WriteString(t("Pilihan agar muat:\n", "Ways to make it fit:\n"))
		for _, a := range first.Alternatives {
			b.WriteString("- " + a.Label + "\n")
		}
		b.WriteString("\n")
	}
	for _, n := range notices {
		b.WriteString(n + "\n\n")
	}
	if sandbox {
		b.WriteString(t("Catatan: harga penerbangan dan hotel saat ini berasal dari data simulasi (sandbox), bukan penawaran nyata.\n\n",
			"Note: flight and hotel prices currently come from simulated (sandbox) data, not real offers.\n\n"))
	}
	if reference.Market() == reference.MarketSaudi {
		b.WriteString(t("Harga live bisa berubah; makan, transport lokal, dan tiket masuk adalah estimasi. Aturan visa umrah sebaiknya dicek di portal resmi (Nusuk / visa.mofa.gov.sa). Mau saya ubah durasi, tanggal, atau tingkat hotelnya?",
			"Live prices can change; meals, local transport and entry fees are estimates. Please confirm Umrah visa rules on the official portals (Nusuk / visa.mofa.gov.sa). Shall I change the length, dates or hotel level?"))
	} else {
		b.WriteString(t("Harga live bisa berubah; makan, transport lokal, dan tiket masuk adalah estimasi. Aturan visa sebaiknya dicek ke situs resmi Kedutaan Jepang. Mau saya ubah durasi, tanggal, atau tingkat hotelnya?",
			"Live prices can change; meals, local transport and entry fees are estimates. Please check visa rules with the official Embassy of Japan. Shall I change the length, dates or hotel level?"))
	}
	return b.String()
}

var seasonNames = map[string][2]string{
	domain.SeasonSpring: {"musim semi", "spring"}, domain.SeasonSummer: {"musim panas", "summer"}, domain.SeasonAutumn: {"musim gugur", "autumn"},
	domain.SeasonWinter: {"musim dingin", "winter"}, domain.SeasonYearEnd: {"akhir tahun", "year end"}, domain.SeasonRamadan: {"Ramadan", "Ramadan"},
}

// windowLabel renders a date window ("musim gugur 2027", "Ramadan 2027",
// "12 March 2027").
func windowLabel(lang string, w domain.DateWindow) string {
	switch {
	case !w.From.IsZero():
		return fmt.Sprintf("%d %s %d", w.From.Day, locale.Month(lang, int(w.From.Month)), w.From.Year)
	case w.Month > 0:
		return fmt.Sprintf("%s %d", locale.Month(lang, w.Month), w.Year)
	case w.Season != "":
		n := seasonNames[w.Season]
		return fmt.Sprintf("%s %d", locale.Pick(lang, n[0], n[1]), w.Year)
	}
	return ""
}
