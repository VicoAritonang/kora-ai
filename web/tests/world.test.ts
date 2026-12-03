import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PANOS, STILLS } from "../src/features/story/media";
import { BY_TIME, entryView, findView, VIEWS, viewsOf } from "../src/features/world/rooms";
import { projector } from "../src/features/world/cityMap";

const root = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const go = readFileSync(root("../internal/explore/saudi.go"), "utf8");
const placeIds = new Set([...go.matchAll(/ID:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]));

describe("the world's places", () => {
  it("has every panorama on disk in both sizes", () => {
    for (const id of Object.keys(PANOS)) {
      expect(existsSync(root(`public/story/${id}.webp`)), id).toBe(true);
      expect(existsSync(root(`public/story/${id}-sm.webp`)), id).toBe(true);
    }
  });

  it("shows only real pictures, of real places, with steps that lead somewhere", () => {
    const ids = new Set(VIEWS.map((v) => v.id));
    expect(ids.size).toBe(VIEWS.length);
    for (const v of VIEWS) {
      expect(placeIds.has(v.place), `${v.id} → ${v.place}`).toBe(true);
      expect(!!v.pano !== !!v.still, `${v.id}: one picture`).toBe(true);
      if (v.pano) expect(v.pano in PANOS, v.id).toBe(true);
      if (v.still) expect(v.still in STILLS, v.id).toBe(true);
      for (const s of v.steps ?? []) expect(ids.has(s.to), `${v.id} → ${s.to}`).toBe(true);
      for (const h of v.hotspots ?? []) {
        expect(h.x).toBeGreaterThan(0);
        expect(h.x).toBeLessThan(1);
        expect(h.y).toBeGreaterThan(0);
        expect(h.y).toBeLessThan(1);
      }
    }
    for (const [place, times] of Object.entries(BY_TIME)) for (const id of Object.values(times)) expect(findView(id!, "")?.place, `${place}: ${id}`).toBe(place);
  });

  it("opens each place on the view of the hour", () => {
    expect(entryView("haram", "MAK", "dusk")!.id).toBe("haram-maghrib");
    expect(entryView("haram", "MAK", "night")!.id).toBe("haram-night");
    expect(entryView("nabawi", "MED", "dusk")!.id).toBe("nabawi-evening");
    expect(entryView("nabawi", "MED", "day")!.pano).toBeUndefined();
  });

  it("makes views from photographs for places without authored ones", () => {
    const v = viewsOf("seven-mosques", "MED");
    expect(v).toEqual([]);
    const shuhada = viewsOf("shuhada", "MED");
    expect(shuhada.length).toBeGreaterThan(0);
    expect(findView(shuhada[0]!.id, "MED")?.still).toBe(shuhada[0]!.still);
  });
});

describe("the city map", () => {
  it("projects like the OSM extract (metres east and south of the origin)", () => {
    const p = projector([24.4684, 39.6112]);
    expect(p.xz(24.4684, 39.6112).map((v) => v + 0)).toEqual([0, 0]);
    const [x, z] = p.xz(24.4393, 39.6173);
    expect(Math.round(x)).toBe(618);
    expect(Math.round(z)).toBe(3218);
    const [lat, lon] = p.ll(x, z);
    expect(lat).toBeCloseTo(24.4393, 6);
    expect(lon).toBeCloseTo(39.6173, 6);
  });
});
