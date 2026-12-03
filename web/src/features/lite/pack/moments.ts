// The journey, moment by moment: what a first Umrah feels like, hour by
// hour, in the two cities and on the train between them. Each moment is one
// film or photograph filling the screen, the hour on the clock and a few
// words. Facts are the widely documented ones; numbers about the stay come
// from the stay chosen (its minutes, its side of the mosque).
import type { Chapter, City, Moment, Tx } from "./types";

const t = (en: string, id: string): Tx => ({ en, id });

const MAKKAH: Moment[] = [
  { id: "mk-arrive", city: "MAK", clock: "22:40", hour: "night", media: "v-arrive-night", place: "clock-tower",
    title: t("Makkah.", "Makkah."), line: t("The Clock Tower's light finds you before the city does.", "Cahaya Menara Jam menyambut sebelum kotanya terlihat.") },
  { id: "mk-stay", city: "MAK", clock: "23:00", hour: "night", media: "stay-abraj-clock", ask: "stay",
    title: t("Where will you wake up?", "Di mana Anda akan bangun?"), line: t("The walk to the mosque decides your days.", "Jarak ke masjid menentukan hari-hari Anda.") },
  { id: "mk-ihram", city: "MAK", clock: "23:30", hour: "night", media: "v-ihram-walk", place: "haram",
    title: t("In ihram, down to the courtyard", "Berihram, turun ke pelataran"), line: t("{min} minutes from the lobby of {stay}. The talbiyah, softly, among thousands of steps.", "{min} menit dari lobi {stay}. Talbiyah pelan di antara ribuan langkah.") },
  { id: "mk-first", city: "MAK", clock: "23:45", hour: "night", media: "v-kaaba-first", place: "kaaba",
    title: t("The first sight", "Pandangan pertama"), line: t("Many stop here for a moment, and pray.", "Banyak yang berhenti sejenak di sini, lalu berdoa.") },
  { id: "mk-tawaf", city: "MAK", clock: "00:10", hour: "night", media: "v-tawaf-close", place: "kaaba",
    title: t("Tawaf", "Tawaf"), line: t("Seven circuits, anticlockwise, each one beginning in line with the Black Stone.", "Tujuh putaran berlawanan arah jarum jam, masing-masing dimulai sejajar Hajar Aswad.") },
  { id: "mk-sai", city: "MAK", clock: "01:00", hour: "night", media: "masa", place: "safa", move: "up",
    title: t("Sa'i", "Sa'i"), line: t("Safa to Marwa, seven times, along a cool marble hall.", "Safa ke Marwah, tujuh kali, di sepanjang lorong marmer yang sejuk.") },
  { id: "mk-fajr", city: "MAK", clock: "05:05", hour: "dawn", media: "haram-minarets", mediaIfView: "kaaba-night-wide", place: "haram",
    title: t("Fajr", "Subuh"), line: t("The adhan reaches your room. {min} minutes, and you are in the rows.", "Azan Subuh terdengar sampai kamar. {min} menit, dan Anda sudah di saf.") },
  { id: "mk-above", city: "MAK", clock: "10:30", hour: "day", media: "v-haram-aerial", place: "haram",
    title: t("Midday, from above", "Siang, dari ketinggian"), line: t("White courts, and a circle that never stops turning.", "Pelataran putih, dan lingkaran yang tak pernah berhenti berputar.") },
  { id: "mk-table", city: "MAK", clock: "13:30", hour: "day", media: "dish-arab-01", table: "mak-halwani", move: "in",
    title: t("Lunch near the gate", "Makan siang dekat pintu"), line: t("{table}: {dish}. About SAR {sar} a person, {tmin} minutes from the courtyard.", "{table}: {dish}. Sekitar SAR {sar} per orang, {tmin} menit dari pelataran.") },
  { id: "mk-rest", city: "MAK", clock: "14:30", hour: "day", media: "clock", place: "clock-tower", move: "left",
    title: t("The afternoon rest", "Istirahat siang"), line: t("Back in your room at {stay}, {min} minutes away, before Asr.", "Kembali ke kamar di {stay}, {min} menit saja, sebelum Asar.") },
  { id: "mk-isha", city: "MAK", clock: "19:45", hour: "night", media: "v-kaaba-crowd", place: "kaaba",
    title: t("Isha", "Isya"), line: t("The rows close into rings around the Kaaba, facing it from every side.", "Saf menutup menjadi lingkaran di sekeliling Ka'bah, menghadapnya dari segala arah.") },
  { id: "mk-late", city: "MAK", clock: "01:30", hour: "night", media: "v-mataf-night", place: "kaaba",
    title: t("After midnight", "Lewat tengah malam"), line: t("The mataf never empties; these hours are often the calmest for tawaf.", "Mataf tak pernah kosong; jam-jam ini sering paling lapang untuk tawaf.") },
  { id: "mk-upper", city: "MAK", clock: "02:10", hour: "night", media: "v-mataf-above", place: "haram",
    title: t("From the upper floor", "Dari lantai atas"), line: t("When the mataf is full, tawaf goes on above it, ring over ring.", "Saat mataf penuh, tawaf berlanjut di atasnya, lingkar di atas lingkar.") },
  { id: "mk-nour", city: "MAK", clock: "06:20", hour: "dawn", media: "jabal-nour", place: "jabal-nour", move: "up",
    title: t("Jabal al-Nour, at first light", "Jabal Nur, saat fajar"), line: t("The Cave of Hira, near the summit, where the first revelation came.", "Gua Hira di dekat puncak, tempat wahyu pertama turun.") },
  { id: "mk-farewell", city: "MAK", clock: "21:30", hour: "night", media: "v-clock-night", place: "clock-tower",
    title: t("The farewell", "Perpisahan"), line: t("A last tawaf before you leave the city.", "Satu tawaf terakhir sebelum meninggalkan kota.") },
];

const RAIL: Moment = {
  id: "rail", city: "RAIL", clock: "09:00", hour: "day", media: "v-train",
  title: t("The Haramain train", "Kereta Haramain"), line: t("453 km to {to}, about 2 hours 15 minutes, up to 300 km/h across the desert.", "453 km ke {to}, sekitar 2 jam 15 menit, hingga 300 km/jam melintasi gurun."),
};

const MADINAH: Moment[] = [
  { id: "md-arrive", city: "MED", clock: "11:40", hour: "day", media: "med-piazza", place: "nabawi", move: "in",
    title: t("Madinah.", "Madinah."), line: t("A quieter city. The umbrellas are already open.", "Kota yang lebih tenang. Payung-payung sudah mekar.") },
  { id: "md-stay", city: "MED", clock: "12:00", hour: "day", media: "med-gate", ask: "stay",
    title: t("Where will you stay?", "Di mana Anda menginap?"), line: t("Close to the gates, or a little quieter.", "Dekat pintu masjid, atau sedikit lebih tenang.") },
  { id: "md-umbrellas", city: "MED", clock: "12:30", hour: "day", media: "med-umbrellas", place: "nabawi", move: "left",
    title: t("A roof of umbrellas", "Atap dari payung"), line: t("About 250 giant umbrellas open after sunrise and fold before dusk.", "Sekitar 250 payung raksasa mekar selepas matahari terbit dan terlipat menjelang senja.") },
  { id: "md-dome", city: "MED", clock: "12:45", hour: "day", media: "med-dome", place: "green-dome", move: "in",
    title: t("The Green Dome", "Kubah Hijau"), line: t("Beneath it, the resting place of the Prophet ﷺ. {min} minutes from {stay}.", "Di bawahnya, makam Nabi ﷺ. {min} menit dari {stay}.") },
  { id: "md-table", city: "MED", clock: "13:30", hour: "day", media: "med-arcade", table: "med-indonesia", move: "in",
    title: t("A taste of home", "Rasa rumah"), line: t("{table}: {dish}. About SAR {sar} a person, {tmin} minutes away.", "{table}: {dish}. Sekitar SAR {sar} per orang, {tmin} menit saja.") },
  { id: "md-baqi", city: "MED", clock: "16:50", hour: "dusk", media: "baqi-wide", place: "baqi",
    title: t("Jannat al-Baqi", "Jannatul Baqi"), line: t("Beside the mosque, where many of the Companions rest.", "Di samping masjid, tempat banyak sahabat dimakamkan.") },
  { id: "md-dusk", city: "MED", clock: "17:40", hour: "dusk", media: "med-dusk", place: "nabawi", move: "in",
    title: t("Maghrib at the Prophet's Mosque", "Magrib di Masjid Nabawi"), line: t("The courtyard fills from every gate as the sun goes down.", "Pelataran terisi dari setiap pintu saat matahari turun.") },
  { id: "md-night", city: "MED", clock: "21:00", hour: "night", media: "med-night-piazza", place: "nabawi", move: "left",
    title: t("Night on the courtyard", "Malam di pelataran"), line: t("The air cools; the marble stays cool under bare feet.", "Udara mendingin; marmer tetap sejuk di telapak kaki.") },
  { id: "md-rawdah", city: "MED", clock: "23:00", hour: "night", media: "med-prayer", place: "rawdah",
    title: t("The Rawdah", "Raudhah"), line: t("Entry is by a timed permit from the Nusuk app, booked ahead.", "Masuk dengan izin terjadwal dari aplikasi Nusuk, dipesan lebih dulu.") },
  { id: "md-quba", city: "MED", clock: "07:30", hour: "day", media: "quba", place: "quba", move: "out",
    title: t("Masjid Quba", "Masjid Quba"), line: t("Purify at your hotel, pray two rak'ahs here: rewarded like an Umrah (Ibn Majah).", "Bersuci di hotel, salat dua rakaat di sini: pahalanya seperti umrah (HR Ibnu Majah).") },
  { id: "md-uhud", city: "MED", clock: "09:00", hour: "day", media: "uhud", place: "uhud", move: "right",
    title: t("Mount Uhud", "Jabal Uhud"), line: t("The red mountain north of the city, and the martyrs at its foot.", "Gunung merah di utara kota, dan para syuhada di kakinya.") },
];

/** The whole journey, in the order the traveller chose. */
export function journey(first: City): Moment[] {
  return first === "MAK" ? [...MAKKAH, RAIL, ...MADINAH] : [...MADINAH, RAIL, ...MAKKAH];
}

export function chapters(first: City): Chapter[] {
  const a = first === "MAK" ? MAKKAH : MADINAH;
  const b = first === "MAK" ? MADINAH : MAKKAH;
  const name = (c: City) => (c === "MAK" ? t("Makkah", "Makkah") : t("Madinah", "Madinah"));
  return [
    { id: first, city: first, title: name(first), from: 0, to: a.length },
    { id: "RAIL", city: "RAIL", title: t("Train", "Kereta"), from: a.length, to: a.length + 1 },
    { id: first === "MAK" ? "MED" : "MAK", city: first === "MAK" ? "MED" : "MAK", title: name(first === "MAK" ? "MED" : "MAK"), from: a.length + 1, to: a.length + 1 + b.length },
  ];
}

export const ALL_MOMENTS: Moment[] = [...MAKKAH, RAIL, ...MADINAH];

/** How long a moment stays on screen. Questions wait for an answer (or
 * for Rihla's suggestion to be taken). */
export const holdOf = (m: Moment) => m.hold ?? (m.ask ? 0 : 8000);
