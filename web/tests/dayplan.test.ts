import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { ExplorePlace } from "../src/lib/api/client";
import { dayPlanHref, readPlan, resolveDay, resolvePlan, type Plan } from "../src/features/explore/dayplan";
import { saudiJourneys } from "../src/lib/journeys-saudi";

// The places of the explorer profile that matter here (id and city only).
const MAK = ["haram", "kaaba", "safa", "marwa", "clock-tower", "jabal-nour", "hira-district", "jabal-thawr", "mina", "muzdalifah", "arafat", "mualla", "aisha", "station-mak"];
const MED = ["nabawi", "green-dome", "rawdah", "bab-salam", "baqi", "ghamamah", "quba", "qiblatain", "seven-mosques", "uhud", "shuhada", "rumah", "hejaz-museum", "miqat", "station-med", "airport-med"];
const places = [...MAK.map((id) => ({ id, city: "MAK" })), ...MED.map((id) => ({ id, city: "MED" }))] as unknown as ExplorePlace[];

const day = (acts: string[], extra: Partial<Plan["days"][number]> = {}) => ({ label: "Day 1", title: "", acts, ...extra });

describe("dayplan", () => {
  it("turns an Umrah into the Haram, the Kaaba and the sa'i path", () => {
    const r = resolveDay(day(["Perform Umrah at Masjid al-Haram (tawaf and sa'i)"]), places, null);
    expect(r.city).toBe("MAK");
    expect(r.stops.map((s) => s.id)).toEqual(["haram", "kaaba", "safa", "marwa"]);
    expect(r.paths).toEqual({ safa: "masa" });
    expect(r.unmatched).toEqual([]);
  });

  it("keeps the Hira museum apart from the mountain", () => {
    const r = resolveDay(day(["Hira Cultural District — Revelation Exhibition"]), places, null);
    expect(r.stops.map((s) => s.id)).toEqual(["hira-district"]);
  });

  it("lists what has no place on the map instead of guessing", () => {
    const r = resolveDay(day(["Madinah dates market (Ajwa, Sukkari, Safawi)", "Masjid al-Qiblatain"]), places, "MED");
    expect(r.stops.map((s) => s.id)).toEqual(["qiblatain"]);
    expect(r.unmatched).toEqual(["Madinah dates market (Ajwa, Sukkari, Safawi)"]);
  });

  it("starts a day with the train when the city changes", () => {
    const r = resolveDay(day(["Salam to the Prophet ﷺ, Abu Bakr and Umar (Bab al-Salam)"]), places, "MAK");
    expect(r.city).toBe("MED");
    expect(r.transfer).toEqual({ from: "MAK", to: "MED" });
  });

  it("falls back to the area, then to the day before", () => {
    expect(resolveDay(day(["Rest"], { area: "Madinah" }), places, "MAK").city).toBe("MED");
    expect(resolveDay(day(["Rest"]), places, "MED").city).toBe("MED");
  });

  it("answers what the landmarks lack with real places from OpenStreetMap", () => {
    const pois = [
      { id: "osm-1", city: "MED", kind: "attraction", name: { en: "As-Salaam Museum" } },
      { id: "osm-2", city: "MED", kind: "mall", name: { en: "Dates Market Madinah" } },
      { id: "osm-3", city: "MED", kind: "restaurant", name: { en: "Ajwa Restaurant" } },
    ];
    const r = resolveDay(day(["International Museum of the Prophet's Biography (As-Salam)", "Madinah dates market (Ajwa, Sukkari, Safawi)"]), places, "MED", pois);
    expect(r.stops.map((s) => s.id)).toEqual(["osm-1", "osm-2"]);
    expect(r.unmatched).toEqual([]);
  });

  it("maps every curated Saudi journey day to the map (with the real OSM places)", () => {
    const pois = ["med", "mak"].flatMap((c) => JSON.parse(readFileSync(new URL(`../../internal/explore/data/${c}.json`, import.meta.url), "utf8")));
    for (const j of saudiJourneys) {
      if (!/makkah|madinah/i.test(j.city)) continue;
      const plan: Plan = { title: j.title, days: j.chapters.map((c) => ({ label: c.day, title: c.title, body: c.body, time: c.time, acts: c.places })) };
      resolvePlan(plan, places, pois).forEach((r, i) => expect(r.stops.length, `${j.slug} day ${i + 1}`).toBeGreaterThan(0));
    }
  });

  it("round-trips a plan through the link", () => {
    const plan: Plan = { title: "Umrah ﷺ", days: [day(["Masjid Quba — pray two rak'ahs"], { time: "dawn", body: "Ṭawāf" })] };
    const href = dayPlanHref(plan, 0);
    const back = readPlan(new URL(href, "http://x").searchParams.get("plan"));
    expect(back).toEqual(plan);
    expect(readPlan("not-base64!")).toBeNull();
  });
});
