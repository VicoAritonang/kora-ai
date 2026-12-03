// Stories built from what the site already knows: the prologue (script.ts)
// filled with the places' own words and numbers; a trip plan (a curated
// journey or the planner's itinerary) told day by day; a guided tour; one
// place or one hotel. Every number comes from the explore profile (the same
// data the 3D map and the API use); nothing is estimated here except
// straight-line distances, which say so.
import type { ExploreHotel, ExplorePlace, ExploreProfile, ExploreTour } from "@/lib/api/client";
import { resolvePlan, type Plan } from "@/features/explore/dayplan";
import { HOTEL_POOL } from "@/features/explore/mediaPool";
import { BANDS } from "./draft";
import { placeStills, type StillId } from "./media";
import { PROLOGUE } from "./script";
import type { City, Fact, HotelBand, Line, Scene, Shot, Story, Text, TimeOfDay } from "./types";

// ------------------------------------------------------------- geometry --

const R = 6371000;
const rad = Math.PI / 180;

/** Great-circle distance in metres between [lat, lon] points. */
export function metres(a: [number, number], b: [number, number]): number {
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function polylineMetres(points: number[][]): number {
  let d = 0;
  for (let i = 1; i < points.length; i++) d += metres(points[i - 1] as [number, number], points[i] as [number, number]);
  return d;
}

/** Walking minutes as the API counts them (4.5 km/h, rounded up). */
export const walkMinutes = (m: number) => Math.max(1, Math.ceil(m / 75));

export function fmtDistance(m: number, locale: string): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  const km = m >= 10000 ? (m / 1000).toFixed(0) : (m / 1000).toFixed(1).replace(/\.0$/, "");
  return `${locale === "id" ? km.replace(".", ",") : km} km`;
}

export function fmtMinutes(min: number, locale: string): string {
  if (min < 60) return locale === "id" ? `${min} menit` : `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return locale === "id" ? `${h} jam${m ? ` ${m} menit` : ""}` : `${h} h${m ? ` ${m} min` : ""}`;
}

// --------------------------------------------------------------- places --

/** Anything a scene can be about: a landmark, a real place (OSM) or a hotel. */
export type Subject = { id: string; city: string; name: Text; lat: number; lon: number; place?: ExplorePlace; hotel?: ExploreHotel };

export function subject(profile: ExploreProfile, id: string): Subject | null {
  const place = profile.places.find((p) => p.id === id);
  if (place) return { id, city: place.city, name: place.name, lat: place.lat, lon: place.lon, place };
  const hotel = profile.hotels.find((h) => h.id === id);
  if (hotel) return { id, city: hotel.city, name: hotel.name, lat: hotel.lat, lon: hotel.lon, hotel };
  const poi = profile.pois.find((p) => p.id === id);
  if (poi) return { id, city: poi.city, name: poi.name.en || poi.name.ar || id, lat: poi.lat, lon: poi.lon };
  return null;
}

const mosqueOf = (profile: ExploreProfile, city: string) => {
  const c = profile.cities.find((x) => x.id === city);
  return c?.mosque ? profile.places.find((p) => p.id === c.mosque) : undefined;
};

/** The numbers beside a scene: its curated path (distance and time from the
 * data), how far the place is from the city's main mosque, its own facts. */
export function sceneFacts(scene: Scene, profile: ExploreProfile, locale: string): Fact[] {
  const out: Fact[] = [...(scene.facts ?? [])];
  const path = scene.path ? profile.paths.find((p) => p.id === scene.path) : undefined;
  if (path) {
    const m = path.distance_m ?? polylineMetres(path.points);
    const exact = path.distance_m !== undefined;
    out.push({
      label: path.name,
      value: `${exact ? "" : "≈ "}${fmtDistance(m, locale)}`,
      note: path.note,
    });
    const min = path.minutes ?? (path.mode === "walk" ? walkMinutes(m) : undefined);
    if (min) out.push({ label: path.mode === "walk" ? { en: "On foot", id: "Jalan kaki" } : path.mode === "train" ? { en: "By train", id: "Dengan kereta" } : { en: "By car", id: "Dengan mobil" }, value: `${min}′` });
  }
  const s = scene.place ? subject(profile, scene.place) : null;
  if (s) {
    const mosque = mosqueOf(profile, s.city);
    if (mosque && mosque.id !== s.id && !path) {
      const m = metres([mosque.lat, mosque.lon], [s.lat, s.lon]);
      if (m > 120) out.push({ label: { en: `From ${mosque.name.en}`, id: `Dari ${mosque.name.id}` }, value: fmtDistance(m, locale), note: { en: "Straight line", id: "Garis lurus" } });
    }
    for (const f of s.place?.facts ?? []) out.push({ label: f, value: "" });
    if (s.hotel) {
      out.push({ label: { en: "To the mosque", id: "Ke masjid" }, value: fmtDistance(s.hotel.walk_m, locale), note: s.hotel.estimated ? { en: "Estimated from the map", id: "Perkiraan dari peta" } : undefined });
      out.push({ label: { en: "On foot", id: "Jalan kaki" }, value: `${walkMinutes(s.hotel.walk_m)}′` });
    }
  }
  return out.slice(0, 4);
}

/** The place's own words, read after the scene's lines. */
export function tellLines(scene: Scene, profile: ExploreProfile): Line[] {
  if (!scene.place || !scene.tell?.length) return [];
  const p = profile.places.find((x) => x.id === scene.place);
  if (!p) return [];
  return scene.tell.map((k) => ({ who: "rihla" as const, text: p[k] })).filter((l) => (typeof l.text === "string" ? l.text : l.text.en).trim());
}

/** The whole narration of a scene. */
export function linesOf(scene: Scene, profile: ExploreProfile): Line[] {
  return [...scene.lines, ...tellLines(scene, profile)];
}

// --------------------------------------------------------------- hotels --

export type BandPick = { band: HotelBand; count: number; sample: ExploreHotel | null };

/** Real hotels by distance band around the city's mosque, each band with
 * its best example (most stars, then nearest). */
export function hotelBands(profile: ExploreProfile, city: "MAK" | "MED"): BandPick[] {
  const all = profile.hotels.filter((h) => h.city === city && h.walk_m > 0);
  return (Object.keys(BANDS) as HotelBand[]).map((band) => {
    const [lo, hi] = BANDS[band];
    const inBand = all.filter((h) => h.walk_m >= lo && h.walk_m < hi);
    const ranked = [...inBand].sort((a, b) => (b.stars || 0) - (a.stars || 0) || a.walk_m - b.walk_m);
    return { band, count: inBand.length, sample: ranked[0] ?? null };
  });
}

// ------------------------------------------------------------- pictures --

const DEFAULT_TIME: Record<City, TimeOfDay> = { MAK: "dusk", MED: "dawn", HJZ: "day" };

const moves = ["in", "left", "out", "right", "up"] as const;

/** Shots of a place (its own pictures first; else the city's, said so). */
export function placeShots(id: string, city: string, n = 2): Shot[] {
  const { ids, own } = placeStills(id, city);
  return ids.slice(0, n).map((still: StillId, i) => ({ still, move: moves[i % moves.length], standIn: !own }));
}

const CITY_NAME: Record<string, { en: string; id: string }> = { MAK: { en: "Makkah", id: "Makkah" }, MED: { en: "Madinah", id: "Madinah" }, HJZ: { en: "The Hijaz", id: "Hijaz" } };
const cityName = (c: string): { en: string; id: string } => CITY_NAME[c] ?? CITY_NAME.HJZ!;
/** "Day 2 · Madinah" in both languages. */
const withCity = (lead: string | { en: string; id: string }, c: string): Text => {
  const n = cityName(c);
  return typeof lead === "string" ? { en: `${lead} · ${n.en}`, id: `${lead} · ${n.id}` } : { en: `${lead.en} · ${n.en}`, id: `${lead.id} · ${n.id}` };
};

// ------------------------------------------------------------- prologue --

export function prologue(): Story {
  return { id: "prologue", source: "prologue", title: { en: "A journey before the journey", id: "Perjalanan sebelum perjalanan" }, scenes: PROLOGUE };
}

// ----------------------------------------------------------------- plan --

/** The planner's first message for a plan (its days, in its words). */
export function planPrompt(plan: Plan, locale: string): string {
  const id = locale === "id";
  const days = plan.days
    .slice(0, 14)
    .map((d) => `${d.label}${d.area ? ` (${d.area})` : ""}: ${[d.title, ...d.acts.slice(0, 4)].filter(Boolean).join("; ")}`)
    .join(". ");
  return id ? `Saya ingin perjalanan seperti ini${plan.title ? ` — "${plan.title}"` : ""}. ${days}.` : `I'd like a journey like this${plan.title ? ` — "${plan.title}"` : ""}. ${days}.`;
}

/** A plan told day by day: each day opens on its first place, then each
 * place on the map gets its own scene; activities without a place are kept
 * and listed. A day that moves between the cities starts on the train. */
export function planStory(plan: Plan, profile: ExploreProfile, locale: string): Story {
  const routes = resolvePlan(plan, profile.places, profile.pois ?? []);
  const scenes: Scene[] = [];
  // A place told on an earlier day comes back briefly, with another picture.
  const told = new Map<string, number>();
  const first = routes[0];
  const firstStop = first?.stops[0]?.id;
  scenes.push({
    id: "plan-intro",
    city: (first?.city ?? "MAK") as City,
    time: plan.days[0]?.time ?? DEFAULT_TIME[(first?.city ?? "MAK") as City],
    kicker: { en: `Your plan · ${plan.days.length} days`, id: `Rencana Anda · ${plan.days.length} hari` },
    title: plan.title || { en: "Your journey", id: "Perjalanan Anda" },
    shots: firstStop ? placeShots(firstStop, first!.city, 1) : [{ still: "kaaba-night-wide", move: "in" }],
    lines: [
      { who: "rihla", text: { en: "This is your plan, day by day, with real photographs of every place in it.", id: "Inilah rencana Anda, hari demi hari, dengan foto asli setiap tempatnya." } },
      { who: "rihla", text: { en: "Tap ♡ on the places you most want, and adjust anything at the end before we price it.", id: "Ketuk ♡ di tempat yang paling Anda inginkan, dan ubah apa pun di akhir sebelum kita hitung." } },
    ],
  });
  plan.days.forEach((day, i) => {
    const route = routes[i]!;
    const city = route.city as City;
    if (route.transfer) {
      const to = route.transfer.to === "MAK" ? "Makkah" : "Madinah";
      const from = route.transfer.from === "MAK" ? "Makkah" : "Madinah";
      scenes.push({
        id: `d${i}-train`,
        city: "HJZ",
        time: "day",
        kicker: { en: `${day.label} · ${from} → ${to}`, id: `${day.label} · ${from} → ${to}` },
        title: { en: "The Haramain train", id: "Kereta Haramain" },
        path: "haramain",
        shots: [{ still: "station-platform", move: "left" }, { still: "station-hall", move: "up" }],
        lines: [
          { who: "rihla", text: { en: `Today you cross the Hijaz from ${from} to ${to}.`, id: `Hari ini Anda melintasi Hijaz dari ${from} ke ${to}.` } },
          ...(route.transfer.to === "MAK"
            ? [{ who: "rihla" as const, shot: 1, text: { en: "Put on ihram before boarding: the train passes the miqat without stopping.", id: "Kenakan ihram sebelum naik: kereta melewati miqat tanpa berhenti." } }]
            : []),
        ],
      });
    }
    const stop0 = route.stops[0]?.id;
    scenes.push({
      id: `d${i}`,
      city,
      time: day.time ?? DEFAULT_TIME[city],
      kicker: withCity(day.label, city),
      title: day.title || day.label,
      shots: stop0 ? placeShots(stop0, city, 1) : [{ still: city === "MED" ? "med-piazza" : city === "MAK" ? "haram-aerial" : "station-platform", move: "in", standIn: true }],
      lines: [
        { who: "rihla", text: day.body?.trim() || { en: `${day.label}: ${route.stops.length} places on the map.`, id: `${day.label}: ${route.stops.length} tempat di peta.` } },
      ],
      also: route.unmatched,
    });
    route.stops.forEach((st, k) => {
      const s = subject(profile, st.id);
      if (!s) return;
      const again = told.get(st.id) ?? 0;
      told.set(st.id, again + 1);
      const shots = placeShots(st.id, s.city, 4);
      const summary = s.place?.summary;
      scenes.push({
        id: `d${i}-s${k}`,
        city: (s.city as City) ?? city,
        time: day.time ?? DEFAULT_TIME[city],
        kicker: { en: `${day.label} · ${k + 1}/${route.stops.length}`, id: `${day.label} · ${k + 1}/${route.stops.length}` },
        title: s.name,
        place: st.id,
        tell: s.place && !again ? ["story", "tip"] : undefined,
        path: route.paths[st.id],
        shots: shots.length > 1 ? [...shots.slice(again % shots.length), ...shots.slice(0, again % shots.length)].slice(0, 2) : shots,
        // The plan's own words (catalogue names) as a chip; Rihla speaks in
        // the reader's language.
        facts: [{ label: { en: "On the plan", id: "Di rencana" }, value: st.act }],
        lines: [{ who: "rihla", text: summary ?? s.name }],
        ambience: city === "MED" ? (st.id === "uhud" || st.id === "shuhada" || st.id === "rumah" ? "UHUD" : "MED") : city === "MAK" ? "MAK" : undefined,
        walk: st.id === "uhud" ? "uhud-walk" : undefined,
      });
    });
  });
  scenes.push(endScene());
  return { id: "plan", source: "plan", title: plan.title || { en: "Your journey", id: "Perjalanan Anda" }, scenes, prompt: planPrompt(plan, locale) };
}

function endScene(): Scene {
  return PROLOGUE.find((s) => s.id === "end")!;
}

// ----------------------------------------------------------------- tour --

/** A guided tour (the profile's), one stop per scene, ending in its own
 * hand-off to the planner. */
export function tourStory(tour: ExploreTour, profile: ExploreProfile, locale: string): Story {
  const scenes: Scene[] = tour.steps.map((st, i) => {
    const s = subject(profile, st.target);
    const city = (s?.city ?? tour.city) as City;
    return {
      id: `t${i}`,
      city,
      time: st.time ?? DEFAULT_TIME[city],
      kicker: i === 0 ? tour.kicker : { en: `${tour.title.en} · ${i + 1}/${tour.steps.length}`, id: `${tour.title.id} · ${i + 1}/${tour.steps.length}` },
      title: s?.name ?? tour.title,
      place: st.target,
      path: st.path,
      shots: placeShots(st.target, city, 2),
      lines: [{ who: "rihla", text: st.say }],
      ambience: city === "MED" ? "MED" : city === "MAK" ? "MAK" : undefined,
      walk: st.target === "uhud" ? "uhud-walk" : undefined,
    };
  });
  scenes.push(endScene());
  return { id: `tour-${tour.id}`, source: "tour", title: tour.title, scenes, prompt: locale === "id" ? tour.handoff.id : tour.handoff.en };
}

// ---------------------------------------------------------- one place --

/** One place (from a link): the place, then a choice of stay nearby. */
export function placeStory(id: string, profile: ExploreProfile, locale: string): Story | null {
  const s = subject(profile, id);
  if (!s) return null;
  const city = (s.city === "MAK" || s.city === "MED" ? s.city : "HJZ") as City;
  const scenes: Scene[] = [];
  if (s.hotel) {
    const h = s.hotel;
    const pics = (h.supplier?.mode === "live" ? (h.supplier.images ?? []) : []).slice(0, 2);
    const illus = HOTEL_POOL.filter((p) => p.kind === "room").slice(0, 1);
    const mosque = mosqueOf(profile, h.city);
    scenes.push({
      id: "hotel",
      city,
      time: "dusk",
      kicker: h.area ? `Hotel · ${h.area}` : withCity("Hotel", city),
      title: h.name,
      place: h.id,
      shots: [
        ...(mosque ? placeShots(mosque.id, h.city, 1) : []),
        ...(pics.length
          ? pics.map((image) => ({ image, move: "in" as const }))
          : illus.map((p) => ({ image: p.src, author: p.author, license: p.license, page: p.page, illustration: true, move: "in" as const }))),
      ],
      lines: [
        { who: "rihla", text: { en: `${h.name}: ${walkMinutes(h.walk_m)} minutes on foot to the mosque, by the map.`, id: `${h.name}: ${walkMinutes(h.walk_m)} menit berjalan kaki ke masjid, menurut peta.` } },
        { who: "rihla", shot: 1, text: { en: "Rooms and prices are checked when Rihla builds your packages.", id: "Kamar dan harganya dicek saat Rihla menyusun paket Anda." } },
      ],
      ambience: city === "MED" ? "MED" : city === "MAK" ? "MAK" : undefined,
    });
    scenes.push(endScene());
    const name = h.name;
    const cn = city === "MAK" ? "Makkah" : "Madinah";
    return {
      id: `hotel-${id}`,
      source: "place",
      title: name,
      scenes,
      prompt: locale === "id" ? `Saya ingin menginap di ${name}, ${cn}. Tolong cek ketersediaan dan susunkan paket dengan hotel ini.` : `I'd like to stay at ${name} in ${cn}. Please check availability and build packages around this hotel.`,
    };
  }
  scenes.push({
    id: "place",
    city,
    time: DEFAULT_TIME[city],
    kicker: s.place ? cityName(city) : { en: "A place nearby", id: "Tempat di sekitar" },
    title: s.name,
    place: id,
    tell: s.place ? ["summary", "story", "tip"] : undefined,
    shots: placeShots(id, s.city, 3),
    lines: [],
    ambience: city === "MED" ? "MED" : city === "MAK" ? "MAK" : undefined,
    walk: id === "uhud" ? "uhud-walk" : undefined,
  });
  if (city === "MAK" || city === "MED") {
    const hotelScene = PROLOGUE.find((x) => x.id === (city === "MAK" ? "mak-hotel" : "med-hotel"))!;
    scenes.push({ ...hotelScene, next: undefined });
  }
  scenes.push(endScene());
  const nm = typeof s.name === "string" ? s.name : locale === "id" ? s.name.id : s.name.en;
  return {
    id: `place-${id}`,
    source: "place",
    title: s.name,
    scenes,
    prompt: locale === "id" ? `Saya ingin umrah dan mengunjungi ${nm}.` : `I'd like to perform Umrah and visit ${nm}.`,
  };
}
