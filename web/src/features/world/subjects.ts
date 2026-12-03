// Everything you can step into, as one kind of room: the landmarks (their
// authored views), and the places around them that make a stay: hotels,
// places to eat, markets, malls, museums and parks. And the doors out of
// each room: the next view, the landmark nearby, the best hotel nearby, a
// café, a market. Each door carries its own picture, so choosing where to
// go is looking at it. All from the explore profile (real places); hotel
// and food pictures without their own photos are labelled illustrations.
import type { ExploreHotel, ExplorePoi, ExploreProfile } from "@/lib/api/client";
import { HOTEL_POOL, FOOD_POOL } from "@/features/explore/mediaPool";
import { foodGroup, stableSlice } from "@/features/explore/promo";
import { metres, walkMinutes } from "@/features/story/build";
import { panoSrc, stillSrc, type StillId } from "@/features/story/media";
import type { Text } from "@/features/story/types";
import { entryView, findView, hasRoom, viewOf, type View } from "./rooms";

export const FOOD = new Set(["restaurant", "fast_food", "cafe", "food_court"]);
const PUBLIC = new Set(["mall", "attraction", "park"]);

export type SubjectKind = "hotel" | "food" | "place";
export type Subject = { id: string; kind: SubjectKind; city: "MAK" | "MED"; name: string; arabic?: string; lat: number; lon: number; hotel?: ExploreHotel; poi?: ExplorePoi };

/** "s:<id>" is a hotel or a real place; anything else is a landmark view. */
export const isSubjectToken = (token: string) => token.startsWith("s:");
export const subjectToken = (id: string) => `s:${id}`;

export function subjectOf(profile: ExploreProfile, token: string): Subject | null {
  const id = token.replace(/^s:/, "");
  const h = profile.hotels.find((x) => x.id === id);
  if (h && (h.city === "MAK" || h.city === "MED")) return { id, kind: "hotel", city: h.city, name: h.name, arabic: h.name_ar !== h.name ? h.name_ar : undefined, lat: h.lat, lon: h.lon, hotel: h };
  const p = profile.pois.find((x) => x.id === id);
  if (p && (p.city === "MAK" || p.city === "MED") && (FOOD.has(p.kind) || PUBLIC.has(p.kind)))
    return { id, kind: FOOD.has(p.kind) ? "food" : "place", city: p.city, name: p.name.en || p.name.ar || "", arabic: p.name.ar && p.name.ar !== p.name.en ? p.name.ar : undefined, lat: p.lat, lon: p.lon, poi: p };
  return null;
}

/** A hotel's or a dish's picture when it has none of its own (labelled). */
export function hotelPicture(h: ExploreHotel): { src: string; illustration: boolean } {
  const own = h.supplier?.mode === "live" ? h.supplier.images?.[0] : undefined;
  if (own) return { src: own, illustration: false };
  return { src: stableSlice(HOTEL_POOL.filter((p) => p.kind === "room"), h.id, 1)[0]!.src, illustration: true };
}

export function foodPictures(p: ExplorePoi, n = 4) {
  const group = foodGroup(p.kind, p.cuisine);
  const all = stableSlice(FOOD_POOL.filter((f) => f.group === group), p.id, 99);
  const said = (p.food?.en ?? "").toLowerCase() + " " + (p.cuisine ?? []).join(" ");
  const first = all.filter((f) => said.includes(f.dish.en.toLowerCase().split(" ")[0]!) || (f.dish.en === "Fried chicken" && /broast|chicken/.test(said)));
  return [...first, ...all.filter((f) => !first.includes(f))].slice(0, n);
}

/** One line of mood for a hotel, a place to eat or a public place. */
export function moodOf(s: Subject): Text {
  if (s.kind === "hotel") {
    const w = s.hotel!.walk_m;
    if (w < 300) return { en: "Down the lift, and you are on the courtyard.", id: "Turun lift, dan Anda sudah di pelataran." };
    if (w < 800) return { en: "An easy walk to every prayer.", id: "Jalan santai ke setiap salat." };
    return { en: "Quieter, a little further from the crowds.", id: "Lebih tenang, sedikit jauh dari keramaian." };
  }
  if (s.kind === "food") return s.poi!.food ?? { en: "A table between two prayers.", id: "Meja di antara dua waktu salat." };
  const n = s.name.toLowerCase();
  if (/date|tamr|تمور/.test(n)) return { en: "Ajwa, Sukkari, Safawi: dates to carry home.", id: "Ajwa, Sukkari, Safawi: kurma untuk dibawa pulang." };
  if (/museum|exhibition|متحف|معرض/.test(n) || s.poi!.kind === "attraction") return { en: "The city's past, in one quiet room.", id: "Masa lalu kota, dalam satu ruang yang tenang." };
  if (s.poi!.kind === "mall") return { en: "Gifts and errands, between the prayers.", id: "Oleh-oleh dan keperluan, di antara waktu salat." };
  return { en: "Shade and grass for a family afternoon.", id: "Teduh dan rumput untuk sore keluarga." };
}

// ---------------------------------------------------------------- doors --

export type DoorKind = "view" | "landmark" | "hotel" | "food" | "place";
export type Door = {
  token: string;
  kind: DoorKind;
  /** null: no picture (drawn as an ornamented arch). */
  image: string | null;
  illustration?: boolean;
  name: Text;
  /** A short fact: "3 min to the mosque", "SAR 15–35", "450 m". */
  note?: Text;
};

const viewImage = (v: View) => (v.pano ? panoSrc(v.pano, true) : v.still ? stillSrc(v.still as StillId, true) : null);
const nearest = <T extends { lat: number; lon: number }>(list: T[], at: [number, number], max = Infinity) =>
  list
    .map((x) => ({ x, d: metres(at, [x.lat, x.lon]) }))
    .filter((e) => e.d <= max)
    .sort((a, b) => a.d - b.d);

const minutes = (m: number): Text => ({ en: `${walkMinutes(m)} min walk`, id: `${walkMinutes(m)} menit jalan` });
const toMosque = (m: number, mosque: Text): Text =>
  typeof mosque === "string" ? mosque : { en: `${walkMinutes(m)} min to ${mosque.en}`, id: `${walkMinutes(m)} menit ke ${mosque.id}` };

/** The doors out of a room: what is next to see, and what is around it. */
export function doorsFrom(profile: ExploreProfile, token: string, time: string): Door[] {
  const out: Door[] = [];
  const seen = new Set<string>([token]);
  const push = (d: Door | null) => {
    if (!d || seen.has(d.token) || out.length >= 5) return;
    seen.add(d.token);
    out.push(d);
  };
  let at: [number, number];
  let city: "MAK" | "MED";
  let here: string | null = null;
  const subj = isSubjectToken(token) ? subjectOf(profile, token) : null;
  if (subj) {
    at = [subj.lat, subj.lon];
    city = subj.city;
  } else {
    const v = findView(token, "");
    const p = v && profile.places.find((x) => x.id === v.place);
    if (!v || !p || (p.city !== "MAK" && p.city !== "MED")) return [];
    at = [p.lat, p.lon];
    city = p.city;
    here = p.id;
    // First: the steps this view offers (another hour, closer, above).
    for (const s of v.steps ?? []) {
      const to = viewOf(s.to) ?? findView(s.to, city);
      if (!to) continue;
      const other = to.place !== v.place ? profile.places.find((x) => x.id === to.place) : undefined;
      push({ token: to.id, kind: other ? "landmark" : "view", image: viewImage(to), name: s.label, note: other ? minutes(metres(at, [other.lat, other.lon]) * 1.25) : undefined });
      if (out.length >= 2) break;
    }
  }
  const mosqueId = city === "MAK" ? "haram" : "nabawi";
  const mosque = profile.places.find((x) => x.id === mosqueId)!;
  // From a hotel or a café: back to the mosque, first.
  if (subj) {
    const v = entryView(mosqueId, city, time as never);
    const walk = subj.hotel?.walk_m ?? subj.poi?.mosque_edge_m ?? metres(at, [mosque.lat, mosque.lon]);
    if (v) push({ token: v.id, kind: "landmark", image: viewImage(v), name: mosque.name, note: minutes(walk) });
  }
  // The landmark nearest by.
  const landmarks = nearest(profile.places.filter((p) => p.city === city && p.id !== here && p.id !== mosqueId && p.kind !== "gate" && hasRoom(p.id)), at, 4000);
  for (const { x, d } of landmarks.slice(0, 1)) {
    const v = entryView(x.id, city, time as never);
    if (v) push({ token: v.id, kind: "landmark", image: viewImage(v), name: x.name, note: minutes(d * 1.25) });
  }
  // The best hotel nearby (stars first, then the walk).
  const hotels = nearest(profile.hotels.filter((h) => h.city === city && h.id !== subj?.id), at, 900)
    .sort((a, b) => (b.x.stars || 0) - (a.x.stars || 0) || a.x.walk_m - b.x.walk_m)
    .slice(0, 1);
  for (const { x } of hotels) {
    const pic = hotelPicture(x);
    push({ token: subjectToken(x.id), kind: "hotel", image: pic.src, illustration: pic.illustration, name: x.name, note: toMosque(x.walk_m, mosque.name) });
  }
  // A place to eat (with a price band), and a public place.
  const food = nearest(profile.pois.filter((p) => p.city === city && FOOD.has(p.kind) && p.price && p.id !== subj?.id && (p.name.en || p.name.ar)), at, 1200)[0];
  if (food) {
    const pic = foodPictures(food.x, 1)[0];
    push({ token: subjectToken(food.x.id), kind: "food", image: pic?.src ?? null, illustration: true, name: food.x.name.en || food.x.name.ar || "", note: { en: `SAR ${food.x.price![0]}–${food.x.price![1]}`, id: `SAR ${food.x.price![0]}–${food.x.price![1]}` } });
  }
  const pub = nearest(profile.pois.filter((p) => p.city === city && PUBLIC.has(p.kind) && p.name.en && p.id !== subj?.id), at, 2500)[0];
  if (pub) push({ token: subjectToken(pub.x.id), kind: "place", image: null, name: pub.x.name.en, note: minutes(pub.d * 1.25) });
  // Rooms with few neighbours still lead home.
  if (out.length < 3 && here !== mosqueId) {
    const v = entryView(mosqueId, city, time as never);
    if (v) push({ token: v.id, kind: "landmark", image: viewImage(v), name: mosque.name, note: minutes(metres(at, [mosque.lat, mosque.lon]) * 1.25) });
  }
  return out;
}

/** The ambient tour: a minute through each city, landmarks and the life
 * around them (a hotel, a café), ending at night. */
export function tourOf(profile: ExploreProfile, city: "MAK" | "MED"): string[] {
  const hotel = (near: [number, number]) =>
    nearest(profile.hotels.filter((h) => h.city === city && h.stars >= 4), near, 600).sort((a, b) => a.x.walk_m - b.x.walk_m)[0]?.x;
  const cafe = (near: [number, number]) => nearest(profile.pois.filter((p) => p.city === city && FOOD.has(p.kind) && p.price && p.name.en), near, 900)[0]?.x;
  const mosque = profile.places.find((p) => p.id === (city === "MAK" ? "haram" : "nabawi"))!;
  const at: [number, number] = [mosque.lat, mosque.lon];
  const h = hotel(at);
  const c = cafe(at);
  const life = [h && subjectToken(h.id), c && subjectToken(c.id)].filter(Boolean) as string[];
  return city === "MED"
    ? ["nabawi-day", "nabawi-above", "green-dome-close", ...life.slice(0, 1), "quba-front", "uhud-around", ...life.slice(1), "nabawi-evening", "nabawi-night"]
    : ["haram-upper", "kaaba-near", "kaaba-door-view", "masa-hall", ...life.slice(0, 1), "makkah-above", "nour-view", ...life.slice(1), "haram-maghrib", "haram-night"];
}
