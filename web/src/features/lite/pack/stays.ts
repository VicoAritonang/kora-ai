// The stays Niyvaru shows today, written in Niyvaru's shape (types.ts).
// The map numbers (position, metres to the mosque's edge, OSM id, supplier
// key) come from the explore profile (OSM + the supplier mapping); the
// words, the class, the fit and the pictures are Niyvaru's own. `review`
// lists what the team must confirm with the hotel before launch: those
// lines are reasonable for the property but not yet checked with it.
//
// To add a hotel: copy an entry, keep `ref.osm` from the map (or leave it
// empty and set `geo`), write `line` and two or three `promises` a guest
// can check on arrival, and choose pictures that say what they show.
import type { Band, City, Fit, Stay, Truth, Tx } from "./types";

const t = (en: string, id: string): Tx => ({ en, id });
const SIDE: Record<string, Tx> = {
  north: t("north side", "sisi utara"),
  "north-east": t("north-east side", "sisi timur laut"),
  east: t("east side", "sisi timur"),
  "south-east": t("south-east side", "sisi tenggara"),
  south: t("south side", "sisi selatan"),
  "south-west": t("south-west side", "sisi barat daya"),
  west: t("west side", "sisi barat"),
  "north-west": t("north-west side", "sisi barat laut"),
};

/** Minutes at 4.5 km/h, rounded up (as the API and the planner count). */
export const minutesFor = (m: number) => Math.max(1, Math.ceil(m / 75));
/** The walk as a feeling. Madinah's hotels all stand close to the mosque,
 * so seven minutes there already feels like the quieter side. */
export const bandFor = (min: number, city: City): Band => (min <= 4 ? "door" : min <= (city === "MED" ? 6 : 8) ? "near" : "calm");

type Draft = Omit<Stay, "walk" | "band" | "media" | "ref"> & {
  m: number;
  side: keyof typeof SIDE;
  osm: string;
  supplier?: string;
  pics: [string, Truth][];
};

function stay(d: Draft): Stay {
  const min = minutesFor(d.m);
  const { m, side, osm, supplier, pics, ...rest } = d;
  return {
    ...rest,
    band: bandFor(min, d.city),
    walk: { m, min, side: SIDE[side]! },
    media: pics.map(([id, truth]) => ({ id, truth })),
    ref: { osm, ...(supplier ? { supplier: { provider: "etg" as const, id: supplier } } : {}) },
  };
}

// Shared words.
const ABRAJ = t("Abraj Al Bait · the Clock Tower", "Abraj Al Bait · Menara Jam");
const JABAL_OMAR = t("Jabal Omar", "Jabal Omar");
const P = {
  plaza: t("The lobby opens onto the Haram's south plaza.", "Lobinya membuka langsung ke pelataran selatan Haram."),
  kaabaRooms: t("Kaaba-view rooms in some categories.", "Kamar dengan pemandangan Ka'bah di kategori tertentu."),
  mall: t("A mall and food court below, for the hours between prayers.", "Mal dan food court di bawahnya, untuk jam di antara salat."),
  podium: t("Restaurants in the podium, open late.", "Restoran di podium, buka sampai larut."),
  shuttle: t("A shuttle to the Haram, and quiet when you return.", "Shuttle ke Haram, dan tenang saat Anda kembali."),
  northGates: t("The north gates of the mosque are across the street.", "Pintu-pintu utara masjid tepat di seberang jalan."),
  baqi: t("Close to the Baqi and the salam to the Prophet ﷺ.", "Dekat Baqi dan tempat salam kepada Nabi ﷺ."),
  quiet: t("A calmer lobby, away from the busiest gates.", "Lobi yang lebih tenang, jauh dari pintu tersibuk."),
  zamzam: t("Zamzam water in the room.", "Air Zamzam di kamar."),
};
const ROOM = (n: number): [string, Truth] => [`ill-room-${String(n).padStart(2, "0")}`, "illustration"];
const LOBBY = (n: number): [string, Truth] => [`ill-lobby-${n}`, "illustration"];

const MAK: Draft[] = [
  {
    id: "mak-raffles", city: "MAK", name: "Raffles Makkah Palace", class: "luxury", stars: 5,
    m: 230, side: "south", geo: [21.41922, 39.82498], osm: "osm-n6159278110", supplier: "raffles_makkah_palace_makkah",
    complex: ABRAJ,
    line: t("Suites above the plaza, and a butler who knows the prayer times.", "Suite di atas pelataran, dan butler yang hafal jadwal salat."),
    promises: [P.plaza, t("Every room is a suite, with butler service.", "Semua kamar berupa suite, dengan layanan butler."), P.kaabaRooms],
    fit: ["couple", "elders", "family"],
    pics: [["stay-abraj-clock", "building"], ["kaaba-tower", "nearby"], ROOM(9), LOBBY(15)],
    review: ["all-suite & butler", "Kaaba-view categories"],
  },
  {
    id: "mak-fairmont", city: "MAK", name: "Fairmont Makkah Clock Royal Tower", ar: "فيرمونت مكة", class: "luxury", stars: 5,
    m: 400, side: "south", geo: [21.41804, 39.8253], osm: "osm-n5432376384", supplier: "fairmont_makkah_clock_royal_tower_makkah",
    complex: ABRAJ,
    line: t("Inside the Clock Tower itself: the city's clock above your room.", "Di dalam Menara Jam itu sendiri: jam kota di atas kamar Anda."),
    promises: [P.plaza, P.kaabaRooms, P.mall],
    fit: ["first", "couple", "family"],
    pics: [["stay-abraj-close", "building"], ["v-clock-night", "building"], ROOM(10), LOBBY(12)],
    review: ["Kaaba-view categories"],
  },
  {
    id: "mak-dar-tawhid", city: "MAK", name: "Dar Al Tawhid InterContinental", ar: "دار التوحيد", brand: "InterContinental", class: "luxury", stars: 5,
    m: 180, side: "south-west", geo: [21.42097, 39.8228], osm: "osm-w142133165", supplier: "intercontinental_dar_al_tawhid_makkah",
    line: t("One of the closest doors to the Haram in the city.", "Salah satu pintu terdekat ke Haram di seluruh kota."),
    promises: [t("About three minutes on foot to the mosque's edge.", "Sekitar tiga menit berjalan ke tepi masjid."), P.zamzam, t("A long-standing favourite of returning pilgrims.", "Pilihan lama jamaah yang kembali lagi.")],
    fit: ["elders", "first"],
    pics: [["haram-gate", "nearby"], ["v-ihram-walk", "nearby"], ROOM(7), LOBBY(13)],
    review: ["Zamzam in room (supplier record is a mock)"],
  },
  {
    id: "mak-swissotel", city: "MAK", name: "Swissôtel Makkah", ar: "سويس اوتيل", class: "upscale", stars: 5,
    m: 390, side: "south", geo: [21.41838, 39.82681], osm: "osm-n5077709540", supplier: "swissotel_makkah",
    complex: ABRAJ,
    line: t("Clean lines, quick lifts, and the plaza at the door.", "Rapi, lift yang cepat, dan pelataran di depan pintu."),
    promises: [P.plaza, P.mall, P.kaabaRooms],
    fit: ["family", "group"],
    pics: [["stay-abraj-close", "building"], ["clock", "building"], ROOM(4), LOBBY(14)],
    review: ["Kaaba-view categories"],
  },
  {
    id: "mak-swissotel-maqam", city: "MAK", name: "Swissôtel Al Maqam Makkah", ar: "سويس أوتيل المقام", class: "upscale", stars: 5,
    m: 340, side: "south", geo: [21.41847, 39.82442], osm: "osm-n6159271844", supplier: "swissotel_al_maqam_makkah",
    complex: ABRAJ,
    line: t("A large house on the plaza, for families who move together.", "Rumah besar di pelataran, untuk keluarga yang bergerak bersama."),
    promises: [P.plaza, P.mall, t("Connecting rooms for families.", "Kamar terhubung untuk keluarga.")],
    fit: ["family", "group"],
    pics: [["stay-abraj-clock", "building"], ["kaaba-tower", "nearby"], ROOM(2), LOBBY(11)],
    review: ["connecting rooms"],
  },
  {
    id: "mak-pullman-zamzam", city: "MAK", name: "Pullman ZamZam Makkah", class: "upscale", stars: 5,
    m: 360, side: "south", geo: [21.41833, 39.82496], osm: "osm-n5077417300", supplier: "pullman_zamzam_makkah",
    complex: ABRAJ,
    line: t("Busy, bright, and five minutes from the mataf.", "Ramai, terang, dan lima menit dari mataf."),
    promises: [P.plaza, P.mall, t("Suites and family rooms.", "Suite dan kamar keluarga.")],
    fit: ["group", "family"],
    pics: [["clock-marwa", "building"], ["v-arrive-night", "nearby"], ROOM(6), LOBBY(12)],
    review: ["family rooms"],
  },
  {
    id: "mak-movenpick-hajar", city: "MAK", name: "Mövenpick Hajar Tower Makkah", ar: "موفنبيك برج هاجر", brand: "Mövenpick", class: "upscale", stars: 5,
    m: 380, side: "south", geo: [21.4183, 39.82627], osm: "osm-n5077716754", supplier: "movenpick_hotel_and_residences_hajar_tower_makkah",
    complex: ABRAJ,
    line: t("Rooms and residences: room to unpack for a long stay.", "Kamar dan residence: ruang lapang untuk tinggal lebih lama."),
    promises: [P.plaza, t("Residences with a kitchenette.", "Residence dengan dapur kecil."), P.mall],
    fit: ["family", "elders"],
    pics: [["stay-abraj-close", "building"], ["clock", "building"], ROOM(8), ["ill-bathroom-16", "illustration"]],
    review: ["residence kitchenette"],
  },
  {
    id: "mak-marwa-rayhaan", city: "MAK", name: "Al Marwa Rayhaan by Rotana", brand: "Rotana", class: "upscale", stars: 5,
    m: 260, side: "south", geo: [21.41916, 39.8261], osm: "osm-n6159278111", supplier: "al_marwa_rayhaan_by_rotana_makkah",
    complex: ABRAJ,
    line: t("On the Marwa side: close to the end of sa'i.", "Di sisi Marwah: dekat ujung sa'i."),
    promises: [P.plaza, t("About four minutes to the mosque's edge.", "Sekitar empat menit ke tepi masjid."), P.mall],
    fit: ["elders", "first"],
    pics: [["clock-marwa", "building"], ["masa", "nearby"], ROOM(3), LOBBY(15)],
  },
  {
    id: "mak-conrad", city: "MAK", name: "Conrad Makkah", brand: "Conrad", class: "luxury", stars: 5,
    m: 370, side: "south-west", geo: [21.41936, 39.82215], osm: "osm-w521052271", supplier: "conrad_jabal_omar_makkah",
    complex: JABAL_OMAR,
    line: t("Quieter luxury on the Jabal Omar side.", "Kemewahan yang lebih tenang di sisi Jabal Omar."),
    promises: [t("About five minutes' walk to the mosque.", "Sekitar lima menit jalan kaki ke masjid."), P.podium, P.kaabaRooms],
    fit: ["couple", "elders"],
    pics: [["haram-minarets", "nearby"], ["v-kaaba-crowd", "nearby"], ROOM(10), LOBBY(11)],
    review: ["Kaaba-view categories"],
  },
  {
    id: "mak-hyatt", city: "MAK", name: "Jabal Omar Hyatt Regency Makkah", brand: "Hyatt Regency", class: "upscale", stars: 5,
    m: 320, side: "west", geo: [21.42081, 39.8217], osm: "osm-w521052268", supplier: "hyatt_regency_makkah_jabal_omar_makkah",
    complex: JABAL_OMAR,
    line: t("West of the Haram, on the way to every gate on that side.", "Di barat Haram, searah dengan pintu-pintu di sisi itu."),
    promises: [t("About five minutes' walk to the mosque.", "Sekitar lima menit jalan kaki ke masjid."), P.podium],
    fit: ["group", "couple"],
    pics: [["haram-minarets", "nearby"], ["v-ihram-walk", "nearby"], ROOM(1), LOBBY(14)],
  },
  {
    id: "mak-hilton-suites", city: "MAK", name: "Hilton Suites Makkah", ar: "هيلتون للأجنحة", brand: "Hilton", class: "upscale", stars: 5,
    m: 350, side: "west", geo: [21.42105, 39.82141], osm: "osm-r9582076", supplier: "hilton_suites_jabal_omar_makkah",
    line: t("Suites with a sitting room: space for the hours between prayers.", "Suite dengan ruang duduk: lapang untuk jam di antara salat."),
    promises: [t("Every room is a suite.", "Semua kamar berupa suite."), t("About five minutes' walk to the mosque.", "Sekitar lima menit jalan kaki ke masjid.")],
    fit: ["family", "elders"],
    pics: [["stay-hilton-mak", "building"], ["haram-gate", "nearby"], ROOM(9), LOBBY(13)],
    review: ["photo shows 'Hilton Hotel Makkah' (Commons): confirm it is this building", "all-suite"],
  },
  {
    id: "mak-jumeirah", city: "MAK", name: "Jumeirah Jabal Omar Makkah", ar: "جميرا جبل عمر", brand: "Jumeirah", class: "luxury", stars: 5,
    m: 400, side: "south-west", geo: [21.41891, 39.8223], osm: "osm-r9582994", supplier: "jumeirah_makkah",
    complex: JABAL_OMAR,
    line: t("Soft light, deep carpets, five minutes from the courtyard.", "Cahaya lembut, karpet tebal, lima menit dari pelataran."),
    promises: [t("About six minutes' walk to the mosque.", "Sekitar enam menit jalan kaki ke masjid."), P.podium, P.kaabaRooms],
    fit: ["couple", "family"],
    pics: [["kaaba-night-wide", "nearby"], ["v-mataf-night", "nearby"], ROOM(6), LOBBY(15)],
    review: ["stars (map lists none; brand is five-star)", "Kaaba-view categories"],
  },
  {
    id: "mak-anjum", city: "MAK", name: "Anjum Hotel Makkah", ar: "انجم مكة", class: "upscale", stars: 5,
    m: 680, side: "west", geo: [21.42453, 39.81953], osm: "osm-w142230841", supplier: "anjum_hotel_makkah",
    line: t("A short walk down to the King Fahd side of the Haram.", "Jalan pendek turun ke sisi Raja Fahd di Haram."),
    promises: [t("About ten minutes' walk, mostly downhill on the way there.", "Sekitar sepuluh menit jalan kaki, kebanyakan menurun saat berangkat."), P.quiet],
    fit: ["group", "couple"],
    pics: [["stay-anjum", "own"], ["haram-minarets", "nearby"], ROOM(5), LOBBY(12)],
    review: ["downhill on the way there"],
  },
  {
    id: "mak-marriott", city: "MAK", name: "Jabal Omar Marriott Makkah", ar: "ماريوت جبل عمر", brand: "Marriott", class: "upscale", stars: 5,
    m: 700, side: "west", geo: [21.42348, 39.81893], osm: "osm-w521056949", supplier: "jabal_omar_marriott_makkah",
    complex: JABAL_OMAR,
    line: t("Ten minutes' walk, and a quieter room to come back to.", "Sepuluh menit berjalan, dan kamar yang lebih tenang untuk pulang."),
    promises: [t("About ten minutes' walk to the mosque.", "Sekitar sepuluh menit jalan kaki ke masjid."), P.podium, P.quiet],
    fit: ["couple", "group"],
    pics: [["haram-gate", "nearby"], ["v-arrive-night", "nearby"], ROOM(1), LOBBY(14)],
  },
  {
    id: "mak-doubletree", city: "MAK", name: "DoubleTree by Hilton Jabal Omar", brand: "Hilton", class: "upscale", stars: 5,
    m: 840, side: "west", geo: [21.42322, 39.81775], osm: "osm-w631874323", supplier: "doubletree_by_hilton_jabal_omar_makkah",
    complex: JABAL_OMAR,
    line: t("Good value a little further out, for groups who walk together.", "Nilai yang baik sedikit lebih jauh, untuk rombongan yang berjalan bersama."),
    promises: [t("About twelve minutes' walk to the mosque.", "Sekitar dua belas menit jalan kaki ke masjid."), P.podium],
    fit: ["group"],
    pics: [["haram-minarets", "nearby"], ["clock", "nearby"], ROOM(4), LOBBY(11)],
  },
  {
    id: "mak-sheraton", city: "MAK", name: "Sheraton Makkah Jabal Al Kaaba", brand: "Sheraton", class: "upscale", stars: 5,
    m: 750, side: "north-west", geo: [21.42558, 39.81951], osm: "osm-w187620634", supplier: "sheraton_makkah_jabal_al_kaaba_makkah",
    line: t("On the hill to the north-west, with the city below.", "Di bukit barat laut, dengan kota di bawahnya."),
    promises: [t("About ten minutes' walk to the mosque.", "Sekitar sepuluh menit jalan kaki ke masjid."), P.quiet],
    fit: ["couple", "group"],
    pics: [["mak-night", "nearby"], ["haram-aerial-night", "nearby"], ROOM(7), LOBBY(13)],
  },
  {
    id: "mak-wirgan", city: "MAK", name: "Wirgan Al Noor, Tapestry Collection by Hilton", brand: "Hilton", class: "upscale", stars: 4,
    m: 3950, side: "north-east", geo: [21.44203, 39.85195], osm: "osm-w882504514", supplier: "wirgan_al_noor_tapestry_collection_by_hilton_makkah",
    line: t("Near Jabal al-Nour: quiet nights, the Haram by shuttle.", "Dekat Jabal Nur: malam yang tenang, ke Haram dengan shuttle."),
    promises: [P.shuttle, t("Larger rooms for the price.", "Kamar lebih lapang untuk harganya.")],
    fit: ["family", "group"],
    pics: [["jabal-nour", "nearby"], ["hira-cave", "nearby"], ROOM(8), LOBBY(15)],
    review: ["shuttle schedule"],
  },
];

const MED: Draft[] = [
  {
    id: "med-dar-taqwa", city: "MED", name: "Dar Al-Taqwa", ar: "دار التقوى", class: "luxury", stars: 5,
    m: 190, side: "north", geo: [24.4712, 39.61185], osm: "osm-w629631732", supplier: "dar_al_taqwa_hotel_madinah",
    line: t("A few steps, and the white courtyard opens in front of you.", "Beberapa langkah, dan pelataran putih terbuka di depan Anda."),
    promises: [t("About three minutes to the mosque's edge.", "Sekitar tiga menit ke tepi masjid."), P.northGates],
    fit: ["elders", "first"],
    pics: [["med-piazza", "nearby"], ["med-umbrellas", "nearby"], ROOM(9), LOBBY(15)],
  },
  {
    id: "med-dar-iman", city: "MED", name: "Dar Al Iman InterContinental", ar: "دار الإيمان إنتركونتيننتال", brand: "InterContinental", class: "luxury", stars: 5,
    m: 240, side: "north-west", geo: [24.4714, 39.60884], osm: "osm-w65542515", supplier: "dar_al_iman_intercontinental_madinah",
    line: t("On the courtyard's edge, under the umbrellas' shade.", "Di tepi pelataran, di bawah teduh payung-payung."),
    promises: [t("About four minutes to the mosque's edge.", "Sekitar empat menit ke tepi masjid."), P.northGates],
    fit: ["elders", "couple"],
    pics: [["med-arcade", "nearby"], ["med-night-piazza", "nearby"], ROOM(10), LOBBY(12)],
    review: ["stars (map lists none; brand is five-star)"],
  },
  {
    id: "med-anwar-movenpick", city: "MED", name: "Anwar Al Madinah Mövenpick", ar: "أنوار المدينة موفنبيك", brand: "Mövenpick", class: "upscale", stars: 5,
    m: 320, side: "north-west", geo: [24.47162, 39.60788], osm: "osm-r4250426", supplier: "anwar_al_madinah_movenpick_madinah",
    line: t("A big, easy house for families, by the north-west gates.", "Rumah besar yang nyaman untuk keluarga, dekat pintu barat laut."),
    promises: [t("About five minutes to the mosque's edge.", "Sekitar lima menit ke tepi masjid."), t("Shops and food in the arcade below.", "Toko dan makanan di arkade bawah.")],
    fit: ["family", "group"],
    pics: [["med-gate", "nearby"], ["med-umbrellas", "nearby"], ROOM(2), LOBBY(14)],
  },
  {
    id: "med-hilton", city: "MED", name: "Madinah Hilton", ar: "المدينة هيلتون", brand: "Hilton", class: "upscale", stars: 5,
    m: 330, side: "north", geo: [24.47216, 39.61078], osm: "osm-w65542999", supplier: "hilton_madinah",
    line: t("A short walk to the north courtyard, a familiar name at the end of it.", "Jalan pendek ke pelataran utara, nama yang akrab di ujungnya."),
    promises: [t("About five minutes to the mosque's edge.", "Sekitar lima menit ke tepi masjid."), P.northGates],
    fit: ["first", "family"],
    pics: [["med-piazza", "nearby"], ["med-dusk", "nearby"], ROOM(1), LOBBY(11)],
  },
  {
    id: "med-four-seasons", city: "MED", name: "Four Seasons Madinah", ar: "فور سيزونز المدينة", brand: "Four Seasons", class: "luxury", stars: 5,
    m: 440, side: "south-east", geo: [24.46476, 39.6133], osm: "osm-w1356918027", supplier: "four_seasons_madinah_hotel_madinah",
    line: t("The newest name in the city, on the Baqi side.", "Nama terbaru di kota ini, di sisi Baqi."),
    promises: [t("About six minutes to the mosque's edge.", "Sekitar enam menit ke tepi masjid."), P.baqi],
    fit: ["couple", "elders"],
    pics: [["baqi-wide", "nearby"], ["med-dome-wide", "nearby"], ROOM(10), LOBBY(15)],
    review: ["opening status and date", "stars (map lists none)"],
  },
  {
    id: "med-pullman-zamzam", city: "MED", name: "Pullman Zamzam Madinah", ar: "بولمان زمزم المدينة", brand: "Pullman", class: "upscale", stars: 4,
    m: 420, side: "south", geo: [24.46444, 39.61111], osm: "osm-w522122508", supplier: "pullman_zamzam_madinah",
    line: t("South, near Bab al-Salam and the Ghamamah mosque.", "Di selatan, dekat Bab as-Salam dan Masjid Ghamamah."),
    promises: [t("About six minutes to the mosque's edge.", "Sekitar enam menit ke tepi masjid."), P.baqi],
    fit: ["group", "family"],
    pics: [["med-gate", "nearby"], ["med-dome", "nearby"], ROOM(6), LOBBY(12)],
  },
  {
    id: "med-sofitel", city: "MED", name: "Sofitel Shahd Al Madinah", ar: "سوفيتيل شذا المدينة", brand: "Sofitel", class: "upscale", stars: 4,
    m: 330, side: "north", geo: [24.47218, 39.61151], osm: "osm-w65541436", supplier: "sofitel_shahd_al_madinah_hotel_madinah",
    line: t("French manners, five minutes from the north courtyard.", "Keramahan ala Prancis, lima menit dari pelataran utara."),
    promises: [t("About five minutes to the mosque's edge.", "Sekitar lima menit ke tepi masjid."), P.northGates],
    fit: ["couple"],
    pics: [["med-night", "nearby"], ["med-piazza", "nearby"], ROOM(4), LOBBY(13)],
  },
  {
    id: "med-diyar-ajwa", city: "MED", name: "Diyar Ajwa, Tapestry Collection by Hilton", brand: "Hilton", class: "upscale", stars: 4,
    m: 330, side: "north-west", geo: [24.47197, 39.60851], osm: "osm-w625636758", supplier: "diyar_ajwa_tapestry_collection_by_hilton_madinah",
    line: t("Smaller and warmer, a house with 221 rooms.", "Lebih kecil dan hangat, rumah dengan 221 kamar."),
    promises: [t("About five minutes to the mosque's edge.", "Sekitar lima menit ke tepi masjid."), P.quiet],
    fit: ["couple", "elders"],
    pics: [["med-arcade", "nearby"], ["med-dusk", "nearby"], ROOM(5), LOBBY(14)],
  },
  {
    id: "med-makarem", city: "MED", name: "Makarem Haram View Suites", ar: "مكارم إطلالة الحرم", class: "upscale", stars: 5,
    m: 220, side: "north", geo: [24.47142, 39.61034], osm: "osm-r1021909", supplier: "makarem_haram_view_suites_madinah",
    line: t("Suites at the courtyard's edge; some look onto the mosque.", "Suite di tepi pelataran; sebagian menghadap masjid."),
    promises: [t("About three minutes to the mosque's edge.", "Sekitar tiga menit ke tepi masjid."), t("Suites with a sitting room.", "Suite dengan ruang duduk.")],
    fit: ["family", "elders"],
    pics: [["med-umbrellas", "nearby"], ["med-night-piazza", "nearby"], ROOM(9), LOBBY(11)],
    review: ["mosque-view suites"],
  },
  {
    id: "med-dar-hijra", city: "MED", name: "Dar Al Hijra InterContinental", ar: "دار الهجرة إنتركونتيننتال", brand: "InterContinental", class: "upscale", stars: 5,
    m: 530, side: "north", geo: [24.47365, 39.61084], osm: "osm-r9265412", supplier: "dar_al_hijra_intercontinental_madinah",
    line: t("Seven minutes north: room to breathe after the crowds.", "Tujuh menit ke utara: ruang bernapas setelah keramaian."),
    promises: [t("About eight minutes to the mosque's edge.", "Sekitar delapan menit ke tepi masjid."), P.quiet],
    fit: ["group", "family"],
    pics: [["med-dusk", "nearby"], ["med-gate", "nearby"], ROOM(8), LOBBY(12)],
  },
  {
    id: "med-shaza", city: "MED", name: "Shaza Regency Plaza", ar: "شذا ريجنسي بلازا", class: "upscale", stars: 5,
    m: 550, side: "north", geo: [24.47378, 39.61025], osm: "osm-w352925737", supplier: "shaza_regency_plaza_madinah",
    line: t("Arabian hospitality, a calm walk from the north gates.", "Keramahan Arab, jalan santai dari pintu utara."),
    promises: [t("About eight minutes to the mosque's edge.", "Sekitar delapan menit ke tepi masjid."), P.quiet],
    fit: ["couple", "family"],
    pics: [["med-night", "nearby"], ["med-arcade", "nearby"], ROOM(3), LOBBY(15)],
  },
  {
    id: "med-leader-muna", city: "MED", name: "Leader Al Muna Kareem", ar: "المنى كريم ليدر", class: "upscale", stars: 4,
    m: 430, side: "north-east", geo: [24.47285, 39.61332], osm: "osm-w413986850", supplier: "leader_al_muna_kareem_hotel_madinah",
    line: t("North-east, toward the Baqi, with an easy morning walk.", "Timur laut, ke arah Baqi, dengan jalan pagi yang ringan."),
    promises: [t("About six minutes to the mosque's edge.", "Sekitar enam menit ke tepi masjid."), P.baqi],
    fit: ["group"],
    pics: [["baqi", "nearby"], ["med-piazza", "nearby"], ROOM(7), LOBBY(13)],
  },
  {
    id: "med-maden", city: "MED", name: "Maden Hotel Madinah", ar: "فندق مآدن", class: "upscale", stars: 5,
    m: 440, side: "north", geo: [24.47296, 39.61088], osm: "osm-n3752773995", supplier: "maden_hotel_madinah",
    line: t("Close enough for Fajr, far enough for sleep.", "Cukup dekat untuk Subuh, cukup jauh untuk tidur nyenyak."),
    promises: [t("About six minutes to the mosque's edge.", "Sekitar enam menit ke tepi masjid."), P.northGates],
    fit: ["family", "couple"],
    pics: [["med-night-piazza", "nearby"], ["med-dome-wide", "nearby"], ROOM(2), LOBBY(11)],
  },
  {
    id: "med-elaf-taqwa", city: "MED", name: "Elaf Al Taqwa", ar: "إيلاف التقوى", brand: "Elaf", class: "upscale", stars: 5,
    m: 520, side: "south-west", geo: [24.46462, 39.60748], osm: "osm-w625632886", supplier: "elaf_al_taqwa_hotel_madinah",
    line: t("South-west, on the way to Quba.", "Barat daya, searah jalan ke Quba."),
    promises: [t("About seven minutes to the mosque's edge.", "Sekitar tujuh menit ke tepi masjid."), P.quiet],
    fit: ["group", "family"],
    pics: [["med-gate", "nearby"], ["quba-far", "nearby"], ROOM(1), LOBBY(14)],
  },
];

export const STAYS: Stay[] = [...MAK, ...MED].map(stay);

/** Who each stay is best for, in words. */
export const FIT_WORDS: Record<Fit, Tx> = {
  family: t("Families", "Keluarga"),
  elders: t("Parents & elders", "Orang tua"),
  couple: t("Couples", "Pasangan"),
  group: t("Groups", "Rombongan"),
  first: t("First Umrah", "Umrah pertama"),
};

export const BAND_WORDS: Record<Band, { name: Tx; feel: Tx }> = {
  door: { name: t("At the door", "Di depan pintu"), feel: t("Down the lift, and you are on the courtyard.", "Turun lift, dan Anda sudah di pelataran.") },
  near: { name: t("An easy walk", "Jalan santai"), feel: t("An easy walk to every prayer.", "Jalan santai ke setiap salat.") },
  calm: { name: t("Quieter", "Lebih tenang"), feel: t("A little further from the crowds, a little more room.", "Sedikit jauh dari keramaian, sedikit lebih lapang.") },
};

export const cityOf = (c: City) => (c === "MAK" ? "Makkah" : "Madinah");
