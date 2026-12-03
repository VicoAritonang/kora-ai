// A trip's days on the 3D map. A curated journey (its chapters) or a
// planner itinerary (its days) is turned into one map route per day:
// which city, which places in what order, which curated path to draw, and
// whether the day starts with a move between the cities. Activities that
// have no place on the map are kept and listed as such (never guessed).
import type { ExplorePlace } from "@/lib/api/client";
import type { TimeOfDay } from "./engine/sky";
import type { CityId } from "./store";

export type PlanDay = { label: string; title: string; body?: string; time?: TimeOfDay; acts: string[]; area?: string };
export type Plan = { title: string; days: PlanDay[] };
export type DayStop = { id: string; act: string };
export type DayRoute = {
  city: CityId;
  stops: DayStop[];
  /** Curated paths (profile ids) drawn after the stop they belong to. */
  paths: Record<string, string>;
  unmatched: string[];
  /** The day begins by travelling between the two cities. */
  transfer: { from: CityId; to: CityId } | null;
};

type Rule = { re: RegExp; ids: string[]; path?: { after: string; id: string } };

// Ordered: within an activity, stops keep this order. English catalogue
// names first, with the Indonesian spellings travellers type.
const RULES: Rule[] = [
  { re: /umrah|umroh|tawaf|thawaf|sa'?i\b/i, ids: ["haram", "kaaba", "safa", "marwa"], path: { after: "safa", id: "masa" } },
  { re: /masjid\s*al-?haram|masjidil\s*haram|\bthe haram\b|at the haram|quran (study )?circle/i, ids: ["haram"] },
  { re: /clock tower|abraj/i, ids: ["clock-tower"] },
  { re: /hira cultural|revelation exhibition/i, ids: ["hira-district"] },
  { re: /hira\b(?! cultural)|jabal al-?no?ur|jabal nur|gua hira/i, ids: ["jabal-nour"] },
  { re: /thawr|tsur/i, ids: ["jabal-thawr"] },
  { re: /\bmina\b/i, ids: ["mina"] },
  { re: /muzdalifah/i, ids: ["muzdalifah"] },
  { re: /arafat|arafah|jabal al-?rahmah/i, ids: ["arafat"] },
  { re: /mu'?alla|\bma'?la\b/i, ids: ["mualla"] },
  { re: /masjid aisha|aisyah|tan'?im/i, ids: ["aisha"] },
  { re: /nabawi|prophet'?s mosque/i, ids: ["nabawi"] },
  { re: /raw?u?dah|raudhah/i, ids: ["rawdah"] },
  { re: /bab al-?salam|salam to the prophet|green dome|kubah hijau/i, ids: ["bab-salam", "green-dome"] },
  { re: /baqi'?/i, ids: ["baqi"] },
  { re: /quba walk|mamsha quba/i, ids: ["nabawi", "quba"], path: { after: "nabawi", id: "quba-walk" } },
  { re: /\bquba\b/i, ids: ["quba"] },
  { re: /qiblatain/i, ids: ["qiblatain"] },
  { re: /seven mosques|khandaq|masjid tujuh/i, ids: ["seven-mosques"] },
  { re: /uhud|martyrs|syuhada|shuhada/i, ids: ["shuhada", "uhud", "rumah"] },
  { re: /ghamamah/i, ids: ["ghamamah"] },
  { re: /hejaz railway|hijaz railway|anbariyah/i, ids: ["hejaz-museum"] },
  { re: /dhul hulayfah|dzulhulaifah|bir ali|masjid al-?miqat/i, ids: ["miqat"] },
  { re: /madinah airport|bandara madinah/i, ids: ["airport-med"] },
  { re: /makkah (haramain )?station|stasiun (haramain )?makkah/i, ids: ["station-mak"] },
  { re: /madinah (haramain )?station|stasiun (haramain )?madinah/i, ids: ["station-med"] },
];

// Words too common to identify a place on their own.
const STOP = new Set([
  "the", "and", "of", "al", "el", "an", "as", "ar", "at", "in", "on", "to", "for", "by", "with", "visit", "tour", "museum", "masjid", "mosque",
  "international", "king", "city", "centre", "center", "park", "street", "road", "hotel", "complex", "holy", "prophet", "makkah", "madinah",
  "glorious", "two", "pray", "walk", "evening", "morning", "trip", "day", "historic", "district", "open", "after", "men",
]);

/** Name words, folded: no diacritics, hyphens or apostrophes, doubled
 * letters collapsed ("As-Salaam" and "As-Salam" both give "assalam"). */
export function words(s: string): string[] {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`-]/g, "")
    .replace(/(.)\1+/g, "$1")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

type Poi = { id: string; city: string; kind: string; name: { en: string; ar?: string } };

/** A real place (OSM) whose distinctive name words all appear in the
 * activity: the best such match, or null. */
function matchPoi(act: string, pois: Poi[]): Poi | null {
  const a = new Set(words(act));
  let best: { p: Poi; score: number } | null = null;
  for (const p of pois) {
    if (p.kind === "restaurant" || p.kind === "fast_food" || p.kind === "cafe" || p.kind === "hotel") continue;
    const w = words(p.name.en ?? "");
    if (!w.length || !w.every((x) => a.has(x))) continue;
    const score = w.join("").length;
    if (!best || score > best.score) best = { p, score };
  }
  return best && best.score >= 3 ? best.p : null;
}

/** The map route of one day. `prev` is the city the day before ended in.
 * `pois` (real places from OSM) answer activities the landmarks do not. */
export function resolveDay(day: PlanDay, places: ExplorePlace[], prev: CityId | null, pois: Poi[] = []): DayRoute {
  const byId = new Map<string, { city: string }>(places.map((p) => [p.id, p]));
  const stops: DayStop[] = [];
  const paths: Record<string, string> = {};
  const unmatched: string[] = [];
  const seen = new Set<string>();
  for (const act of day.acts) {
    let hit = false;
    for (const r of RULES) {
      if (!r.re.test(act)) continue;
      for (const id of r.ids) {
        if (!byId.has(id)) continue;
        hit = true;
        if (seen.has(id)) continue;
        seen.add(id);
        stops.push({ id, act });
      }
      if (r.path && byId.has(r.path.after)) paths[r.path.after] = r.path.id;
    }
    if (!hit) {
      const p = matchPoi(act, pois);
      if (p) {
        hit = true;
        byId.set(p.id, p);
        if (!seen.has(p.id)) {
          seen.add(p.id);
          stops.push({ id: p.id, act });
        }
      }
    }
    if (!hit) unmatched.push(act);
  }
  // The day's city: where most of its places are; else what the text says;
  // else where the traveller already is.
  const count: Record<string, number> = {};
  for (const s of stops) {
    const c = byId.get(s.id)!.city;
    count[c] = (count[c] ?? 0) + 1;
  }
  const text = `${day.area ?? ""} ${day.title} ${day.body ?? ""} ${day.acts.join(" ")}`;
  let city = (Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] as CityId | undefined) ?? null;
  if (!city) {
    if (/madinah|medina/i.test(day.area ?? "")) city = "MED";
    else if (/makkah|mecca/i.test(day.area ?? "")) city = "MAK";
    else if (/madinah|medina/i.test(text)) city = "MED";
    else if (/makkah|mecca/i.test(text)) city = "MAK";
    else if (/jeddah|jiddah/i.test(text)) city = "HJZ";
    else city = prev ?? "MAK";
  }
  const here = stops.filter((s) => byId.get(s.id)!.city === city);
  for (const s of stops) if (!here.includes(s) && !unmatched.includes(s.act)) unmatched.push(s.act);
  const moved = !!prev && prev !== city && (prev === "MAK" || prev === "MED") && (city === "MAK" || city === "MED");
  const transfer = moved ? { from: prev!, to: city } : null;
  return { city, stops: here, paths, unmatched, transfer };
}

/** All days of a plan, each knowing the city the day before ended in. */
export function resolvePlan(plan: Plan, places: ExplorePlace[], pois: Poi[] = []): DayRoute[] {
  const out: DayRoute[] = [];
  let prev: CityId | null = null;
  for (const d of plan.days) {
    const r = resolveDay(d, places, prev, pois);
    out.push(r);
    prev = r.city;
  }
  return out;
}

// ------------------------------------------------------------- the link --

const b64url = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** The explorer link that opens a plan on a given day. */
export function dayPlanHref(plan: Plan, day = 0): string {
  // Bodies make links long; keep them short (the map tells the rest).
  const slim: Plan = {
    title: plan.title.slice(0, 120),
    days: plan.days.map((d) => ({ ...d, body: d.body?.slice(0, 280), acts: d.acts.slice(0, 8).map((a) => a.slice(0, 120)) })),
  };
  return `/explore?plan=${b64url(JSON.stringify(slim))}&day=${day}`;
}

const TIMES = new Set(["dawn", "day", "dusk", "night"]);

/** Reads a plan from the link (null when it is missing or malformed). */
export function readPlan(param: string | null): Plan | null {
  if (!param) return null;
  try {
    const raw = JSON.parse(unb64url(param)) as Plan;
    if (!raw || !Array.isArray(raw.days) || raw.days.length === 0) return null;
    return {
      title: String(raw.title ?? ""),
      days: raw.days.slice(0, 40).map((d) => ({
        label: String(d.label ?? ""),
        title: String(d.title ?? ""),
        body: d.body ? String(d.body) : undefined,
        time: TIMES.has(String(d.time)) ? d.time : undefined,
        area: d.area ? String(d.area) : undefined,
        acts: Array.isArray(d.acts) ? d.acts.map(String).slice(0, 12) : [],
      })),
    };
  } catch {
    return null;
  }
}
