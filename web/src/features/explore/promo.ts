// What a place's spotlight shows: several pictures, each saying where it
// comes from, best first. Nothing is passed off as what it is not.
//   hotel     supplier photos → Commons photos naming the hotel → curated
//             hotel rooms and lobbies (labelled illustrations)
//   food      Commons photos naming the place → curated dishes of its kind
//             of food (labelled illustrations, with the dish named)
//   landmark  Commons photos naming it → real photos taken around it
//   place     (park, mall, attraction) the same as a landmark
//   …and when Commons has too little, renders from Niyvaru's own 3D model.
import type { CommonsPhoto } from "./commons";
import { words } from "./dayplan";
import { FOOD_POOL, HOTEL_POOL, type FoodGroup } from "./mediaPool";

export type PromoKind = "hotel" | "food" | "landmark" | "place";
export type MediaSource = "supplier" | "commons" | "nearby" | "illustration" | "render";
export type Media = { src: string; source: MediaSource; author?: string; license?: string; page?: string; dish?: { en: string; id: string } };

/** Walking minutes, as the API counts them (4.5 km/h, rounded up). */
export const walkMinutes = (m: number) => Math.max(1, Math.ceil(m / 75));

// Words that do not tell one place from another here.
const GENERIC = new Set([
  "hotel", "hotels", "suites", "suite", "inn", "residence", "residences", "resort", "tower", "towers", "plaza", "grand", "royal", "palace",
  "view", "haram", "harm", "nabawi", "nabawy", "makah", "maka", "mecca", "madinah", "madina", "medina", "munawarah", "munawara", "mukaramah",
  "zamzam", "apartments", "apartment", "furnished", "units", "unit", "golden", "gold", "house", "markaziyah", "central", "ajyad", "aziziyah",
  "dar", "dur", "bait", "beit", "taiba", "taibah", "saudi", "arabia", "new", "plus", "premium", "luxury", "rooms", "room", "hostel", "guest",
  "restaurant", "restaurants", "cafe", "cafeteria", "coffee", "kitchen", "food", "foods", "shop", "center", "centre", "market", "mall", "park",
  "garden", "branch", "mount", "jabal", "cave", "gate", "bab", "king", "city", "museum", "exhibition", "masjid", "mosque", "cemetery",
]);

/** The words that name a place (hyphens split: "Al-Hijra" gives "hijra"). */
export function nameWords(name: string): string[] {
  return words(name.replace(/-/g, " ")).filter((w) => !GENERIC.has(w));
}

/** All letters and digits, folded like words() but kept whole. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .replace(/(.)\1+/g, "$1");

/** Commons photos whose title carries every word of the name. */
export function named(name: string, photos: CommonsPhoto[]): CommonsPhoto[] {
  const need = nameWords(name);
  if (!need.length || !need.some((w) => w.length >= 4)) return [];
  return photos.filter((p) => {
    const hay = fold(p.title);
    return need.every((w) => hay.includes(w));
  });
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** `n` different items of a list, starting where the id points (stable). */
export function stableSlice<T>(list: T[], id: string, n: number): T[] {
  if (!list.length) return [];
  const start = hash(id) % list.length;
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(start + i) % list.length]!);
}

/** Which curated dishes suit a place to eat. */
export function foodGroup(kind: string, cuisine: string[] = []): FoodGroup {
  const c = cuisine.join(" ");
  if (kind === "cafe" || /coffee|tea|juice|dessert|breakfast|ice_cream|bakery/.test(c)) return "coffee";
  if (/pakistani|indian|chinese|indonesian|malaysian|asian|afghan|thai|bangladeshi|filipino/.test(c)) return "asian";
  if (kind === "fast_food" || /chicken|broast|burger|pizza|sandwich|fried/.test(c)) return "chicken";
  return "arab";
}

// Renders from Niyvaru's own 3D model, for when photos run short.
const RENDERS: Record<string, string[]> = {
  MAK: ["/media/makkah-dusk.webp", "/media/makkah-day.webp", "/media/makkah-night.webp"],
  MED: ["/media/madinah-dawn.webp", "/media/madinah-night.webp"],
  "jabal-nour": ["/media/nour-dawn.webp"],
  uhud: ["/media/uhud-dusk.webp"],
  shuhada: ["/media/uhud-dusk.webp"],
  rumah: ["/media/uhud-dusk.webp"],
};

const fromCommons = (p: CommonsPhoto, source: MediaSource): Media => ({ src: p.large, source, author: p.author, license: p.license, page: p.page });

export type PromoSubject = { kind: PromoKind; id: string; name: string; city: string; images?: string[]; poiKind?: string; cuisine?: string[]; foodText?: string };

/** Dishes of a group, those the place actually serves first (by name). */
function dishesFor(group: FoodGroup, id: string, text: string) {
  const all = stableSlice(FOOD_POOL.filter((f) => f.group === group), id, 99);
  const t = text.toLowerCase();
  const said = (f: (typeof FOOD_POOL)[number]) => {
    const d = f.dish.en.toLowerCase();
    if (d === "fried chicken") return /chicken|broast|ayam/.test(t);
    return t.includes(d.split(" ")[0]!);
  };
  return [...all.filter(said), ...all.filter((f) => !said(f))].slice(0, 4);
}

/** The pictures of a spotlight (at most `max`). `near` is what Commons has
 * around the place (null while unknown or unavailable). */
export function promoMedia(s: PromoSubject, near: CommonsPhoto[] | null, max = 6): Media[] {
  const out: Media[] = [];
  const own = (s.images ?? []).filter(Boolean);
  if (s.kind === "hotel" && own.length) return own.slice(0, max).map((src) => ({ src, source: "supplier" }));
  const exact = near ? named(s.name, near) : [];
  for (const p of exact.slice(0, max)) out.push(fromCommons(p, "commons"));
  if (s.kind === "hotel") {
    for (const p of stableSlice(HOTEL_POOL, s.id, 4)) if (out.length < Math.max(4, exact.length)) out.push({ src: p.src, source: "illustration", author: p.author, license: p.license, page: p.page });
    return out.slice(0, max);
  }
  if (s.kind === "food") {
    const group = foodGroup(s.poiKind ?? "restaurant", s.cuisine);
    for (const p of dishesFor(group, s.id, `${s.name} ${s.foodText ?? ""}`))
      if (out.length < Math.max(4, exact.length)) out.push({ src: p.src, source: "illustration", author: p.author, license: p.license, page: p.page, dish: p.dish });
    return out.slice(0, max);
  }
  // Landmarks and public places: real photos of the surroundings, at most
  // two per photographer (a series of one street is not a gallery).
  const taken = new Set(exact.map((p) => p.id));
  const per = new Map<string, number>();
  for (const p of exact) per.set(p.author, (per.get(p.author) ?? 0) + 1);
  for (const p of near ?? []) {
    if (out.length >= max) break;
    if (taken.has(p.id) || (per.get(p.author) ?? 0) >= 2) continue;
    per.set(p.author, (per.get(p.author) ?? 0) + 1);
    out.push(fromCommons(p, "nearby"));
  }
  if (out.length < 3) for (const src of RENDERS[s.id] ?? RENDERS[s.city] ?? []) if (out.length < max) out.push({ src, source: "render" });
  return out;
}
