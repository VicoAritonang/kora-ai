// The places a day of an Umrah plan goes to, so the day can be drawn on the
// map instead of read: the two mosques, the ziarah sites, the stations.
// Coordinates are the explorer's (internal/explore/saudi.go). A day's words
// (from the planner) are matched to places by keywords.
import type { ItineraryDay } from "@/lib/api/client";
import type { City, Tx } from "@/features/lite/pack";

export type Place = { id: string; city: City; name: Tx; geo: [number, number]; pic: string; re: RegExp; far?: boolean };

const t = (en: string, id: string): Tx => ({ en, id });

export const PLACES: Place[] = [
  { id: "haram", city: "MAK", name: t("Masjid al-Haram", "Masjidil Haram"), geo: [21.4225, 39.8262], pic: "kaaba-night", re: /haram|tawaf|umrah|umroh|ka'?bah|kaaba|sa'?i|safa|marwa|prayer|salat|shalat|ibadah|worship/ },
  { id: "mualla", city: "MAK", name: t("Jannat al-Mu'alla", "Jannatul Ma'la"), geo: [21.4323, 39.8288], pic: "haram-aerial", re: /mu'?alla|ma'?la/ },
  { id: "jabal-nour", city: "MAK", name: t("Jabal al-Nour · Hira", "Jabal Nur · Gua Hira"), geo: [21.4576, 39.8593], pic: "jabal-nour", re: /hira|nour|jabal nur|\bnur\b|revelation|wahyu/, far: true },
  { id: "jabal-thawr", city: "MAK", name: t("Jabal Thawr", "Jabal Tsur"), geo: [21.3772, 39.8497], pic: "jabal-nour", re: /thawr|tsur|tsaur/, far: true },
  { id: "mina", city: "MAK", name: t("Mina", "Mina"), geo: [21.4133, 39.8933], pic: "mina", re: /\bmina\b|jamarat/, far: true },
  { id: "muzdalifah", city: "MAK", name: t("Muzdalifah", "Muzdalifah"), geo: [21.3836, 39.9364], pic: "mina", re: /muzdalif/, far: true },
  { id: "arafat", city: "MAK", name: t("Arafat · Jabal al-Rahmah", "Arafah · Jabal Rahmah"), geo: [21.3549, 39.9841], pic: "arafat", re: /arafa|rahmah/, far: true },
  { id: "aisha", city: "MAK", name: t("Masjid Aisha (Tan'im)", "Masjid Aisyah (Tan'im)"), geo: [21.4677, 39.8013], pic: "haram-minarets", re: /aisha|aisyah|tan'?im|tanaim/, far: true },
  { id: "station-mak", city: "MAK", name: t("Makkah Haramain Station", "Stasiun Haramain Makkah"), geo: [21.4095, 39.7935], pic: "station-platform", re: /train|kereta|haramain|rail/, far: true },
  { id: "nabawi", city: "MED", name: t("Masjid an-Nabawi", "Masjid Nabawi"), geo: [24.4684, 39.6112], pic: "med-dome", re: /nabawi|prophet'?s mosque|rawdah|raudhah|raudah|salat|shalat|prayer|ibadah|worship|ziarah makam|green dome/ },
  { id: "baqi", city: "MED", name: t("Jannat al-Baqi", "Jannatul Baqi"), geo: [24.4673, 39.616], pic: "baqi-wide", re: /baqi/ },
  { id: "quba", city: "MED", name: t("Masjid Quba", "Masjid Quba"), geo: [24.4393, 39.6173], pic: "quba", re: /quba/, far: true },
  { id: "qiblatain", city: "MED", name: t("Masjid al-Qiblatain", "Masjid Qiblatain"), geo: [24.4842, 39.579], pic: "qiblatain", re: /qiblat/, far: true },
  { id: "seven-mosques", city: "MED", name: t("The Seven Mosques", "Masjid Tujuh"), geo: [24.477, 39.593], pic: "med-arcade", re: /seven mosques|tujuh|khandaq|sab'?ah/, far: true },
  { id: "uhud", city: "MED", name: t("Mount Uhud · the martyrs", "Jabal Uhud · Syuhada"), geo: [24.5013, 39.6125], pic: "uhud", re: /uhud|syuhada|shuhada|martyr|rumah|archer/, far: true },
  { id: "hejaz-museum", city: "MED", name: t("Hejaz Railway Museum", "Museum Kereta Hijaz"), geo: [24.463, 39.601], pic: "med-arcade", re: /hejaz|hijaz|museum/, far: true },
  { id: "miqat", city: "MED", name: t("Dhul Hulayfah", "Dzulhulaifah (Bir Ali)"), geo: [24.4133, 39.5436], pic: "med-umbrellas", re: /hulayfah|hulaifah|bir ali|miqat/, far: true },
  { id: "station-med", city: "MED", name: t("Madinah Haramain Station", "Stasiun Haramain Madinah"), geo: [24.4645, 39.681], pic: "station-platform", re: /train|kereta|haramain|rail/, far: true },
  { id: "airport-med", city: "MED", name: t("Madinah Airport", "Bandara Madinah"), geo: [24.5534, 39.7051], pic: "med-dusk", re: /airport|bandara|fly home|pulang|depart|return flight|penerbangan pulang/, far: true },
];

const MOSQUE: Record<City, string> = { MAK: "haram", MED: "nabawi" };

export const placeById = (id: string) => PLACES.find((p) => p.id === id);

/** The city a day is spent in. */
export function cityOfDay(d: ItineraryDay): City {
  return /madinah|medina|nabawi/i.test(`${d.area ?? ""}`) ? "MED" : /makkah|mecca/i.test(d.area ?? "") ? "MAK" : /madinah|medina|nabawi/i.test(`${d.title} ${d.summary ?? ""}`) ? "MED" : "MAK";
}

export type Stop = { place: Place; act: string; n: number };

/** Each activity of a day, as the place it happens (when there is one),
 * in order; the mosque of the city when nothing else matches. */
export function stopsOf(d: ItineraryDay): Stop[] {
  const city = cityOfDay(d);
  const pool = PLACES.filter((p) => p.city === city);
  const out: Stop[] = [];
  const acts = d.activities.length ? d.activities : [d.title];
  acts.forEach((a) => {
    const s = a.toLowerCase();
    // The specific place first: a ziarah site, then the mosque.
    const hit = pool.filter((p) => p.id !== MOSQUE[city]).find((p) => p.re.test(s)) ?? pool.find((p) => p.id === MOSQUE[city] && p.re.test(s));
    if (hit && !out.some((o) => o.place.id === hit.id)) out.push({ place: hit, act: a, n: out.length + 1 });
  });
  if (out.length === 0) out.push({ place: placeById(MOSQUE[city])!, act: acts[0] ?? d.title, n: 1 });
  return out;
}

/** Whether the day moves between the cities (the train). */
export const isMove = (d: ItineraryDay, prev?: ItineraryDay) => !!prev && cityOfDay(prev) !== cityOfDay(d);
