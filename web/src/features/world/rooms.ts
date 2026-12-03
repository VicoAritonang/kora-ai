// The places you can step into: each is a set of views (a panorama to look
// around, or a photograph), with points to touch and steps to the next
// view or the place next door. Notes are short and say only what is widely
// documented; the place's own words (summary, story, tip) come from the
// explore profile. Positions are fractions of the picture (x, y in 0..1).
import { PLACE_STILLS, type PanoId, type StillId } from "@/features/story/media";
import type { Text, TimeOfDay } from "@/features/story/types";

export type Hotspot = { x: number; y: number; title: Text; text: Text };
export type Step = { to: string; label: Text; x?: number; y?: number };
export type View = {
  id: string;
  place: string;
  time: TimeOfDay;
  pano?: PanoId;
  still?: StillId;
  /** Where a panorama opens (0 = left edge, 1 = right edge). */
  start?: number;
  caption?: Text;
  hotspots?: Hotspot[];
  steps?: Step[];
};

const t = (en: string, id: string) => ({ en, id });

export const VIEWS: View[] = [
  // ------------------------------------------------------------ Madinah --
  {
    id: "nabawi-evening",
    place: "nabawi",
    time: "dusk",
    pano: "pano-nabawi-evening",
    start: 0.5,
    hotspots: [
      { x: 0.51, y: 0.3, title: t("The Green Dome", "Kubah Hijau"), text: t("Beneath it lies the resting place of the Prophet ﷺ, with Abu Bakr and Umar beside him.", "Di bawahnya terletak makam Nabi ﷺ, dengan Abu Bakar dan Umar di sisinya.") },
      { x: 0.25, y: 0.3, title: t("Lamps and folded umbrellas", "Lampu dan payung terlipat"), text: t("In the evening the courtyard umbrellas close around their columns and the lamps take over.", "Sore hari payung-payung pelataran menutup di tiangnya, lalu lampu-lampu menggantikan.") },
      { x: 0.86, y: 0.42, title: t("The mosque's outer wall", "Dinding luar masjid"), text: t("Arches and brass screens run the length of the expansion; every gate has a number and a name.", "Lengkung dan kisi kuningan memanjang di sepanjang perluasan; setiap gerbang punya nomor dan nama.") },
    ],
    steps: [
      { to: "green-dome-close", label: t("Walk toward the Green Dome", "Melangkah ke Kubah Hijau"), x: 0.51, y: 0.55 },
      { to: "nabawi-night", label: t("Stay until night", "Tinggal sampai malam") },
    ],
  },
  {
    id: "nabawi-day",
    place: "nabawi",
    time: "day",
    still: "med-piazza",
    hotspots: [
      { x: 0.14, y: 0.28, title: t("The courtyard umbrellas", "Payung pelataran"), text: t("About 250 giant umbrellas open after sunrise and fold before dusk, keeping the marble in shade.", "Sekitar 250 payung raksasa membuka selepas matahari terbit dan terlipat menjelang senja, meneduhkan marmer.") },
      { x: 0.47, y: 0.22, title: t("Ten minarets", "Sepuluh menara"), text: t("The mosque has ten minarets; the tallest rise about 104 metres.", "Masjid ini punya sepuluh menara; yang tertinggi sekitar 104 meter.") },
    ],
    steps: [
      { to: "green-dome-close", label: t("To the Green Dome", "Ke Kubah Hijau"), x: 0.62, y: 0.62 },
      { to: "nabawi-above", label: t("See it from above", "Lihat dari atas") },
    ],
  },
  {
    id: "nabawi-above",
    place: "nabawi",
    time: "day",
    still: "med-umbrellas",
    hotspots: [{ x: 0.32, y: 0.62, title: t("A roof of umbrellas", "Atap dari payung"), text: t("Open, the umbrellas meet edge to edge like one great tent over the courtyard.", "Saat terbuka, payung-payung bertemu tepi ke tepi seperti satu tenda besar di atas pelataran.") }],
    steps: [{ to: "nabawi-day", label: t("Back down to the courtyard", "Turun ke pelataran") }],
  },
  {
    id: "nabawi-night",
    place: "nabawi",
    time: "night",
    still: "med-night",
    hotspots: [{ x: 0.33, y: 0.64, title: t("The Green Dome at night", "Kubah Hijau di malam hari"), text: t("Lit softly, it stays the eye's resting point across the courtyard.", "Diterangi lembut, ia tetap jadi titik pandang di seberang pelataran.") }],
    steps: [
      { to: "nabawi-night-courtyard", label: t("Walk the courtyard", "Menyusuri pelataran") },
      { to: "bab-salam-gate", label: t("To Bab al-Salam", "Ke Bab al-Salam") },
    ],
  },
  { id: "nabawi-night-courtyard", place: "nabawi", time: "night", still: "med-night-piazza", steps: [{ to: "nabawi-night", label: t("Back toward the dome", "Kembali ke arah kubah") }] },
  { id: "nabawi-dusk", place: "nabawi", time: "dusk", still: "med-dusk", hotspots: [{ x: 0.5, y: 0.52, title: t("Maghrib is near", "Magrib menjelang"), text: t("The courtyard fills from every gate as the sun goes down.", "Pelataran terisi dari setiap gerbang saat matahari turun.") }], steps: [{ to: "nabawi-evening", label: t("Look around the courtyard", "Menoleh ke sekeliling pelataran") }] },
  {
    id: "green-dome-close",
    place: "green-dome",
    time: "day",
    still: "med-dome",
    hotspots: [{ x: 0.45, y: 0.72, title: t("The Green Dome", "Kubah Hijau"), text: t("Green since the Ottoman era, above the Prophet's ﷺ house, now inside the mosque.", "Hijau sejak masa Utsmani, di atas rumah Nabi ﷺ yang kini berada di dalam masjid.") }],
    steps: [
      { to: "bab-salam-gate", label: t("Bab al-Salam", "Bab al-Salam") },
      { to: "rawdah-view", label: t("The Rawdah", "Raudhah") },
      { to: "baqi-view", label: t("Jannat al-Baqi", "Jannat al-Baqi") },
    ],
  },
  { id: "green-dome-wide", place: "green-dome", time: "day", still: "med-dome-wide", steps: [{ to: "green-dome-close", label: t("Closer", "Lebih dekat") }] },
  { id: "bab-salam-gate", place: "bab-salam", time: "dusk", still: "med-gate", steps: [{ to: "green-dome-close", label: t("Follow the line to the Green Dome", "Ikuti antrean ke Kubah Hijau") }] },
  { id: "rawdah-view", place: "rawdah", time: "day", still: "med-prayer", caption: t("The Rawdah's interior is not shown here; the official virtual tour shows it with respect.", "Interior Raudhah sengaja tidak ditampilkan; tur virtual resmi menampilkannya dengan penuh hormat."), steps: [{ to: "green-dome-close", label: t("Back outside", "Kembali ke luar") }] },
  { id: "baqi-view", place: "baqi", time: "day", still: "baqi", steps: [{ to: "baqi-wide", label: t("Look across", "Memandang lebih luas") }, { to: "green-dome-close", label: t("Back to the mosque", "Kembali ke masjid") }] },
  { id: "baqi-wide", place: "baqi", time: "dusk", still: "baqi-wide", steps: [{ to: "baqi-view", label: t("Closer", "Lebih dekat") }] },
  { id: "quba-far", place: "quba", time: "day", still: "quba-far", steps: [{ to: "quba-front", label: t("Walk to the mosque", "Berjalan ke masjid"), x: 0.5, y: 0.6 }] },
  {
    id: "quba-front",
    place: "quba",
    time: "day",
    still: "quba",
    hotspots: [{ x: 0.5, y: 0.55, title: t("The first mosque", "Masjid pertama"), text: t("The Prophet ﷺ founded Quba on arriving in Madinah; today's building is a modern expansion.", "Nabi ﷺ mendirikan Quba saat tiba di Madinah; bangunan sekarang adalah perluasan modern.") }],
    steps: [{ to: "quba-near", label: t("Closer", "Lebih dekat") }],
  },
  { id: "quba-near", place: "quba", time: "day", still: "quba-close", steps: [{ to: "quba-far", label: t("Step back", "Mundur sedikit") }] },
  {
    id: "uhud-around",
    place: "uhud",
    time: "day",
    pano: "pano-uhud",
    start: 0.62,
    hotspots: [{ x: 0.68, y: 0.22, title: t("Mount Uhud", "Gunung Uhud"), text: t("The red mountain north of Madinah, where the Battle of Uhud was fought in 3 AH.", "Gunung merah di utara Madinah, tempat Perang Uhud terjadi pada tahun 3 H.") }],
    steps: [{ to: "uhud-mountain", label: t("Toward the mountain", "Menuju gunung"), x: 0.68, y: 0.5 }],
  },
  { id: "uhud-mountain", place: "uhud", time: "day", still: "uhud", steps: [{ to: "uhud-around", label: t("Look around", "Menoleh ke sekeliling") }] },
  { id: "qiblatain-view", place: "qiblatain", time: "day", still: "qiblatain" },
  { id: "station-med-hall", place: "station-med", time: "day", still: "station-med", steps: [{ to: "station-med-platform", label: t("To the platform", "Ke peron") }] },
  { id: "station-med-platform", place: "station-med", time: "day", still: "station-platform", hotspots: [{ x: 0.7, y: 0.42, title: t("Haramain train", "Kereta Haramain"), text: t("Up to 300 km/h across the desert between the two holy cities.", "Hingga 300 km/jam melintasi gurun di antara dua kota suci.") }] },

  // ------------------------------------------------------------- Makkah --
  {
    id: "haram-maghrib",
    place: "haram",
    time: "dusk",
    pano: "pano-haram-maghrib",
    start: 0.64,
    hotspots: [
      { x: 0.64, y: 0.48, title: t("The Kaaba", "Ka'bah"), text: t("The qiblah of every prayer. Its black kiswah is replaced every year.", "Kiblat setiap salat. Kiswah hitamnya diganti setiap tahun.") },
      { x: 0.3, y: 0.8, title: t("Rows in a circle", "Saf yang melingkar"), text: t("In congregation the rows form rings around the Kaaba, facing it from every side.", "Saat berjamaah, saf membentuk lingkaran di sekeliling Ka'bah, menghadapnya dari segala arah.") },
      { x: 0.5, y: 0.14, title: t("The upper floors", "Lantai-lantai atas"), text: t("When the mataf is full, tawaf continues on the upper floors and the roof.", "Saat mataf penuh, tawaf berlanjut di lantai atas dan atap.") },
    ],
    steps: [
      { to: "kaaba-near", label: t("Walk down to the Kaaba", "Turun mendekati Ka'bah"), x: 0.64, y: 0.66 },
      { to: "haram-night", label: t("Stay until night", "Tinggal sampai malam") },
      { to: "masa-hall", label: t("To the Mas'a", "Ke Mas'a") },
    ],
  },
  {
    id: "haram-night",
    place: "haram",
    time: "night",
    pano: "pano-haram-night",
    start: 0.59,
    hotspots: [
      { x: 0.59, y: 0.46, title: t("The Kaaba", "Ka'bah"), text: t("At night the mataf never empties; many choose these hours for a calmer tawaf.", "Malam hari mataf tak pernah kosong; banyak yang memilih jam ini untuk tawaf yang lebih tenang.") },
      { x: 0.22, y: 0.8, title: t("Domes of the old portico", "Kubah serambi lama"), text: t("Rows of small domes crown the roof of the old portico around the mataf.", "Deretan kubah kecil memahkotai atap serambi lama di sekeliling mataf.") },
    ],
    steps: [
      { to: "kaaba-night-near", label: t("Down to the mataf", "Turun ke mataf"), x: 0.59, y: 0.62 },
      { to: "clock-street", label: t("Out to the Clock Tower plaza", "Keluar ke pelataran Menara Jam") },
    ],
  },
  {
    id: "haram-upper",
    place: "haram",
    time: "day",
    pano: "pano-haram-upper",
    start: 0.55,
    hotspots: [
      { x: 0.55, y: 0.24, title: t("The Kaaba", "Ka'bah"), text: t("Seen from the upper floor, the crowd turns around it like a slow tide.", "Dari lantai atas, jamaah berputar di sekelilingnya seperti pasang yang pelan.") },
      { x: 0.74, y: 0.6, title: t("The mataf", "Mataf"), text: t("The white marble court of tawaf. Each circuit begins in line with the Black Stone.", "Lantai marmer putih tempat tawaf. Setiap putaran dimulai sejajar Hajar Aswad.") },
    ],
    steps: [
      { to: "kaaba-near", label: t("Down to the Kaaba", "Turun ke Ka'bah"), x: 0.55, y: 0.45 },
      { to: "haram-gate-view", label: t("Outside, at the gate", "Di luar, di gerbang") },
    ],
  },
  { id: "haram-gate-view", place: "haram", time: "day", still: "haram-gate", steps: [{ to: "haram-upper", label: t("Go in", "Masuk") }] },
  {
    id: "kaaba-near",
    place: "kaaba",
    time: "day",
    still: "kaaba",
    steps: [
      { to: "kaaba-door-view", label: t("Closer, to the door", "Lebih dekat, ke pintunya") },
      { to: "kaaba-tower-view", label: t("Look up", "Menengadah") },
    ],
  },
  { id: "kaaba-door-view", place: "kaaba", time: "day", still: "kaaba-door", hotspots: [{ x: 0.65, y: 0.5, title: t("The door of the Kaaba", "Pintu Ka'bah"), text: t("Gold-plated, about two metres above the floor; opened for the washing of the Kaaba.", "Berlapis emas, sekitar dua meter di atas lantai; dibuka saat Ka'bah dicuci.") }], steps: [{ to: "kaaba-near", label: t("Step back", "Mundur") }] },
  { id: "kaaba-tower-view", place: "kaaba", time: "day", still: "kaaba-tower", hotspots: [{ x: 0.5, y: 0.18, title: t("The Clock Tower", "Menara Jam"), text: t("Its clock faces can be read from far across the city.", "Jam di keempat sisinya terbaca dari kejauhan di seluruh kota.") }], steps: [{ to: "clock-street", label: t("To the tower", "Ke menara") }] },
  { id: "kaaba-night-near", place: "kaaba", time: "night", still: "kaaba-night", steps: [{ to: "haram-night", label: t("Up to the roof", "Naik ke atap") }] },
  { id: "masa-hall", place: "safa", time: "day", still: "masa", hotspots: [{ x: 0.5, y: 0.66, title: t("The path of sa'i", "Jalur sa'i"), text: t("Seven lengths: Safa to Marwa counts as one, and the last ends at Marwa.", "Tujuh perjalanan: Safa ke Marwah dihitung satu, dan yang terakhir berakhir di Marwah.") }], steps: [{ to: "safa-hill", label: t("To the rock of Safa", "Ke batu Safa") }, { to: "haram-maghrib", label: t("Back to the mataf", "Kembali ke mataf") }] },
  { id: "safa-hill", place: "safa", time: "day", still: "safa", steps: [{ to: "masa-hall", label: t("Begin the walk", "Mulai berjalan") }] },
  {
    id: "makkah-above",
    place: "clock-tower",
    time: "day",
    pano: "pano-makkah-above",
    start: 0.5,
    caption: t("Makkah from high above the Haram", "Makkah dari ketinggian di atas Haram"),
    hotspots: [
      { x: 0.5, y: 0.62, title: t("Masjid al-Haram", "Masjidil Haram"), text: t("The white courts of the mosque, with the Kaaba at their centre.", "Pelataran putih masjid, dengan Ka'bah di tengahnya.") },
      { x: 0.82, y: 0.2, title: t("The mountains", "Pegunungan"), text: t("Makkah lies in a valley ringed by bare rock; the city climbs its slopes.", "Makkah berada di lembah yang dikelilingi bukit batu; kota memanjat lerengnya.") },
    ],
    steps: [{ to: "clock-street", label: t("Down to the plaza", "Turun ke pelataran") }],
  },
  { id: "clock-street", place: "clock-tower", time: "day", still: "clock", steps: [{ to: "makkah-above", label: t("See the city from above", "Lihat kota dari atas") }, { to: "clock-from-marwa", label: t("From the Marwa side", "Dari sisi Marwah") }] },
  { id: "clock-from-marwa", place: "clock-tower", time: "day", still: "clock-marwa", steps: [{ to: "clock-street", label: t("Back to the plaza", "Kembali ke pelataran") }] },
  { id: "makkah-night", place: "clock-tower", time: "night", still: "mak-night", steps: [{ to: "haram-night", label: t("Into the Haram", "Masuk ke Haram") }] },
  {
    id: "nour-mountain",
    place: "jabal-nour",
    time: "dawn",
    still: "jabal-nour",
    hotspots: [{ x: 0.5, y: 0.28, title: t("The Cave of Hira", "Gua Hira"), text: t("A small cave near the summit, where the first revelation came.", "Gua kecil di dekat puncak, tempat wahyu pertama turun.") }],
    steps: [
      { to: "nour-view", label: t("Climb, and look back", "Mendaki, lalu menoleh ke belakang"), x: 0.5, y: 0.45 },
      { to: "hira-cave-view", label: t("At the cave", "Di gua") },
    ],
  },
  { id: "nour-view", place: "jabal-nour", time: "day", pano: "pano-makkah-hill", start: 0.58, caption: t("Looking toward the city centre from the mountainside", "Memandang ke pusat kota dari lereng gunung"), hotspots: [{ x: 0.58, y: 0.3, title: t("The Clock Tower, far away", "Menara Jam di kejauhan"), text: t("The Haram lies at its foot, across the valley.", "Haram ada di kakinya, di seberang lembah.") }], steps: [{ to: "nour-mountain", label: t("Back down", "Turun") }] },
  { id: "hira-cave-view", place: "jabal-nour", time: "day", still: "hira-cave", steps: [{ to: "nour-view", label: t("Look out over Makkah", "Memandang Makkah") }] },
  { id: "arafat-view", place: "arafat", time: "day", still: "arafat", steps: [{ to: "arafat-hill", label: t("Up the Mount of Mercy", "Naik ke Jabal Rahmah") }] },
  { id: "arafat-hill", place: "arafat", time: "day", still: "arafat-crowd", steps: [{ to: "arafat-view", label: t("Step back", "Mundur") }] },
  { id: "mina-view", place: "mina", time: "day", still: "mina" },
  { id: "station-mak-hall", place: "station-mak", time: "day", still: "station-hall", steps: [{ to: "station-mak-platform", label: t("To the platform", "Ke peron") }] },
  { id: "station-mak-platform", place: "station-mak", time: "day", still: "station-platform" },
  { id: "jeddah-terminal", place: "jed-airport", time: "day", still: "jed-terminal" },
];

/** Which view a place opens on at each hour (else its first view). */
export const BY_TIME: Record<string, Partial<Record<TimeOfDay, string>>> = {
  nabawi: { dawn: "nabawi-day", day: "nabawi-day", dusk: "nabawi-evening", night: "nabawi-night" },
  haram: { dawn: "haram-upper", day: "haram-upper", dusk: "haram-maghrib", night: "haram-night" },
  kaaba: { night: "kaaba-night-near" },
  "clock-tower": { night: "makkah-night", dawn: "makkah-above", day: "makkah-above", dusk: "makkah-above" },
  baqi: { dusk: "baqi-wide" },
};

const byId = new Map(VIEWS.map((v) => [v.id, v]));

export const viewOf = (id: string) => byId.get(id);

/** The views of a place: authored, or made from its photographs. */
export function viewsOf(place: string, city: string): View[] {
  const own = VIEWS.filter((v) => v.place === place);
  if (own.length) return own;
  const stills = PLACE_STILLS[place] ?? [];
  if (!stills.length) return [];
  return stills.map((still, i) => ({
    id: `${place}~${i}`,
    place,
    time: "day" as const,
    still,
    steps: stills.length > 1 ? [{ to: `${place}~${(i + 1) % stills.length}`, label: t("Another view", "Pandangan lain") }] : undefined,
  }));
}

/** The view a place opens on at an hour. */
export function entryView(place: string, city: string, time: TimeOfDay): View | undefined {
  const views = viewsOf(place, city);
  const want = BY_TIME[place]?.[time];
  return (want ? views.find((v) => v.id === want) : undefined) ?? views.find((v) => v.time === time) ?? views[0];
}

/** Any view by id, including the ones made from photographs. */
export function findView(id: string, city: string): View | undefined {
  const v = byId.get(id);
  if (v) return v;
  const place = id.split("~")[0]!;
  return viewsOf(place, city).find((x) => x.id === id);
}

/** Places with something to step into. */
export const hasRoom = (place: string) => VIEWS.some((v) => v.place === place) || (PLACE_STILLS[place]?.length ?? 0) > 0;
