import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clipToCircle, focusCity, LITE_FOCUS, type FocusGeo, type XZ } from "../src/features/explore/engine/focus";

type Geo = FocusGeo & { origin: [number, number]; buildings: { k: number; p: number[]; g?: 1 }[] };
const load = (f: string) => JSON.parse(readFileSync(new URL(`../public/explore/osm/${f}.json`, import.meta.url), "utf8")) as Geo;

// The scene frame (terrain.ts Frame): x = east, z = south, metres.
const frame = ([lat0, lon0]: [number, number]) => (lat: number, lon: number): XZ => [
  (lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180),
  -(lat - lat0) * 110574,
];
const pts = (p: number[]): XZ[] => {
  const out: XZ[] = [];
  for (let i = 0; i < p.length; i += 2) out.push([p[i]! / 10, p[i + 1]! / 10]);
  return out;
};

describe("clipToCircle", () => {
  const c: XZ = [0, 0];
  it("keeps a line inside whole and drops one outside", () => {
    expect(clipToCircle([[0, 0], [10, 0]], c, 100)).toEqual([[[0, 0], [10, 0]]]);
    expect(clipToCircle([[200, 0], [300, 0]], c, 100)).toEqual([]);
  });

  it("ends a line that leaves on the rim", () => {
    const [piece] = clipToCircle([[0, 0], [200, 0]], c, 100);
    expect(piece).toHaveLength(2);
    expect(piece![1]![0]).toBeCloseTo(100);
  });

  it("cuts a line through the disc to its chord, and one that leaves and comes back in two", () => {
    const [chord] = clipToCircle([[-200, 0], [200, 0]], c, 100);
    expect(chord![0]![0]).toBeCloseTo(-100);
    expect(chord![1]![0]).toBeCloseTo(100);
    const back = clipToCircle([[0, 0], [0, 300], [50, 300], [50, 0]], c, 100);
    expect(back).toHaveLength(2);
  });
});

describe("lite focus", () => {
  const geo = load("med");
  const xz = frame(geo.origin);
  const nabawi = xz(24.4684, 39.6112);
  const quba = xz(24.4393, 39.6173);
  const f = focusCity(geo, nabawi, LITE_FOCUS.MED!);

  it("draws a small part of Madinah, all of it inside the disc", () => {
    const share = (f.stats.kept + f.stats.heroes) / f.stats.buildings;
    expect(share).toBeLessThan(0.15);
    expect(share).toBeGreaterThan(0.03);
    geo.buildings.forEach((b, i) => {
      if (f.building(i) || f.hero(i)) for (const [x, z] of pts(b.p)) expect(Math.hypot(x - nabawi[0], z - nabawi[1])).toBeLessThanOrEqual(f.radius + 1e-6);
    });
  });

  it("keeps everything near the Prophet's Mosque", () => {
    geo.buildings.forEach((b, i) => {
      if (b.p.length < 6) return;
      const far = Math.max(...pts(b.p).map(([x, z]) => Math.hypot(x - nabawi[0], z - nabawi[1])));
      if (far < 1000) expect(f.building(i) || f.hero(i)).toBe(true);
    });
  });

  it("leaves Quba to its card, and points the rim toward it", () => {
    expect(f.inside(...quba)).toBe(false);
    const [rx, rz] = f.rim(...quba);
    expect(Math.hypot(rx - nabawi[0], rz - nabawi[1])).toBeCloseTo(f.radius);
    // The rim point lies on the way from the mosque to Quba.
    const along = ((rx - nabawi[0]) * (quba[0] - nabawi[0]) + (rz - nabawi[1]) * (quba[1] - nabawi[1])) / f.radius / Math.hypot(quba[0] - nabawi[0], quba[1] - nabawi[1]);
    expect(along).toBeCloseTo(1);
  });

  it("hands Makkah's Haram, Kaaba and clock tower to the full renderer", () => {
    const mak = load("mak");
    const haram = frame(mak.origin)(21.4225, 39.8262);
    const m = focusCity(mak, haram, LITE_FOCUS.MAK!);
    expect(m.stats.heroes).toBeGreaterThan(100);
    const kinds = new Set(mak.buildings.filter((_, i) => m.hero(i)).map((b) => mak.kinds[b.k]));
    expect(kinds.has("kaaba")).toBe(true);
    expect(kinds.has("clocktower")).toBe(true);
    expect((m.stats.kept + m.stats.heroes) / m.stats.buildings).toBeLessThan(0.25);
  });
});
