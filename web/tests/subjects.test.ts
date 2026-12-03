import { describe, expect, it } from "vitest";
import type { ExploreProfile } from "../src/lib/api/client";
import { doorsFrom, isSubjectToken, moodOf, subjectOf, subjectToken, tourOf } from "../src/features/world/subjects";
import { findView } from "../src/features/world/rooms";

const txt = (en: string, id = en) => ({ en, id });
const place = (id: string, city: string, lat: number, lon: number, kind = "site") =>
  ({ id, city, kind, model: "", name: txt(id), lat, lon, summary: txt(""), story: txt(""), tip: txt("") }) as ExploreProfile["places"][number];

// Madinah around the Prophet's Mosque (real ids and coordinates).
const profile = {
  cities: [{ id: "MED", name: txt("Madinah"), mosque: "nabawi", lat: 24.4684, lon: 39.6112 }],
  places: [place("nabawi", "MED", 24.4684, 39.6112, "mosque"), place("green-dome", "MED", 24.4672, 39.6113), place("baqi", "MED", 24.4673, 39.6164, "cemetery"), place("quba", "MED", 24.4393, 39.6173, "mosque")],
  hotels: [
    { id: "h-near", city: "MED", name: "Dar Al-Taqwa Hotel", area: "", stars: 5, walk_m: 190, lat: 24.4665, lon: 39.6105 },
    { id: "h-far", city: "MED", name: "Far Inn", area: "", stars: 3, walk_m: 2600, lat: 24.45, lon: 39.6 },
  ],
  pois: [
    { id: "f-1", city: "MED", kind: "fast_food", name: { en: "Al Baik" }, lat: 24.467, lon: 39.6095, food: txt("Fried chicken", "Ayam goreng"), price: [15, 35], mosque_edge_m: 210, has_building: true },
    { id: "m-1", city: "MED", kind: "mall", name: { en: "Dates Market Madinah" }, lat: 24.4705, lon: 39.6085, mosque_edge_m: 466, has_building: true },
    { id: "q-1", city: "MED", kind: "mosque", name: { en: "Some mosque" }, lat: 24.47, lon: 39.61, has_building: true },
  ],
  paths: [],
  tours: [],
  areas: [],
  walks: [],
} as unknown as ExploreProfile;

describe("rooms beyond the landmarks", () => {
  it("knows hotels, places to eat and public places, and nothing else", () => {
    expect(subjectOf(profile, "s:h-near")?.kind).toBe("hotel");
    expect(subjectOf(profile, "s:f-1")?.kind).toBe("food");
    expect(subjectOf(profile, "s:m-1")?.kind).toBe("place");
    expect(subjectOf(profile, "s:q-1")).toBeNull();
    expect(isSubjectToken(subjectToken("h-near"))).toBe(true);
    expect(isSubjectToken("nabawi-day")).toBe(false);
  });

  it("gives each a line of mood from what it is", () => {
    expect(JSON.stringify(moodOf(subjectOf(profile, "s:h-near")!))).toMatch(/pelataran/);
    expect(JSON.stringify(moodOf(subjectOf(profile, "s:m-1")!))).toMatch(/Ajwa/);
    expect(moodOf(subjectOf(profile, "s:f-1")!)).toEqual(txt("Fried chicken", "Ayam goreng"));
  });
});

describe("the doors out of a room", () => {
  it("from a landmark: its own next views first, then the life around it", () => {
    const doors = doorsFrom(profile, "nabawi-day", "day");
    expect(doors.length).toBeLessThanOrEqual(5);
    expect(doors[0]!.token).toBe("green-dome-close");
    expect(doors.map((d) => d.kind)).toEqual(expect.arrayContaining(["hotel", "food", "place"]));
    const hotel = doors.find((d) => d.kind === "hotel")!;
    expect(hotel.token).toBe("s:h-near");
    expect(hotel.illustration).toBe(true);
    expect(doors.find((d) => d.kind === "food")!.note).toEqual({ en: "SAR 15–35", id: "SAR 15–35" });
    for (const d of doors) if (!d.token.startsWith("s:")) expect(findView(d.token, "MED"), d.token).toBeTruthy();
  });

  it("from a hotel: back to the mosque first, never to itself", () => {
    const doors = doorsFrom(profile, "s:h-near", "dusk");
    expect(doors[0]!.kind).toBe("landmark");
    expect(findView(doors[0]!.token, "MED")!.place).toBe("nabawi");
    expect(doors[0]!.note).toEqual({ en: "3 min walk", id: "3 menit jalan" });
    expect(doors.some((d) => d.token === "s:h-near")).toBe(false);
  });

  it("plays a city's tour through landmarks and the life between them", () => {
    const tour = tourOf(profile, "MED");
    expect(tour[0]).toBe("nabawi-day");
    expect(tour.at(-1)).toBe("nabawi-night");
    expect(tour).toContain("s:h-near");
    expect(tour).toContain("s:f-1");
  });
});
