// "Ask Rihla" inside the story, without a language model: a question is
// read by rules (places named, what is asked: hotels, food, distance, a
// radius, a tour) and turned into one explore command, which the API
// resolves by code (POST /explore/resolve: real distances, real hotels and
// places). A model can replace `readAsk` later behind the same shape: it
// only has to return commands.
import type { ExploreCommand, ExploreProfile } from "@/lib/api/client";
import { words } from "@/features/explore/dayplan";
import { nameWords } from "@/features/explore/promo";

/** Other ways travellers name the landmarks (Indonesian and English). */
const ALIASES: Record<string, string[]> = {
  haram: ["haram", "masjidil haram", "masjid al haram", "grand mosque", "masjidilharam"],
  kaaba: ["kabah", "ka'bah", "kaaba", "kakbah"],
  nabawi: ["nabawi", "masjid nabawi", "prophet's mosque", "prophets mosque", "masjid nabi"],
  "green-dome": ["kubah hijau", "green dome"],
  rawdah: ["raudhah", "rawdah", "raudah", "roudhoh"],
  "clock-tower": ["menara jam", "clock tower", "abraj", "zamzam tower"],
  "jabal-nour": ["jabal nur", "jabal nour", "jabal al nour", "gua hira", "hira", "cave of hira"],
  "jabal-thawr": ["jabal tsur", "thawr", "tsur"],
  arafat: ["arafah", "arafat", "jabal rahmah"],
  mina: ["mina"],
  muzdalifah: ["muzdalifah"],
  safa: ["safa", "shofa", "sai", "sa'i"],
  marwa: ["marwa", "marwah"],
  quba: ["quba", "kuba"],
  qiblatain: ["qiblatain", "kiblatain"],
  uhud: ["uhud", "jabal uhud"],
  baqi: ["baqi", "baqi'", "jannatul baqi"],
  "station-mak": ["stasiun makkah", "makkah station"],
  "station-med": ["stasiun madinah", "madinah station"],
  "airport-med": ["bandara madinah", "madinah airport"],
  "jed-airport": ["bandara jeddah", "jeddah airport"],
  aisha: ["masjid aisyah", "tanim", "tan'im", "aisha"],
  "seven-mosques": ["masjid tujuh", "seven mosques", "khandaq"],
  "hejaz-museum": ["museum hijaz", "hejaz railway", "hijaz railway"],
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’`]/g, "'");

/** Landmarks named in the text, in the order they appear. */
export function namedPlaces(text: string, profile: ExploreProfile): string[] {
  return placesAt(text, profile).map((h) => h.id);
}

/** Landmarks named in the text with where they appear (folded text). */
function placesAt(text: string, profile: ExploreProfile): { id: string; at: number }[] {
  const t = ` ${fold(text).replace(/[^a-z0-9' ]+/g, " ")} `;
  const hits: { id: string; at: number; len: number }[] = [];
  for (const p of profile.places) {
    const names = [...(ALIASES[p.id] ?? []), p.name.en, p.name.id].map(fold).filter((n) => n.length >= 3);
    for (const n of names) {
      const at = t.indexOf(` ${n} `) >= 0 ? t.indexOf(` ${n} `) : t.indexOf(` ${n}`);
      if (at >= 0) {
        hits.push({ id: p.id, at, len: n.length });
        break;
      }
    }
  }
  // Longest name wins at the same spot ("masjid nabawi" over "nabawi").
  hits.sort((a, b) => a.at - b.at || b.len - a.len);
  const out: { id: string; at: number }[] = [];
  for (const h of hits) if (!out.some((o) => o.id === h.id)) out.push({ id: h.id, at: h.at });
  // The Kaaba is inside the Haram: asking about both means the Kaaba.
  return out.some((o) => o.id === "kaaba") ? out.filter((o) => o.id !== "haram") : out;
}

/** A hotel named in the text (all its distinctive words present). */
export function namedHotel(text: string, profile: ExploreProfile): string | null {
  const have = new Set(words(text));
  let best: { id: string; n: number } | null = null;
  for (const h of profile.hotels) {
    // Only the words that tell this hotel apart ("Haram", "Tower" do not).
    const w = nameWords(h.name);
    if (!w.length || !w.every((x) => have.has(x))) continue;
    const n = w.join("").length;
    if ((w.length >= 2 || n >= 7) && (!best || n > best.n)) best = { id: h.id, n };
  }
  return best?.id ?? null;
}

const HOTEL = /\b(hotel|hotels|menginap|nginap|inap|penginapan|stay|sleep|tidur|kamar|room)\b/;
const FOOD = /\b(makan|makanan|food|eat|restoran|restaurant|resto|kopi|coffee|cafe|kafe|sarapan|breakfast|lunch|dinner|kuliner|albaik|kabsa|kabsah|mandi|shawarma|syawarma)\b/;
const ROUTE = /\b(jarak|jauh|far|rute|route|menit|minutes|berapa lama|how long|jalan ke|walk to|get to|ke sana|dari .+ ke|from .+ to)\b/;
const RADIUS = /(\d+(?:[.,]\d+)?)\s*(km|kilometer|m|meter)\b/;
const TOUR = /\b(tur|tour|keliling|jelajah|show me around)\b/;
const NEAR = /\b(dekat|terdekat|close|closest|near|nearest|selangkah|walking)\b/;

/** One command for a question, or a search when nothing else fits. */
export function readAsk(text: string, profile: ExploreProfile, here: { city: "MAK" | "MED" | "HJZ"; focus?: string }): ExploreCommand {
  const t = fold(text);
  const places = namedPlaces(text, profile);
  const cityOf = (id?: string) => profile.places.find((p) => p.id === id)?.city;
  const city = (cityOf(places[0]) as "MAK" | "MED" | undefined) ?? (here.city === "HJZ" ? "MAK" : here.city);
  const mosque = profile.cities.find((c) => c.id === city)?.mosque;
  const target = places[0] ?? (here.focus && cityOf(here.focus) === city ? here.focus : mosque);
  const stars = /bintang\s*5|5\s*star|five.star|\bmewah\b|luxury/.test(t) ? 5 : /bintang\s*4|4\s*star|four.star/.test(t) ? 4 : undefined;
  const hotel = namedHotel(text, profile);

  if (hotel) return { op: "fly", target: hotel, zoom: "street" };
  if (TOUR.test(t) && !HOTEL.test(t) && !FOOD.test(t)) return { op: "tour", tour: city === "MED" ? "madinah" : "makkah" };
  const r = t.match(RADIUS);
  if (r && /\b(sekitar|radius|around|within|dalam|keliling)\b/.test(t)) {
    const n = Number(r[1]!.replace(",", "."));
    const m = r[2]!.startsWith("k") ? n * 1000 : n;
    if (FOOD.test(t)) return { op: "food", city, target, radius_m: Math.round(m) };
    if (HOTEL.test(t)) return { op: "hotels", city, target, radius_m: Math.round(m), min_stars: stars, limit: 6 };
    return { op: "radius", city, target, radius_m: Math.max(100, Math.min(5000, Math.round(m))) };
  }
  if (HOTEL.test(t)) return { op: "hotels", city, target, max_walk_m: NEAR.test(t) ? 500 : undefined, min_stars: stars, limit: 5 };
  if (FOOD.test(t)) {
    const cuisine = /kopi|coffee|cafe|kafe/.test(t) ? "coffee" : /albaik|ayam|chicken|broast/.test(t) ? "chicken" : /kabsa|kabsah|mandi|arab/.test(t) ? "arab" : undefined;
    return { op: "food", city, target, radius_m: 700, cuisine };
  }
  if (ROUTE.test(t) && places.length) {
    let [a, b] = places;
    // "to Uhud from the Nabawi": the place after "from" is where you start.
    if (b) {
      const at = placesAt(text, profile);
      const fromAt = ` ${t.replace(/[^a-z0-9' ]+/g, " ")} `.search(/ (from|dari) /);
      if (fromAt >= 0 && at[0]!.at < fromAt && at[1]!.at > fromAt) [a, b] = [b, a];
    }
    const from = b ? a! : here.focus && cityOf(here.focus) === city && here.focus !== a ? here.focus : mosque;
    const to = b ? b : a!;
    if (from && to && from !== to) return { op: "route", city, from, to, mode: /mobil|taksi|taxi|car|drive/.test(t) ? "car" : "walk" };
  }
  if (places.length) return { op: "fly", city: cityOf(places[0]), target: places[0], zoom: "close" };
  return { op: "search", query: text.slice(0, 120), city };
}
