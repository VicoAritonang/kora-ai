// The prologue: a journey told before it is booked. Rihla speaks to the
// traveller in the second person, over real photographs and footage; the
// traveller's choices fill the trip draft. Places' own words (summary, story,
// tip) and every number come from the explore profile at build time
// (build.ts); what is written here is the thread between them.
//
// Flow: intro → (Makkah via Jeddah | Madinah by air) → Haramain train →
// the other city → who/how long/pace → the draft, read back.
// "@leave-MAK"/"@leave-MED"/"@train-next" are resolved by the player from
// the draft (which city came first).
import type { Scene } from "./types";

export const PROLOGUE: Scene[] = [
  {
    id: "intro",
    city: "HJZ",
    time: "dusk",
    kicker: { en: "Niyvaru · a journey before the journey", id: "Niyvaru · perjalanan sebelum perjalanan" },
    title: { en: "Makkah and Madinah, as you will see them", id: "Makkah dan Madinah, seperti yang akan Anda lihat" },
    shots: [{ still: "kaaba-night-wide", move: "in" }, { still: "med-dusk", move: "out" }],
    lines: [
      { who: "rihla", text: { en: "Assalamu'alaikum. I'm Rihla. Before you book anything, walk with me for a few minutes.", id: "Assalamu'alaikum. Saya Rihla. Sebelum memesan apa pun, berjalanlah bersama saya beberapa menit." } },
      { who: "rihla", text: { en: "Every picture here is a real photograph or recording from the two Holy Mosques, with the name of the person who took it.", id: "Setiap gambar di sini adalah foto atau rekaman asli dari dua Masjid Suci, lengkap dengan nama orang yang mengambilnya." } },
      { who: "rihla", shot: 1, text: { en: "What you choose along the way fills your plan on the side. At the end, Niyvaru prices it item by item — no number is made up.", id: "Pilihan Anda di sepanjang jalan mengisi rencana di samping. Di akhir, Niyvaru menghitungnya per item — tidak ada angka yang dikarang." } },
      { who: "rihla", text: { en: "So, where does your heart want to go first?", id: "Jadi, ke mana hati Anda ingin pergi lebih dulu?" } },
    ],
    choices: [
      { id: "mak", label: { en: "Makkah first", id: "Makkah dulu" }, hint: { en: "Umrah right after landing in Jeddah", id: "Umrah langsung setelah mendarat di Jeddah" }, set: { first: "MAK" }, go: "mak-arrive" },
      { id: "med", label: { en: "Madinah first", id: "Madinah dulu" }, hint: { en: "Ziyarah first; ihram later at Dhul Hulayfah", id: "Ziarah dulu; ihram nanti di Dzulhulaifah" }, set: { first: "MED" }, go: "med-arrive" },
    ],
  },

  // ------------------------------------------------------------ Makkah --
  {
    id: "mak-arrive",
    city: "HJZ",
    time: "day",
    kicker: { en: "Jeddah · the Hajj Terminal", id: "Jeddah · Terminal Haji" },
    title: { en: "Labbayk", id: "Labbaik" },
    place: "jed-airport",
    tell: ["tip"],
    path: "jed-makkah",
    shots: [{ still: "jed-terminal", move: "left" }],
    lines: [
      { who: "rihla", text: { en: "You are already in ihram: two white cloths, or your plainest clothes, put on before the plane crossed the miqat.", id: "Anda sudah berihram: dua helai kain putih, atau pakaian Anda yang paling sederhana, dikenakan sebelum pesawat melintasi miqat." } },
      { who: "rihla", text: { en: "Under the white tent roofs of the Hajj Terminal the air is warm and dry. The talbiyah comes back to your lips without trying.", id: "Di bawah atap tenda putih Terminal Haji, udara hangat dan kering. Talbiyah kembali ke bibir tanpa perlu diingat." } },
      { who: "you", text: { en: "Labbayk Allahumma labbayk…", id: "Labbaik Allahumma labbaik…" } },
    ],
    atmosphere: ["heat"],
  },
  {
    id: "mak-first-sight",
    city: "MAK",
    time: "night",
    kicker: { en: "Makkah · Masjid al-Haram", id: "Makkah · Masjidil Haram" },
    title: { en: "The first sight", id: "Pandangan pertama" },
    place: "kaaba",
    shots: [{ footage: "kaaba-night" }, { still: "kaaba-night", move: "in" }],
    lines: [
      { who: "rihla", text: { en: "Walk in with your right foot, eyes low, past the columns and the cool marble.", id: "Masuklah dengan kaki kanan, pandangan merunduk, melewati tiang-tiang dan marmer yang sejuk." } },
      { who: "rihla", text: { en: "Then lift your eyes. Many say this is the moment they had imagined for years — and it is still larger than they imagined.", id: "Lalu angkat pandangan Anda. Banyak yang bilang inilah saat yang mereka bayangkan bertahun-tahun — dan ternyata tetap lebih besar dari bayangan itu." } },
      { who: "rihla", shot: 1, text: { en: "Pray for what you came for. This is a moment travellers remember for the rest of their lives.", id: "Berdoalah untuk apa yang Anda bawa dari rumah. Inilah saat yang dikenang orang seumur hidupnya." } },
    ],
    atmosphere: ["lamps"],
    ambience: "MAK",
  },
  {
    id: "mak-tawaf",
    city: "MAK",
    time: "night",
    kicker: { en: "Makkah · the mataf", id: "Makkah · mataf" },
    title: { en: "Seven circuits", id: "Tujuh putaran" },
    place: "kaaba",
    tell: ["tip"],
    shots: [{ still: "kaaba-crowd", move: "right" }, { still: "kaaba-door", move: "in" }],
    lines: [
      { who: "rihla", text: { en: "Tawaf begins at the corner of the Black Stone: seven circuits, the Kaaba on your left, moving with everyone else.", id: "Tawaf dimulai dari sudut Hajar Aswad: tujuh putaran, Ka'bah di sebelah kiri, bergerak bersama semua orang." } },
      { who: "rihla", shot: 1, text: { en: "Late at night the mataf breathes; it is the time many families choose for parents who walk slowly.", id: "Larut malam, mataf terasa lebih lapang; saat itulah banyak keluarga membawa orang tua yang berjalan pelan." } },
    ],
    ambience: "MAK",
  },
  {
    id: "mak-sai",
    city: "MAK",
    time: "night",
    kicker: { en: "Makkah · the Mas'a", id: "Makkah · Mas'a" },
    title: { en: "Between Safa and Marwa", id: "Antara Safa dan Marwa" },
    place: "safa",
    tell: ["tip"],
    path: "masa",
    shots: [{ still: "masa", move: "in" }, { still: "safa", move: "up" }],
    lines: [
      { who: "rihla", text: { en: "Sa'i retraces Hajar's search for water: seven lengths between the two hills, now inside a long cool hall.", id: "Sa'i menapaktilasi Hajar mencari air: tujuh kali antara dua bukit, kini di dalam lorong panjang yang sejuk." } },
      { who: "rihla", shot: 1, text: { en: "Men hurry between the green lights. Wheelchair lanes run on their own floor.", id: "Laki-laki berlari kecil di antara lampu hijau. Jalur kursi roda punya lantainya sendiri." } },
    ],
    ambience: "MAK",
  },
  {
    id: "mak-hotel",
    city: "MAK",
    time: "day",
    kicker: { en: "Makkah · where you sleep", id: "Makkah · tempat Anda menginap" },
    title: { en: "How close to the Haram?", id: "Seberapa dekat ke Haram?" },
    place: "clock-tower",
    tell: ["tip"],
    hotels: "MAK",
    shots: [{ still: "clock", move: "up" }, { still: "clock-marwa", move: "in" }],
    lines: [
      { who: "rihla", text: { en: "This is the choice that shapes an Umrah package most: how many steps between your bed and the mosque.", id: "Inilah pilihan yang paling menentukan paket umrah: berapa langkah antara tempat tidur Anda dan masjid." } },
      { who: "rihla", shot: 1, text: { en: "Here are real hotels from the map, measured to the mosque's own outline. Pick the kind of stay you want; the planner checks rooms and prices.", id: "Ini hotel-hotel asli dari peta, jaraknya diukur ke garis luar masjid. Pilih jenis menginap yang Anda mau; planner yang mengecek kamar dan harganya." } },
    ],
  },
  {
    id: "mak-nour",
    city: "MAK",
    time: "dawn",
    kicker: { en: "Makkah · before sunrise", id: "Makkah · sebelum matahari terbit" },
    title: { en: "The Mountain of Light", id: "Jabal Nur" },
    place: "jabal-nour",
    tell: ["story","tip"],
    shots: [{ still: "jabal-nour", move: "up" }, { still: "hira-cave", move: "in" }],
    lines: [{ who: "rihla", text: { en: "Many climb after Fajr, while the rock is still cool.", id: "Banyak yang mendaki selepas Subuh, selagi batunya masih sejuk." } }],
    atmosphere: ["haze"],
  },
  {
    id: "mak-maghrib",
    city: "MAK",
    time: "dusk",
    kicker: { en: "Makkah · Maghrib", id: "Makkah · Magrib" },
    title: { en: "When the adhan comes", id: "Saat azan berkumandang" },
    place: "haram",
    shots: [{ footage: "maghrib-adhan" }, { still: "dua", move: "in" }],
    lines: [
      { who: "rihla", text: { en: "Before Maghrib the courtyards fill. People spread their mats, share dates and Zamzam, and wait.", id: "Menjelang Magrib, pelataran penuh. Orang menggelar sajadah, berbagi kurma dan Zamzam, lalu menunggu." } },
      { who: "rihla", shot: 1, text: { en: "Then a single voice, and a million people stand.", id: "Lalu satu suara, dan sejuta orang berdiri." } },
    ],
    atmosphere: ["birds"],
  },
  {
    id: "mak-ziyarah",
    city: "MAK",
    time: "day",
    kicker: { en: "Makkah · ziyarah", id: "Makkah · ziarah" },
    title: { en: "Where the Hajj happens", id: "Tempat haji berlangsung" },
    place: "arafat",
    tell: ["story"],
    shots: [{ still: "arafat", move: "left" }, { still: "mina", move: "right" }],
    lines: [
      { who: "rihla", text: { en: "Outside Hajj season, a morning bus tour takes you through Mina, Muzdalifah and Arafat while the plains are quiet.", id: "Di luar musim haji, tur bus pagi membawa Anda melewati Mina, Muzdalifah, dan Arafah saat padang-padangnya sepi." } },
      { who: "rihla", shot: 1, text: { en: "Mina's white tents stand empty for most of the year, waiting for five days.", id: "Tenda-tenda putih Mina berdiri kosong hampir sepanjang tahun, menunggu lima hari itu." } },
    ],
    next: "@leave-MAK",
    atmosphere: ["heat"],
  },

  // --------------------------------------------------------- the train --
  {
    id: "train",
    city: "HJZ",
    time: "day",
    kicker: { en: "Haramain High Speed Railway", id: "Kereta cepat Haramain" },
    title: { en: "Across the Hijaz", id: "Melintasi Hijaz" },
    path: "haramain",
    shots: [{ still: "station-platform", move: "left" }, { still: "station-hall", move: "up" }],
    lines: [
      { who: "rihla", text: { en: "The train leaves on time. Outside, black lava fields and pale sand run to the mountains.", id: "Kereta berangkat tepat waktu. Di luar, padang lava hitam dan pasir pucat membentang sampai ke pegunungan." } },
      { who: "rihla", shot: 1, text: { en: "If Makkah comes next, you put on ihram before boarding: the train passes the miqat with no stop to change.", id: "Bila Makkah berikutnya, kenakan ihram sebelum naik: kereta melewati miqat tanpa berhenti untuk berganti pakaian." } },
    ],
    next: "@train-next",
  },

  // ----------------------------------------------------------- Madinah --
  {
    id: "med-arrive",
    city: "MED",
    time: "dusk",
    kicker: { en: "Madinah · arrival", id: "Madinah · tiba" },
    title: { en: "The city of the Prophet ﷺ", id: "Kota Nabi ﷺ" },
    place: "airport-med",
    shots: [{ still: "med-dusk", move: "in" }],
    lines: [
      { who: "rihla", text: { en: "Madinah is gentler than Makkah. People say it in a lower voice; the streets around the mosque feel like a neighbourhood.", id: "Madinah lebih lembut dari Makkah. Orang membicarakannya dengan suara lebih pelan; jalan-jalan di sekitar masjid terasa seperti kampung sendiri." } },
    ],
    next: "med-salam",
    ambience: "MED",
  },
  {
    id: "med-arrive-train",
    city: "MED",
    time: "dusk",
    kicker: { en: "Madinah · the station", id: "Madinah · stasiun" },
    title: { en: "The city of the Prophet ﷺ", id: "Kota Nabi ﷺ" },
    place: "station-med",
    shots: [{ still: "station-med", move: "in" }, { still: "med-dusk", move: "in" }],
    lines: [
      { who: "rihla", text: { en: "From the station a taxi takes you to the centre as the minarets light up.", id: "Dari stasiun, taksi membawa Anda ke pusat kota saat menara-menara mulai menyala." } },
      { who: "rihla", shot: 1, text: { en: "Madinah is gentler than Makkah. People say it in a lower voice; the streets around the mosque feel like a neighbourhood.", id: "Madinah lebih lembut dari Makkah. Orang membicarakannya dengan suara lebih pelan; jalan-jalan di sekitar masjid terasa seperti kampung sendiri." } },
    ],
    next: "med-salam",
    ambience: "MED",
  },
  {
    id: "med-salam",
    city: "MED",
    time: "dusk",
    kicker: { en: "Madinah · Bab al-Salam", id: "Madinah · Bab al-Salam" },
    title: { en: "Salam", id: "Salam" },
    place: "green-dome",
    tell: ["tip"],
    shots: [{ still: "med-gate", move: "in" }, { still: "med-dome", move: "up" }],
    lines: [
      { who: "rihla", text: { en: "The salam visit begins at Bab al-Salam, in a slow line along the qiblah wall.", id: "Ziarah salam dimulai dari Bab al-Salam, dalam antrean pelan menyusuri dinding kiblat." } },
      { who: "rihla", shot: 1, text: { en: "Above you, the Green Dome. You greet the Prophet ﷺ, then Abu Bakr and Umar, and keep walking.", id: "Di atas Anda, Kubah Hijau. Anda mengucap salam kepada Nabi ﷺ, lalu Abu Bakar dan Umar, dan terus melangkah." } },
    ],
    ambience: "MED",
  },
  {
    id: "med-dawn",
    city: "MED",
    time: "dawn",
    kicker: { en: "Madinah · after Fajr", id: "Madinah · selepas Subuh" },
    title: { en: "The umbrellas open", id: "Payung-payung terbuka" },
    place: "nabawi",
    shots: [{ still: "med-piazza", move: "in" }, { still: "med-umbrellas", move: "out" }],
    lines: [
      { who: "rihla", text: { en: "As the sun rises, the great umbrellas over the courtyard unfold together and the marble stays in shade.", id: "Saat matahari naik, payung-payung raksasa di pelataran mengembang bersamaan dan marmer tetap teduh." } },
      { who: "rihla", shot: 1, text: { en: "Pigeons, sweepers, a child running ahead of his father. It is the quietest hour in the city.", id: "Burung merpati, petugas kebersihan, seorang anak berlari mendahului ayahnya. Inilah jam paling tenang di kota ini." } },
    ],
    atmosphere: ["dust", "birds"],
    ambience: "MED",
  },
  {
    id: "med-rawdah",
    city: "MED",
    time: "day",
    kicker: { en: "Madinah · the Rawdah", id: "Madinah · Raudhah" },
    title: { en: "A garden of Paradise", id: "Taman surga" },
    place: "rawdah",
    tell: ["story"],
    shots: [{ still: "med-dome-wide", move: "in" }, { still: "med-prayer", move: "up" }],
    lines: [
      { who: "rihla", text: { en: "Entry to the Rawdah is by a time slot booked in the Nusuk app. Your planner can leave room for it in the day.", id: "Masuk Raudhah memakai jadwal yang dipesan di aplikasi Nusuk. Planner bisa menyisakan waktunya di jadwal harian Anda." } },
    ],
    ambience: "MED",
  },
  {
    id: "med-hotel",
    city: "MED",
    time: "day",
    kicker: { en: "Madinah · where you sleep", id: "Madinah · tempat Anda menginap" },
    title: { en: "Which gate is yours?", id: "Gerbang mana yang Anda pilih?" },
    place: "nabawi",
    hotels: "MED",
    shots: [{ still: "med-arcade", move: "left" }],
    lines: [
      { who: "rihla", text: { en: "In Madinah most good hotels sit on the courtyard's edge. The question is which side, and how far for each prayer, five times a day.", id: "Di Madinah, banyak hotel yang baik berdiri di tepi pelataran. Pertanyaannya: sisi yang mana, dan sejauh apa untuk lima kali salat sehari." } },
    ],
    ambience: "MED",
  },
  {
    id: "med-quba",
    city: "MED",
    time: "day",
    kicker: { en: "Madinah · Saturday morning", id: "Madinah · Sabtu pagi" },
    title: { en: "The walk to Quba", id: "Berjalan ke Quba" },
    place: "quba",
    tell: ["story","tip"],
    path: "quba-walk",
    shots: [{ still: "quba-far", move: "in" }, { still: "quba", move: "up" }],
    lines: [{ who: "rihla", text: { en: "A wide pedestrian path runs from the Prophet's Mosque to Quba, lined with palms and cafés.", id: "Jalur pejalan kaki yang lebar membentang dari Masjid Nabawi ke Quba, diapit pohon kurma dan kafe." } }],
    atmosphere: ["heat"],
  },
  {
    id: "med-uhud",
    city: "MED",
    time: "day",
    kicker: { en: "Madinah · Uhud", id: "Madinah · Uhud" },
    title: { en: "The red mountain", id: "Gunung merah" },
    place: "uhud",
    tell: ["summary","tip"],
    walk: "uhud-walk",
    shots: [{ still: "uhud", move: "left" }, { still: "uhud-plain", move: "in" }],
    lines: [{ who: "rihla", text: { en: "Stand at the foot of the archers' hill and the story of the battle becomes a place.", id: "Berdirilah di kaki bukit pemanah, dan kisah perang itu menjadi sebuah tempat." } }],
    ambience: "UHUD",
  },
  {
    id: "med-night",
    city: "MED",
    time: "night",
    kicker: { en: "Madinah · after Isha", id: "Madinah · selepas Isya" },
    title: { en: "Under the lamps", id: "Di bawah lampu-lampu" },
    place: "nabawi",
    walk: "nabawi-walk",
    shots: [{ still: "med-night", move: "in" }, { still: "med-night-piazza", move: "left" }],
    lines: [
      { who: "rihla", text: { en: "At night the umbrellas fold and the courtyard becomes a sky of lamps. Families sit on the marble long after Isha.", id: "Di malam hari payung-payung terlipat dan pelataran berubah menjadi langit lampu. Keluarga duduk di marmer lama setelah Isya." } },
    ],
    next: "@leave-MED",
    atmosphere: ["lamps"],
    ambience: "MED",
  },

  // ------------------------------------------------------ the details --
  {
    id: "details",
    city: "HJZ",
    time: "dusk",
    kicker: { en: "Your journey", id: "Perjalanan Anda" },
    title: { en: "Who is coming with you?", id: "Siapa yang ikut?" },
    shots: [{ still: "kaaba-tower", move: "out" }],
    lines: [{ who: "rihla", text: { en: "A few last things, so the plan fits the people in it.", id: "Beberapa hal terakhir, agar rencananya pas dengan orang-orangnya." } }],
    choices: [
      { id: "solo", label: { en: "Just me", id: "Saya sendiri" }, set: { party: "solo" } },
      { id: "couple", label: { en: "The two of us", id: "Berdua" }, set: { party: "couple" } },
      { id: "family", label: { en: "Family with children", id: "Keluarga dengan anak" }, set: { party: "family" } },
      { id: "parents", label: { en: "With my parents", id: "Bersama orang tua" }, hint: { en: "Fewer steps, more rest", id: "Lebih sedikit langkah, lebih banyak istirahat" }, set: { party: "parents" } },
    ],
  },
  {
    id: "length",
    city: "HJZ",
    time: "dusk",
    kicker: { en: "Your journey", id: "Perjalanan Anda" },
    title: { en: "How long can you stay?", id: "Berapa lama Anda bisa tinggal?" },
    shots: [{ still: "med-dome-wide", move: "in" }],
    lines: [{ who: "rihla", text: { en: "Most first Umrahs spend a little more time in Makkah than in Madinah.", id: "Umrah pertama biasanya sedikit lebih lama di Makkah daripada di Madinah." } }],
    choices: [
      { id: "7", label: { en: "7 nights", id: "7 malam" }, hint: { en: "4 Makkah · 3 Madinah", id: "4 Makkah · 3 Madinah" }, set: { nightsMak: 4, nightsMed: 3 } },
      { id: "10", label: { en: "10 nights", id: "10 malam" }, hint: { en: "6 Makkah · 4 Madinah", id: "6 Makkah · 4 Madinah" }, set: { nightsMak: 6, nightsMed: 4 } },
      { id: "14", label: { en: "14 nights", id: "14 malam" }, hint: { en: "8 Makkah · 6 Madinah", id: "8 Makkah · 6 Madinah" }, set: { nightsMak: 8, nightsMed: 6 } },
    ],
  },
  {
    id: "pace",
    city: "HJZ",
    time: "night",
    kicker: { en: "Your journey", id: "Perjalanan Anda" },
    title: { en: "What kind of days?", id: "Hari-hari seperti apa?" },
    shots: [{ still: "haram-night", move: "in" }],
    lines: [{ who: "rihla", text: { en: "Some come to stay in the mosque from Fajr to Isha. Others want to see every place they have read about.", id: "Ada yang datang untuk berdiam di masjid dari Subuh sampai Isya. Ada yang ingin melihat setiap tempat yang pernah mereka baca." } }],
    choices: [
      { id: "calm", label: { en: "Unhurried", id: "Tenang" }, hint: { en: "Mostly prayer, a few visits", id: "Lebih banyak ibadah, sedikit ziarah" }, set: { pace: "calm" } },
      { id: "full", label: { en: "Full days", id: "Padat" }, hint: { en: "Ziyarah most mornings", id: "Ziarah hampir setiap pagi" }, set: { pace: "full" } },
    ],
  },
  {
    id: "end",
    city: "HJZ",
    time: "night",
    kicker: { en: "Your plan, in one sentence", id: "Rencana Anda, dalam satu kalimat" },
    title: { en: "Shall we price it?", id: "Kita hitung sekarang?" },
    shots: [{ still: "kaaba-night-wide", move: "in" }],
    lines: [{ who: "rihla", text: { en: "Here is what you chose. Rihla will look for flights, hotels and the train, and build three packages with every cost shown.", id: "Inilah yang Anda pilih. Rihla akan mencari penerbangan, hotel, dan kereta, lalu menyusun tiga paket dengan setiap biaya terlihat." } }],
    end: true,
  },
];

/** The player's jumps that depend on which city came first. */
export function resolveNext(next: string, first: "MAK" | "MED" | null): string {
  const f = first ?? "MAK";
  if (next === "@leave-MAK") return f === "MAK" ? "train" : "details";
  if (next === "@leave-MED") return f === "MED" ? "train" : "details";
  if (next === "@train-next") return f === "MED" ? "mak-first-sight" : "med-arrive-train";
  return next;
}
