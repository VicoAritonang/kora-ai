// What is around a stay, in Niyvaru's shape: the public places a guest can
// reach on foot (mosques, tables, cafés, malls, gardens) and the landmarks
// of the two mosques, grouped the way a guest asks ("where do we eat?",
// "where is the nearest mosque?"), each with its distance and the side it
// lies on. The places come from the map (OSM) and are bundled (near.ts,
// generated): nothing is fetched.
//
// Distances on foot are the straight line times STREET (streets are never
// straight); they are labelled as estimates wherever they are shown.
import { GATES, LANDMARKS, SPOTS } from "./near";
import type { City, Stay, Truth, Tx } from "./types";

export type SpotKind = "mosque" | "food" | "quick" | "cafe" | "mall" | "park" | "landmark";

/** A public place near a stay (from the map). */
export type Spot = {
  id: string;
  city: City;
  kind: SpotKind;
  /** Latin name; empty when the map only has it in Arabic. */
  name: string;
  ar?: string;
  /** What is on the table, for places to eat. */
  food?: Tx;
  /** SAR per person, an estimate from the kind of place. */
  sar?: number[];
  /** Mosque size on the map (small, medium, large). */
  sub?: string;
  brand?: string;
  cuisine?: string;
  geo: [number, number];
};

/** A landmark of the two mosques (a site, a gate, a cemetery). */
export type Landmark = {
  id: string;
  city: City;
  kind: string;
  name: Tx;
  ar?: string;
  line?: Tx;
  tip?: Tx;
  geo: [number, number];
};

export type Group = "landmark" | "mosque" | "food" | "cafe" | "shop" | "park";

const t = (en: string, id: string): Tx => ({ en, id });

/** The groups, in the order a pilgrim needs them. */
export const GROUPS: { key: Group; title: Tx; one: Tx; glyph: string }[] = [
  { key: "landmark", title: t("The holy places", "Tempat-tempat mulia"), one: t("Landmark", "Landmark"), glyph: "۞" },
  { key: "mosque", title: t("Mosques for every prayer", "Masjid untuk setiap salat"), one: t("Mosque", "Masjid"), glyph: "◠" },
  { key: "food", title: t("Tables nearby", "Tempat makan"), one: t("Restaurant", "Restoran"), glyph: "◍" },
  { key: "cafe", title: t("Coffee between prayers", "Kopi di antara salat"), one: t("Café", "Kafe"), glyph: "◔" },
  { key: "shop", title: t("Malls and shops", "Mal dan belanja"), one: t("Mall", "Mal"), glyph: "◇" },
  { key: "park", title: t("Gardens and open air", "Taman dan ruang terbuka"), one: t("Garden", "Taman"), glyph: "❀" },
];

const GROUP_OF: Record<SpotKind, Group> = { mosque: "mosque", food: "food", quick: "food", cafe: "cafe", mall: "shop", park: "park", landmark: "landmark" };

/** Streets are not straight lines: the walk is about a quarter longer. */
export const STREET = 1.25;
const R = 6371000;
const rad = Math.PI / 180;

export function metres(a: [number, number], b: [number, number]) {
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Degrees clockwise from north. */
export function bearing(a: [number, number], b: [number, number]) {
  const y = Math.sin((b[1] - a[1]) * rad) * Math.cos(b[0] * rad);
  const x = Math.cos(a[0] * rad) * Math.sin(b[0] * rad) - Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos((b[1] - a[1]) * rad);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}

/** Minutes on foot at 4.5 km/h for a street distance, rounded up. */
export const walkMin = (streetM: number) => Math.max(1, Math.ceil(streetM / 75));

const COMPASS: Tx[] = [
  t("north", "utara"), t("north-east", "timur laut"), t("east", "timur"), t("south-east", "tenggara"),
  t("south", "selatan"), t("south-west", "barat daya"), t("west", "barat"), t("north-west", "barat laut"),
];
export const compass = (deg: number) => COMPASS[Math.round(deg / 45) % 8]!;

/** One entry of the list around a stay. */
export type Near = {
  id: string;
  group: Group;
  /** The title to show (never empty). */
  name: Tx;
  ar?: string;
  /** A short second line: the dish, the mosque's size, the landmark's line. */
  line?: Tx;
  tip?: Tx;
  sar?: number[];
  /** Street metres (estimate) and minutes on foot. */
  m: number;
  min: number;
  /** Degrees from north, as seen from the stay. */
  deg: number;
  geo: [number, number];
  /** A picture, when one honestly shows the place (or a labelled stand-in). */
  pic?: { id: string; truth: Truth };
  spot?: Spot;
  landmark?: Landmark;
};

const LANDMARK_PIC: Record<string, string> = {
  haram: "haram-aerial", kaaba: "kaaba", safa: "safa", marwa: "masa", "clock-tower": "clock",
  "gate-abdulaziz": "haram-gate", "gate-fahd": "haram-minarets", "gate-abdullah": "haram-night",
  nabawi: "med-piazza", "green-dome": "med-dome", rawdah: "med-prayer", "bab-salam": "med-gate", "gate-fahd-med": "med-umbrellas",
  baqi: "baqi-wide",
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
const DISH: Record<string, string[]> = {
  food: ["dish-arab-01", "dish-arab-02", "dish-arab-03", "dish-arab-04", "dish-arab-05", "dish-arab-06", "dish-arab-07", "dish-arab-08", "dish-arab-09", "dish-arab-10", "dish-asian-01", "dish-asian-02"],
  quick: ["dish-chicken-01", "dish-chicken-02", "dish-chicken-03", "dish-chicken-04", "dish-chicken-05"],
  cafe: ["dish-coffee-01", "dish-coffee-02", "dish-coffee-03", "dish-coffee-04"],
};

const SIZE: Record<string, Tx> = {
  small: t("A neighbourhood mosque", "Masjid lingkungan"),
  medium: t("A mosque for the quarter", "Masjid kawasan"),
  large: t("A large mosque", "Masjid besar"),
};

function fromSpot(s: Spot, from: [number, number]): Near {
  const straight = metres(from, s.geo);
  const m = Math.round((straight * STREET) / 10) * 10;
  const group = GROUP_OF[s.kind];
  const fallback = s.kind === "mosque" ? (SIZE[s.sub ?? ""] ?? SIZE.small!) : t(s.kind === "park" ? "A garden" : s.kind === "mall" ? "A mall" : "A place to eat", s.kind === "park" ? "Taman" : s.kind === "mall" ? "Mal" : "Tempat makan");
  const dishes = DISH[s.kind];
  return {
    id: s.id,
    group,
    name: s.name ? t(s.name, s.name) : fallback,
    ar: s.ar,
    line: s.food ?? (s.kind === "mosque" && s.name ? SIZE[s.sub ?? ""] : undefined),
    sar: s.sar,
    m,
    min: walkMin(m),
    deg: bearing(from, s.geo),
    geo: s.geo,
    pic: dishes ? { id: dishes[hash(s.id) % dishes.length]!, truth: "illustration" } : undefined,
    spot: s,
  };
}

function fromLandmark(l: Landmark, from: [number, number]): Near {
  const m = Math.round((metres(from, l.geo) * STREET) / 10) * 10;
  const pic = LANDMARK_PIC[l.id];
  return { id: l.id, group: "landmark", name: l.name, ar: l.ar, line: l.line, tip: l.tip, m, min: walkMin(m), deg: bearing(from, l.geo), geo: l.geo, pic: pic ? { id: pic, truth: "own" } : undefined, landmark: l };
}

/** Everything within `radius` metres (straight line) of a stay, grouped
 * and nearest first. */
export function around(stay: Stay, radius = 1000): { group: (typeof GROUPS)[number]; items: Near[] }[] {
  const out = new Map<Group, Near[]>();
  for (const s of SPOTS) {
    if (s.city !== stay.city || metres(stay.geo, s.geo) > radius) continue;
    const n = fromSpot(s, stay.geo);
    (out.get(n.group) ?? out.set(n.group, []).get(n.group)!).push(n);
  }
  for (const l of LANDMARKS) {
    if (l.city !== stay.city || metres(stay.geo, l.geo) > radius * 1.2) continue;
    const n = fromLandmark(l, stay.geo);
    (out.get("landmark") ?? out.set("landmark", []).get("landmark")!).push(n);
  }
  return GROUPS.filter((g) => out.get(g.key)?.length).map((g) => ({ group: g, items: out.get(g.key)!.sort((a, b) => a.m - b.m) }));
}

/** The gate a guest of this stay walks to: the nearest one. */
export function gateFor(stay: Stay): Landmark {
  const gates = LANDMARKS.filter((l) => l.city === stay.city && GATES.includes(l.id));
  return gates.sort((a, b) => metres(stay.geo, a.geo) - metres(stay.geo, b.geo))[0]!;
}

/** Any place by id (a spot or a landmark), for a walk to it. */
export function placeOf(id: string | undefined, from: [number, number]): Near | undefined {
  if (!id) return undefined;
  const s = SPOTS.find((x) => x.id === id);
  if (s) return fromSpot(s, from);
  const l = LANDMARKS.find((x) => x.id === id);
  return l ? fromLandmark(l, from) : undefined;
}

/** Places within `reach` metres of a line (the walk), with how far along it
 * (0..1) they are and which side they are on. Positions are local metres. */
export function alongside(points: [number, number][], xz: (lat: number, lon: number) => [number, number], city: City, reach = 70) {
  const segs: { ax: number; az: number; bx: number; bz: number; len: number; at: number }[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]!;
    const [bx, bz] = points[i]!;
    const len = Math.hypot(bx - ax, bz - az);
    segs.push({ ax, az, bx, bz, len, at: total });
    total += len;
  }
  const out: { spot: Spot; t: number; side: "left" | "right"; d: number }[] = [];
  for (const s of SPOTS) {
    if (s.city !== city) continue;
    const [px, pz] = xz(s.geo[0], s.geo[1]);
    let best = { d: Infinity, t: 0, cross: 0 };
    for (const g of segs) {
      if (g.len === 0) continue;
      const u = Math.max(0, Math.min(1, ((px - g.ax) * (g.bx - g.ax) + (pz - g.az) * (g.bz - g.az)) / (g.len * g.len)));
      const qx = g.ax + u * (g.bx - g.ax);
      const qz = g.az + u * (g.bz - g.az);
      const d = Math.hypot(px - qx, pz - qz);
      if (d < best.d) best = { d, t: (g.at + u * g.len) / total, cross: (g.bx - g.ax) * (pz - g.az) - (g.bz - g.az) * (px - g.ax) };
    }
    // x grows east, z grows south: a positive cross product is on the right.
    if (best.d <= reach) out.push({ spot: s, t: best.t, side: best.cross > 0 ? "right" : "left", d: best.d });
  }
  return out.sort((a, b) => a.t - b.t);
}
