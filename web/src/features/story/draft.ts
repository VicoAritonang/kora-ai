// The trip draft: what the traveller chose while the story played, read
// back as one sentence and handed to the planner as a first message. The
// planner (Go package builder) prices it; nothing here has a price.
import { EMPTY_DRAFT, type Draft, type DraftPatch, type HotelBand, type Party } from "./types";

export function applyPatch(d: Draft, p: DraftPatch | undefined): Draft {
  if (!p) return d;
  const { wish, hotel, ...rest } = p;
  const next: Draft = { ...d, ...rest, hotels: { ...d.hotels }, wishes: [...d.wishes] };
  if (wish && !next.wishes.includes(wish)) next.wishes.push(wish);
  if (hotel) next.hotels[hotel.city] = { band: hotel.band, name: hotel.name, walk_m: hotel.walk_m };
  return next;
}

export function toggleWish(d: Draft, id: string): Draft {
  return { ...d, wishes: d.wishes.includes(id) ? d.wishes.filter((w) => w !== id) : [...d.wishes, id] };
}

/** How many choices are made (the canvas shows it filling). */
export function filled(d: Draft): number {
  return [d.first, d.nightsMak + d.nightsMed > 0, d.party, d.pace, d.hotels.MAK, d.hotels.MED, d.when, d.origin].filter(Boolean).length;
}

/** Hotel bands by walking distance to the mosque gates (metres). */
export const BANDS: Record<HotelBand, [number, number]> = { courtyard: [0, 300], near: [300, 800], value: [800, 3000] };

const PARTY = {
  en: { solo: "on my own", couple: "the two of us", family: "a family with children", parents: "with my elderly parents" },
  id: { solo: "sendiri", couple: "berdua", family: "sekeluarga dengan anak-anak", parents: "bersama orang tua yang sudah sepuh" },
} satisfies Record<"en" | "id", Record<Party, string>>;

const BAND = {
  en: { courtyard: "on the courtyard (under 300 m)", near: "a short walk away (300–800 m)", value: "further out, to save money (shuttle or taxi)" },
  id: { courtyard: "di pelataran (kurang dari 300 m)", near: "jalan kaki sebentar (300–800 m)", value: "lebih jauh agar hemat (shuttle atau taksi)" },
} satisfies Record<"en" | "id", Record<HotelBand, string>>;

export const partyLabel = (p: Party, locale: string) => PARTY[locale === "id" ? "id" : "en"][p];
export const bandLabel = (b: HotelBand, locale: string) => BAND[locale === "id" ? "id" : "en"][b];

/** The draft as the first message to the planner. `names` turns profile ids
 * into place names (in the reader's language). */
export function draftPrompt(d: Draft, locale: string, names: (id: string) => string, lead?: string): string {
  const id = locale === "id";
  const parts: string[] = [];
  const nights = d.nightsMak + d.nightsMed;
  const cityName = (c: "MAK" | "MED") => (c === "MAK" ? "Makkah" : "Madinah");
  const order: ("MAK" | "MED")[] = d.first === "MED" ? ["MED", "MAK"] : ["MAK", "MED"];
  const split = order
    .map((c) => ({ c, n: c === "MAK" ? d.nightsMak : d.nightsMed }))
    .filter((x) => x.n > 0)
    .map((x) => (id ? `${cityName(x.c)} ${x.n} malam` : `${x.n} nights in ${cityName(x.c)}`));
  const who = d.party ? partyLabel(d.party, locale) : null;
  if (lead) {
    parts.push(lead);
    const bits = [d.origin && (id ? `berangkat dari ${d.origin}` : `flying from ${d.origin}`), who, d.when && (id ? `pada ${d.when}` : `in ${d.when}`)].filter(Boolean);
    if (bits.length) parts.push(`${bits.join(", ")}.`.replace(/^./, (c) => c.toUpperCase()));
    if (split.length) parts.push(`${split.join(id ? ", lalu " : ", then ")}.`);
  } else if (id) {
    let s = "Saya ingin umrah";
    if (d.origin) s += ` dari ${d.origin}`;
    if (who) s += ` ${who}`;
    if (nights) s += `, ${nights} malam`;
    if (d.when) s += ` pada ${d.when}`;
    parts.push(`${s}.`);
    if (split.length) parts.push(`${d.first ? `${cityName(order[0]!)} dulu: ` : ""}${split.join(", lalu ")}.`);
    else if (d.first) parts.push(`${cityName(order[0]!)} dulu, lalu ${cityName(order[1]!)}.`);
  } else {
    let s = "I'd like to perform Umrah";
    if (d.origin) s += ` from ${d.origin}`;
    if (who) s += `, ${who}`;
    if (nights) s += `, ${nights} nights`;
    if (d.when) s += ` in ${d.when}`;
    parts.push(`${s}.`);
    if (split.length) parts.push(`${d.first ? `${cityName(order[0]!)} first: ` : ""}${split.join(", then ")}.`);
    else if (d.first) parts.push(`${cityName(order[0]!)} first, then ${cityName(order[1]!)}.`);
  }
  for (const c of order) {
    const h = d.hotels[c];
    if (!h) continue;
    const named = h.name ? (id ? `, misalnya ${h.name}` : `, for example ${h.name}`) : "";
    parts.push(id ? `Hotel di ${cityName(c)}: ${bandLabel(h.band, locale)}${named}.` : `Hotel in ${cityName(c)}: ${bandLabel(h.band, locale)}${named}.`);
  }
  if (d.pace) parts.push(id ? (d.pace === "calm" ? "Ritmenya tenang, banyak waktu di masjid." : "Ritmenya padat, ingin banyak ziarah.") : d.pace === "calm" ? "An unhurried pace, with most of the time at the mosque." : "A full pace, with plenty of ziyarah.");
  if (d.wishes.length) {
    const list = d.wishes.map(names).filter(Boolean).join(", ");
    parts.push(id ? `Tempat yang ingin dikunjungi: ${list}.` : `Places we want to visit: ${list}.`);
  }
  parts.push(id ? "Tolong susun paketnya." : "Please build the packages.");
  return parts.join(" ");
}

// ------------------------------------------------------- sharing a draft --

const KEYS = ["first", "nightsMak", "nightsMed", "party", "pace", "when", "origin"] as const;

/** The draft in a link (short: only what was chosen). */
export function encodeDraft(d: Draft): string {
  const o: Record<string, unknown> = {};
  for (const k of KEYS) if (d[k]) o[k] = d[k];
  if (d.wishes.length) o.w = d.wishes;
  if (Object.keys(d.hotels).length) o.h = d.hotels;
  return encodeURIComponent(JSON.stringify(o));
}

export function decodeDraft(s: string | null): Draft {
  if (!s) return EMPTY_DRAFT;
  try {
    const o = JSON.parse(decodeURIComponent(s)) as Record<string, unknown>;
    const d: Draft = { ...EMPTY_DRAFT, hotels: {}, wishes: [] };
    if (o.first === "MAK" || o.first === "MED") d.first = o.first;
    for (const k of ["nightsMak", "nightsMed"] as const) if (Number.isFinite(o[k])) d[k] = Math.max(0, Math.min(30, Math.round(Number(o[k]))));
    if (typeof o.party === "string" && ["solo", "couple", "family", "parents"].includes(o.party)) d.party = o.party as Party;
    if (o.pace === "calm" || o.pace === "full") d.pace = o.pace;
    if (typeof o.when === "string") d.when = o.when.slice(0, 40);
    if (typeof o.origin === "string") d.origin = o.origin.slice(0, 60);
    if (Array.isArray(o.w)) d.wishes = o.w.filter((x): x is string => typeof x === "string").slice(0, 20);
    const h = o.h as Draft["hotels"] | undefined;
    for (const c of ["MAK", "MED"] as const) {
      const x = h?.[c];
      if (x && (x.band === "courtyard" || x.band === "near" || x.band === "value")) d.hotels[c] = { band: x.band, name: typeof x.name === "string" ? x.name.slice(0, 80) : undefined, walk_m: Number.isFinite(x.walk_m) ? x.walk_m : undefined };
    }
    return d;
  } catch {
    return EMPTY_DRAFT;
  }
}
