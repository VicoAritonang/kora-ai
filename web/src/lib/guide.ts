// The Umrah guide: editorial content for the landing chapter and /guide.
// It describes the common practice as the persona pack does (persona/rihla/
// sources/10-umrah-rites.md); detailed rulings are left to scholars. No
// prices here. English is the source text, Indonesian follows the same shape.

export type GuideStep = { n: number; arabic: string; name: string; title: string; body: string; points: string[] };
export type Dua = { when: string; arabic: string; latin: string; meaning: string };
export type Miqat = { name: string; place: string; who: string };
export type Guide = {
  kicker: string;
  title: string;
  intro: string;
  stepsTitle: string;
  steps: GuideStep[];
  duasTitle: string;
  duas: Dua[];
  miqatTitle: string;
  miqatBody: string;
  miqats: Miqat[];
  seasonsTitle: string;
  seasons: { name: string; when: string; note: string }[];
  packTitle: string;
  pack: string[];
  etiquetteTitle: string;
  etiquette: string[];
  disclaimer: string;
  ctaTitle: string;
  ctaBody: string;
  ctaPrompt: string;
  ctaButton: string;
  readGuide: string;
  chapterKicker: string;
  chapterTitle: string;
  chapterBody: string;
};

const ARABIC = {
  ihram: "الإحرام",
  tawaf: "الطواف",
  sai: "السعي",
  halq: "الحلق والتقصير",
  talbiyah: "لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ، لَبَّيْكَ لَا شَرِيكَ لَكَ لَبَّيْكَ، إِنَّ الْحَمْدَ وَالنِّعْمَةَ لَكَ وَالْمُلْكَ، لَا شَرِيكَ لَكَ",
  takbir: "بِسْمِ اللَّهِ، وَاللَّهُ أَكْبَرُ",
  rabbana: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
  safa: "إِنَّ الصَّفَا وَالْمَرْوَةَ مِنْ شَعَائِرِ اللَّهِ",
};

export const TALBIYAH = ARABIC.talbiyah;

const en: Guide = {
  kicker: "Umrah guide",
  title: "The Umrah, step by step.",
  intro: "Four acts, a few hours, a lifetime of meaning. This is the common practice most pilgrims learn; for detailed rulings, ask a scholar you trust.",
  stepsTitle: "The four steps",
  steps: [
    {
      n: 1, arabic: ARABIC.ihram, name: "Ihram", title: "Enter the state of Ihram at the miqat",
      body: "Bathe, wear the Ihram, make your intention and begin the talbiyah before your plane crosses the miqat. Jeddah lies inside the boundary, so don't wait until you land.",
      points: ["Men: two plain white sheets and sandals that show the ankle", "Women: ordinary modest clothing; face and hands uncovered", "Avoid perfume, cutting hair or nails until the Umrah is complete"],
    },
    {
      n: 2, arabic: ARABIC.tawaf, name: "Tawaf", title: "Seven circuits around the Kaaba",
      body: "Start at the corner of the Black Stone, keep the Kaaba on your left, and walk seven circuits. Then pray two rak'ahs behind Maqam Ibrahim and drink Zamzam.",
      points: ["Men uncover the right shoulder and walk briskly in the first three circuits, if possible", "Upper floors are longer but calmer; golf carts run for the elderly", "Calmest after midnight and mid-morning"],
    },
    {
      n: 3, arabic: ARABIC.sai, name: "Sa'i", title: "Seven trips between Safa and Marwa",
      body: "Begin at Safa and end at Marwa, remembering Hajar's search for water. About 3.2 km in air-conditioned halls, with wheelchair lanes in the middle.",
      points: ["Safa → Marwa is one, Marwa → Safa is two", "Men jog lightly between the green lights", "Allow 45 to 75 minutes"],
    },
    {
      n: 4, arabic: ARABIC.halq, name: "Halq or taqsir", title: "Shave or shorten the hair",
      body: "Men shave the head or shorten the hair all over; women cut a fingertip's length. With this, the Umrah is complete and Ihram ends.",
      points: ["Barbers wait at the Marwa exits", "Then rest — you've earned it"],
    },
  ],
  duasTitle: "Words for the journey",
  duas: [
    { when: "From the miqat until tawaf begins", arabic: ARABIC.talbiyah, latin: "Labbayk Allahumma labbayk, labbayk la sharika laka labbayk, innal-hamda wan-ni'mata laka wal-mulk, la sharika lak.", meaning: "Here I am, O Allah, here I am. Here I am, You have no partner, here I am. All praise and blessings are Yours, and the dominion. You have no partner." },
    { when: "Facing the Black Stone at each circuit", arabic: ARABIC.takbir, latin: "Bismillah, wallahu akbar.", meaning: "In the name of Allah, and Allah is the Greatest." },
    { when: "Between the Yemeni corner and the Black Stone", arabic: ARABIC.rabbana, latin: "Rabbana atina fid-dunya hasanah, wa fil-akhirati hasanah, wa qina 'adhaban-nar.", meaning: "Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire. (Quran 2:201)" },
    { when: "On reaching Safa", arabic: ARABIC.safa, latin: "Innas-Safa wal-Marwata min sha'a'irillah.", meaning: "Indeed, Safa and Marwa are among the symbols of Allah. (Quran 2:158)" },
  ],
  miqatTitle: "Where is my miqat?",
  miqatBody: "Flying in, you cross one of these boundaries before Jeddah; the crew usually announces it 20 to 30 minutes ahead. Coming from Madinah, use Dhul Hulayfah.",
  miqats: [
    { name: "Dhul Hulayfah", place: "Abyar Ali, near Madinah", who: "Pilgrims travelling from Madinah to Makkah" },
    { name: "Al-Juhfah", place: "Near Rabigh", who: "From the north-west: Egypt, the Levant, North Africa, Europe, the Americas" },
    { name: "Qarn al-Manazil", place: "As-Sayl al-Kabir, on the Taif road", who: "From the east: the Gulf and Najd; many flights from Asia" },
    { name: "Yalamlam", place: "As-Sa'diyyah, south of Makkah", who: "From the south: Yemen, and many routes from South and South-East Asia" },
    { name: "Dhat Irq", place: "North-east of Makkah", who: "From Iraq and Iran" },
  ],
  seasonsTitle: "Choosing your season",
  seasons: [
    { name: "Ramadan", when: "≈ 8 Feb – 9 Mar 2027", note: "Immense reward and immense crowds; Makkah hotels roughly double, the last ten nights more. Dates depend on the moon." },
    { name: "Hajj pause", when: "≈ late Apr – late May 2027", note: "Umrah for travellers from abroad pauses around Hajj. Check the official announcement." },
    { name: "Winter", when: "December – February", note: "Pleasant days, cool Madinah nights; school holidays push prices up late December." },
    { name: "Summer", when: "June – September", note: "40–45 °C afternoons; walk at night, rest by day. Often the best value." },
  ],
  packTitle: "Pack light, pack right",
  pack: ["Ihram (two sets for men) and a pocket belt", "Unscented soap, shampoo and deodorant", "Broken-in sandals and a shoe bag", "Refillable bottle, umbrella, electrolytes", "Passport, visa, vaccination certificate — also on your phone", "Nusuk app with your Rawdah permit"],
  etiquetteTitle: "Adab in the holy mosques",
  etiquette: ["Lower your voice and never push", "Give way to the elderly and to wheelchairs", "Keep photos for later; don't film worshippers", "Agree a numbered gate as your meeting point", "Drink Zamzam often in the heat"],
  disclaimer: "General guidance describing common practice. For rulings and differences between schools of thought, ask a scholar you trust. Confirm visa and health rules on official sources.",
  ctaTitle: "Ready when you are.",
  ctaBody: "Tell Rihla where you fly from and when — it plans the flights, the hotels near the Haram, the train to Madinah and the ziyarah.",
  ctaPrompt: "I'd like to plan my Umrah: Makkah first, then Madinah, about 10 nights. Please build the packages.",
  ctaButton: "Plan my Umrah",
  readGuide: "Read the full Umrah guide",
  chapterKicker: "Before you plan",
  chapterTitle: "The Umrah in four steps.",
  chapterBody: "Rihla plans the journey around the worship — arrival timed for your Umrah, hotels close to the Haram, quiet hours for tawaf.",
};

const id: Guide = {
  kicker: "Panduan umrah",
  title: "Umrah, langkah demi langkah.",
  intro: "Empat amalan, beberapa jam, makna seumur hidup. Ini praktik umum yang dipelajari kebanyakan jamaah; untuk hukum yang rinci, tanyakan kepada ustaz yang Anda percaya.",
  stepsTitle: "Empat langkah",
  steps: [
    {
      n: 1, arabic: ARABIC.ihram, name: "Ihram", title: "Berihram di miqat",
      body: "Mandi, kenakan pakaian ihram, berniat, dan mulai talbiyah sebelum pesawat melewati miqat. Jeddah berada di dalam batas miqat, jadi jangan menunggu sampai mendarat.",
      points: ["Pria: dua kain putih tanpa jahitan dan sandal yang memperlihatkan mata kaki", "Wanita: pakaian biasa yang menutup aurat; wajah dan telapak tangan terbuka", "Hindari wewangian serta memotong rambut atau kuku sampai umrah selesai"],
    },
    {
      n: 2, arabic: ARABIC.tawaf, name: "Tawaf", title: "Tujuh putaran mengelilingi Ka'bah",
      body: "Mulai dari sudut Hajar Aswad, Ka'bah di sebelah kiri, tujuh putaran. Lalu shalat dua rakaat di belakang Maqam Ibrahim dan minum Zamzam.",
      points: ["Pria membuka bahu kanan dan berjalan cepat pada tiga putaran pertama, bila memungkinkan", "Lantai atas lebih jauh namun lebih lengang; ada golf cart untuk lansia", "Paling lengang setelah tengah malam dan menjelang siang"],
    },
    {
      n: 3, arabic: ARABIC.sai, name: "Sa'i", title: "Tujuh kali antara Shafa dan Marwah",
      body: "Mulai di Shafa dan berakhir di Marwah, mengenang Hajar mencari air. Sekitar 3,2 km di aula ber-AC, dengan jalur kursi roda di tengah.",
      points: ["Shafa → Marwah dihitung satu, Marwah → Shafa dua", "Pria berlari kecil di antara lampu hijau", "Siapkan 45 sampai 75 menit"],
    },
    {
      n: 4, arabic: ARABIC.halq, name: "Tahallul", title: "Mencukur atau memendekkan rambut",
      body: "Pria mencukur habis atau memendekkan rambut; wanita memotong seujung jari. Dengan ini umrah selesai dan larangan ihram berakhir.",
      points: ["Tukang cukur menunggu di pintu keluar Marwah", "Lalu beristirahatlah"],
    },
  ],
  duasTitle: "Bacaan dalam perjalanan",
  duas: [
    { when: "Dari miqat hingga mulai tawaf", arabic: ARABIC.talbiyah, latin: "Labbaik Allahumma labbaik, labbaika la syarika laka labbaik, innal-hamda wan-ni'mata laka wal-mulk, la syarika lak.", meaning: "Aku penuhi panggilan-Mu ya Allah, aku penuhi panggilan-Mu. Tiada sekutu bagi-Mu. Sesungguhnya segala puji, nikmat, dan kerajaan milik-Mu. Tiada sekutu bagi-Mu." },
    { when: "Menghadap Hajar Aswad di setiap putaran", arabic: ARABIC.takbir, latin: "Bismillah, wallahu akbar.", meaning: "Dengan nama Allah, dan Allah Maha Besar." },
    { when: "Antara Rukun Yamani dan Hajar Aswad", arabic: ARABIC.rabbana, latin: "Rabbana atina fid-dunya hasanah, wa fil-akhirati hasanah, wa qina 'adzaban-nar.", meaning: "Ya Tuhan kami, berilah kami kebaikan di dunia dan kebaikan di akhirat, dan lindungilah kami dari siksa neraka. (QS 2:201)" },
    { when: "Saat tiba di Shafa", arabic: ARABIC.safa, latin: "Innash-Shafa wal-Marwata min sya'a'irillah.", meaning: "Sesungguhnya Shafa dan Marwah termasuk syiar-syiar Allah. (QS 2:158)" },
  ],
  miqatTitle: "Di mana miqat saya?",
  miqatBody: "Lewat udara, Anda melewati salah satu batas ini sebelum Jeddah; awak kabin biasanya mengumumkannya 20–30 menit sebelumnya. Dari Madinah, gunakan Dzulhulaifah.",
  miqats: [
    { name: "Dzulhulaifah", place: "Bir Ali, dekat Madinah", who: "Jamaah dari Madinah menuju Makkah" },
    { name: "Al-Juhfah", place: "Dekat Rabigh", who: "Dari barat laut: Mesir, Syam, Afrika Utara, Eropa, Amerika" },
    { name: "Qarnul Manazil", place: "As-Sail al-Kabir, jalan Taif", who: "Dari timur: Teluk dan Najd; banyak penerbangan dari Asia" },
    { name: "Yalamlam", place: "As-Sa'diyyah, selatan Makkah", who: "Dari selatan: Yaman, serta banyak rute dari Asia Selatan dan Tenggara" },
    { name: "Dzatu 'Irq", place: "Timur laut Makkah", who: "Dari Irak dan Iran" },
  ],
  seasonsTitle: "Memilih musim",
  seasons: [
    { name: "Ramadan", when: "≈ 8 Feb – 9 Mar 2027", note: "Pahala besar dan keramaian besar; hotel Makkah kira-kira dua kali lipat, sepuluh malam terakhir lebih mahal lagi. Tanggal tergantung rukyat." },
    { name: "Jeda musim haji", when: "≈ akhir Apr – akhir Mei 2027", note: "Umrah bagi jamaah dari luar negeri dihentikan sementara sekitar musim haji. Cek pengumuman resmi." },
    { name: "Musim dingin", when: "Desember – Februari", note: "Siang nyaman, malam Madinah sejuk; libur sekolah menaikkan harga akhir Desember." },
    { name: "Musim panas", when: "Juni – September", note: "Siang 40–45 °C; jalan di malam hari, istirahat di siang hari. Sering paling hemat." },
  ],
  packTitle: "Bawa secukupnya, bawa yang tepat",
  pack: ["Kain ihram (dua set untuk pria) dan sabuk saku", "Sabun, sampo, dan deodoran tanpa wangi", "Sandal yang sudah nyaman dan kantong sepatu", "Botol minum, payung, elektrolit", "Paspor, visa, sertifikat vaksin — juga di ponsel", "Aplikasi Nusuk dengan izin Raudhah"],
  etiquetteTitle: "Adab di dua masjid suci",
  etiquette: ["Pelankan suara dan jangan mendorong", "Dahulukan lansia dan pengguna kursi roda", "Simpan foto untuk nanti; jangan merekam orang beribadah", "Sepakati nomor gerbang sebagai titik temu", "Sering minum Zamzam saat panas"],
  disclaimer: "Panduan umum tentang praktik yang lazim. Untuk hukum dan perbedaan mazhab, tanyakan kepada ustaz yang Anda percaya. Pastikan aturan visa dan kesehatan di sumber resmi.",
  ctaTitle: "Siap kapan pun Anda siap.",
  ctaBody: "Sebutkan bandara keberangkatan dan waktunya — Rihla menyusun penerbangan, hotel dekat Haram, kereta ke Madinah, dan ziarahnya.",
  ctaPrompt: "Saya ingin merencanakan umrah: Makkah dulu lalu Madinah, sekitar 10 malam. Tolong susun paketnya.",
  ctaButton: "Rencanakan umrah saya",
  readGuide: "Baca panduan umrah lengkap",
  chapterKicker: "Sebelum merencanakan",
  chapterTitle: "Umrah dalam empat langkah.",
  chapterBody: "Rihla menyusun perjalanan di sekitar ibadah — kedatangan diatur untuk umrah Anda, hotel dekat Haram, jam lengang untuk tawaf.",
};

export const guides: Record<"en" | "id", Guide> = { en, id };
