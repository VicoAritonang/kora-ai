// Copy of the Saudi market (Umrah, Makkah, Madinah, Jeddah), laid over the
// base dictionaries. Only what differs from the generic copy is here; the
// brand name is replaced separately (overlay.rebrand).
import type { Dict } from "./index";
import type { DeepPartial } from "./overlay";

export const saudiEn: DeepPartial<Dict> = {
  tagline: "An AI Umrah and travel planner that starts from your budget",
  placeholder: "E.g. Umrah from London for 10 nights in March, budget $3,000…",
  examples: ["I have $2,000 — what kind of Umrah can I do?", "Umrah from Jakarta in Ramadan, 9 nights, for 2", "Do I need a visa for Umrah?"],
  welcomeTitle: "Where will you fly from, and what's the budget?",
  welcomeBody:
    "Name your departure airport and a destination or budget. Rihla builds Budget, Balanced and Comfort packages — flights, hotels near the Haram, the Haramain train and ziyarah — with a per-item cost breakdown showing which prices are live and which are estimates.",
  disclaimer: "Live prices can change. Estimates are not offers. Confirm visa and Umrah rules on visa.mofa.gov.sa or the Nusuk platform.",
  canvas: {
    station: (m: number) => `${m} m to the Haram`,
    empty: "Start by naming your departure airport and a destination or budget in the chat. Rihla fills this canvas as it works.",
  },
  orb: {
    nudges: {
      hero: "Assalamu alaikum, I'm Rihla. Tell me where you fly from and your budget, and I'll plan your Umrah.",
      journeys: "Drawn to one of these journeys? I can price it from your own airport — flights, hotels near the Haram and the train included.",
      tickets: "Shall I search flights from your airport and hotels near the Haram for your dates?",
      board: "These are simulated base fares. Shall I check flights for your airport, dates and party?",
    },
    chips: {
      budget15: "$1,500 — what Umrah fits?",
      budget25: "Umrah for 2, $4,000",
      checkTickets: "Umrah in March",
      family: "Family with elderly parents",
    },
  },
  landing: {
    heroKicker: "AI travel planner · Umrah & Saudi Arabia",
    heroTitle: ["Makkah,", "Madinah,", "within your means."],
    heroBody:
      "Tell Rihla where you fly from and what you hope for. It finds flights into Jeddah and Madinah, hotels within walking distance of the Haram, the train between the holy cities and a day-by-day plan built around your worship — then three packages you can trust.",
    start: "Start planning with Rihla",
    explore: "See curated journeys",
    stats: [["170+", "departure airports"], ["3", "holy & historic cities"], ["0", "prices invented by AI"]],
    ch1Body: "Six journeys drawn from Rihla's reference costs — from a first Umrah to the last ten nights of Ramadan. Open one to read it day by day.",
    steps: [
      { title: "You tell your story", body: "“From London, $3,000, Umrah in March for 10 nights.” No forms — Rihla understands your airport, budget, dates and party from your sentence." },
      { title: "Rihla searches", body: "Flights into Jeddah and Madinah and hotels near the Haram are searched in parallel. You watch each option appear as Rihla finds it." },
      { title: "Three packages, honest numbers", body: "Budget, Balanced, Comfort — itemised, each price labelled live or estimate, including the Haramain train and ziyarah. All computed by code, never guessed by the model." },
      { title: "Rihla shows the way", body: "Rihla moves the page: it highlights the package it recommends, opens the chapter that matters and offers the next step." },
    ],
    ch3Title: "Flights landing in Jeddah and Madinah.",
    ch3Body: "Simulated base fares from the sandbox supplier. When you plan, Rihla searches from your own airport for your dates and party.",
    ch4Title: "Every dollar has a source.",
    finalTitle: "Where does your journey begin?",
    finalBody: "Rihla is ready whenever you are. Type one sentence, or pick an example.",
    footer: "Rihla — a portfolio project in web & AI engineering. Sandbox prices are simulated data.",
  },
  journey: {
    listTitle: "A journey for every intention.",
    listBody: "Each journey is a starting point. Rihla tailors it to your airport, budget, dates and companions.",
  },
  tickets: {
    body: "Base fares and hotels from Rihla's sandbox supplier — not real offers. Ask Rihla to search for your airport, dates and party, and prices are rebuilt per search.",
    askFlight: (carrier: string, from?: string) => `I'd like to fly ${carrier}${from ? ` from ${from}` : ""} for a 10-night Umrah, Makkah then Madinah. Please build the packages.`,
    askStay: (name: string, city: string, area: string) => `I'd like ${city} for 4 nights, staying in ${area} like ${name}. Please build the packages.`,
    station: (m: number) => `${m} m to the Haram`,
    note: "Sample routes from several airports, outside peak season. Your own airport and dates are priced when Rihla searches.",
  },
  stage: {
    tellKoraBody: "Rihla fills this page chapter by chapter as it works: flights, hotels, the day-by-day plan, then packages.",
    subtitles: {
      stays: "Hotel candidates — closer to the Haram is better.",
      itinerary: "Day-by-day plan around your worship, ziyarah and the season.",
    },
  },
  prompts: {
    budget25: "Two of us from Kuala Lumpur have $4,000 — what kind of Umrah can we do?",
    march: "I'm flying from London for Umrah in March, 10 nights, Makkah then Madinah. Please check flights and build the packages.",
    family: "We're 2 adults and 2 kids from Jakarta: Umrah for 9 nights in December. Please find flights and hotels near the Haram.",
    osaka5: "First Umrah, 10 nights",
    kyotoAutumn: "Last ten nights of Ramadan",
  },
  mock: {
    chat: "From London, $3,000, Umrah in March 🕋",
    chips: ["London → Jeddah", "$3,000", "March", "10 nights · assumed"],
    searching: "Searching flights & hotels…",
    flights: [["SV", "Saudia", "Direct · 6h 35m"], ["TK", "Turkish Airlines", "Via IST · 9h 40m"], ["EK", "Emirates", "Via DXB · 10h 15m"]],
    hotel: "Ajyad · ★★★★ · 180 m to the Haram",
    hotelName: "Ajyad Pearl Hotel",
    route: "LHR → JED",
    pick: "Rihla's pick",
    totals: ["$2,180", "$2,940", "$4,620"],
  },
  board: { title: "Departures · المغادرة" },
};

export const saudiId: DeepPartial<Dict> = {
  tagline: "Perencana umrah dan perjalanan AI yang mulai dari budget Anda",
  placeholder: "Contoh: Umrah dari Jakarta 9 malam bulan Maret, budget 35 juta…",
  examples: ["Punya 30 juta, umrah seperti apa yang bisa?", "Umrah dari Surabaya saat Ramadan, 9 malam, berdua", "Perlu visa apa untuk umrah?"],
  welcomeTitle: "Berangkat dari mana, dan berapa budgetnya?",
  welcomeBody:
    "Sebutkan bandara keberangkatan serta tujuan atau budget Anda. Rihla menyusun paket Hemat, Seimbang, dan Nyaman — penerbangan, hotel dekat Haram, kereta Haramain, dan ziarah — dengan rincian biaya per item.",
  disclaimer: "Harga live bisa berubah. Estimasi bukan penawaran. Pastikan aturan visa dan umrah di visa.mofa.gov.sa atau Nusuk.",
  canvas: {
    station: (m: number) => `${m} m ke Haram`,
    empty: "Mulai dengan menyebut bandara keberangkatan serta tujuan atau budget di kolom chat. Rihla mengisi kanvas ini sambil bekerja.",
  },
  orb: {
    nudges: {
      hero: "Assalamu'alaikum, saya Rihla. Sebutkan bandara keberangkatan dan budget-mu, nanti saya susunkan umrahnya.",
      journeys: "Tertarik salah satu perjalanan ini? Saya bisa hitung biayanya dari bandaramu — lengkap dengan tiket, hotel dekat Haram, dan kereta.",
      tickets: "Mau saya carikan tiket dari bandaramu dan hotel dekat Haram untuk tanggalmu?",
    },
    chips: {
      budget15: "Punya 25 juta, umrah apa?",
      budget25: "Umrah berdua 60 juta",
      checkTickets: "Umrah bulan Maret",
      family: "Keluarga dengan orang tua",
    },
  },
  landing: {
    heroKicker: "Perencana perjalanan AI · Umrah & Arab Saudi",
    heroTitle: ["Makkah,", "Madinah,", "sesuai kemampuanmu."],
    heroBody:
      "Ceritakan dari mana kamu berangkat dan apa yang kamu harapkan. Rihla mencari penerbangan ke Jeddah dan Madinah, hotel dalam jarak jalan kaki ke Haram, kereta antar kota suci, dan rencana harian yang disusun di sekitar ibadahmu — lalu tiga paket yang bisa kamu percaya.",
    start: "Mulai merencanakan dengan Rihla",
    explore: "Lihat perjalanan pilihan",
    stats: [["170+", "bandara keberangkatan"], ["3", "kota suci & bersejarah"], ["0", "harga dikarang AI"]],
    ch1Body: "Enam perjalanan yang disusun dari acuan biaya Rihla — dari umrah pertama hingga sepuluh malam terakhir Ramadan.",
    steps: [
      { title: "Kamu bercerita", body: "“Dari Jakarta, 35 juta, umrah bulan Maret 9 malam.” Tanpa formulir — Rihla memahami bandara, budget, tanggal, dan rombonganmu dari kalimatmu." },
      { title: "Rihla menjelajah", body: "Penerbangan ke Jeddah dan Madinah serta hotel dekat Haram dicari paralel. Kamu melihat setiap opsi muncul saat Rihla menemukannya." },
      { title: "Tiga paket, angka jujur", body: "Hemat, Seimbang, Nyaman — dirinci per item, termasuk kereta Haramain dan ziarah, dengan label harga live atau estimasi. Semua dihitung kode, bukan ditebak model." },
      { title: "Rihla menunjukkan jalannya", body: "Rihla menggerakkan halaman: menyorot paket yang ia sarankan, membuka bab yang relevan, dan menawarkan langkah berikutnya." },
    ],
    ch3Title: "Penerbangan yang mendarat di Jeddah dan Madinah.",
    ch3Body: "Harga dasar simulasi dari supplier sandbox. Saat kamu merencanakan, Rihla mencari dari bandaramu untuk tanggal dan rombonganmu.",
    ch4Title: "Setiap dolar punya asal-usul.",
    finalTitle: "Dari mana perjalananmu dimulai?",
    footer: "Rihla — proyek portofolio web & AI engineering. Harga sandbox adalah data simulasi.",
  },
  journey: {
    listTitle: "Perjalanan untuk setiap niat.",
    listBody: "Setiap perjalanan adalah titik awal. Rihla menyesuaikannya dengan bandara, budget, tanggal, dan rombonganmu.",
  },
  tickets: {
    body: "Harga dasar dan hotel dari supplier sandbox Rihla — bukan penawaran nyata. Minta Rihla mencari dari bandaramu, maka harganya disusun ulang per pencarian.",
    askFlight: (carrier: string, from?: string) => `Saya mau naik ${carrier}${from ? ` dari ${from}` : ""} untuk umrah 10 malam, Makkah lalu Madinah. Tolong susun paketnya.`,
    askStay: (name: string, city: string, area: string) => `Saya mau ke ${city} 4 malam dan menginap di area ${area} seperti ${name}. Tolong susun paketnya.`,
    station: (m: number) => `${m} m ke Haram`,
    note: "Rute contoh dari beberapa bandara, di luar musim ramai. Bandara dan tanggalmu dihitung saat Rihla mencari.",
  },
  stage: {
    subtitles: {
      stays: "Penginapan kandidat — makin dekat ke Haram makin baik.",
      itinerary: "Rencana harian di sekitar ibadah, ziarah, dan musimnya.",
    },
  },
  prompts: {
    budget25: "Kami berdua dari Jakarta, punya budget 60 juta, umrah seperti apa yang bisa?",
    march: "Saya dari Jakarta mau umrah bulan Maret 9 malam, Makkah lalu Madinah. Tolong cek tiket dan susun paketnya.",
    family: "Kami 2 dewasa 2 anak dari Surabaya, umrah 9 malam bulan Desember. Tolong carikan tiket dan hotel dekat Haram.",
    osaka5: "Umrah pertama, 10 malam",
    kyotoAutumn: "10 malam terakhir Ramadan",
  },
  mock: {
    chat: "Dari Jakarta, 35 juta, umrah bulan Maret 🕋",
    chips: ["Jakarta → Jeddah", "Rp 35 jt", "Maret", "9 malam · asumsi"],
    flights: [["GA", "Garuda Indonesia", "Langsung · 9j 35m"], ["SV", "Saudia", "Langsung · 9j 40m"], ["EK", "Emirates", "Transit DXB · 13j"]],
    hotel: "Ajyad · ★★★★ · 180 m ke Haram",
    hotelName: "Ajyad Pearl Hotel",
    route: "CGK → JED",
    pick: "Saran Rihla",
    totals: ["$2.180", "$2.940", "$4.620"],
  },
  board: { title: "Keberangkatan · المغادرة" },
};
