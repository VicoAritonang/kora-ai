import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { ExploreProfile } from "../src/lib/api/client";
import { applyPatch, decodeDraft, draftPrompt, encodeDraft } from "../src/features/story/draft";
import { readAsk, namedPlaces } from "../src/features/story/intent";
import { FOOTAGE, PLACE_STILLS, STILLS, type StillId } from "../src/features/story/media";
import { PROLOGUE, resolveNext } from "../src/features/story/script";
import { hotelBands, linesOf, planStory, sceneFacts, tourStory, placeStory, metres } from "../src/features/story/build";
import { EMPTY_DRAFT } from "../src/features/story/types";

const root = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const txt = (en: string, id = en) => ({ en, id });

// A small profile with the shapes the story uses (real ids and coordinates).
const place = (id: string, city: string, lat: number, lon: number, name: string, kind = "site") =>
  ({ id, city, kind, model: "", name: txt(name), lat, lon, summary: txt(`${name} summary`), story: txt(`${name} story`), tip: txt(`${name} tip`) }) as ExploreProfile["places"][number];
const profile = {
  cities: [
    { id: "MAK", name: txt("Makkah"), mosque: "haram", lat: 21.4225, lon: 39.8262 },
    { id: "MED", name: txt("Madinah"), mosque: "nabawi", lat: 24.4684, lon: 39.6112 },
    { id: "HJZ", name: txt("Hijaz"), lat: 22.75, lon: 39.55 },
  ],
  places: [
    place("haram", "MAK", 21.4225, 39.8262, "Masjid al-Haram", "mosque"),
    place("kaaba", "MAK", 21.4225, 39.8262, "The Kaaba"),
    place("safa", "MAK", 21.4218, 39.8274, "Safa"),
    place("marwa", "MAK", 21.4254, 39.8272, "Marwa"),
    place("jabal-nour", "MAK", 21.4576, 39.8617, "Jabal al-Nour & the Cave of Hira", "mountain"),
    place("nabawi", "MED", 24.4684, 39.6112, "Masjid an-Nabawi", "mosque"),
    place("quba", "MED", 24.4393, 39.6173, "Masjid Quba", "mosque"),
    place("uhud", "MED", 24.5031, 39.6136, "Mount Uhud", "mountain"),
  ],
  hotels: [
    { id: "h-1", city: "MAK", name: "Dar Al Tawhid InterContinental", area: "", stars: 5, walk_m: 180, lat: 21.42, lon: 39.82 },
    { id: "h-2", city: "MAK", name: "Swissotel Al Maqam", area: "", stars: 5, walk_m: 420, lat: 21.42, lon: 39.82 },
    { id: "h-3", city: "MAK", name: "Aziziyah Inn", area: "", stars: 3, walk_m: 2100, lat: 21.41, lon: 39.86 },
    { id: "h-4", city: "MAK", name: "Small Guest House", area: "", stars: 0, walk_m: 150, lat: 21.42, lon: 39.82 },
  ],
  pois: [],
  paths: [{ id: "masa", city: "MAK", from: "safa", to: "marwa", mode: "walk", name: txt("The Mas'a"), points: [[21.4218, 39.8274], [21.4254, 39.8272]], distance_m: 450, minutes: 6, note: txt("One length") }],
  tours: [{ id: "makkah", city: "MAK", title: txt("Your first Umrah"), kicker: txt("Tour"), steps: [{ target: "haram", zoom: "wide", say: txt("Here it is"), hold: 6 }], handoff: txt("Plan my Umrah", "Rencanakan umrah saya") }],
  areas: [],
  walks: [],
} as unknown as ExploreProfile;

describe("story media", () => {
  it("has both sizes of every photograph on disk", () => {
    for (const id of Object.keys(STILLS)) {
      expect(existsSync(root(`public/story/${id}.webp`)), id).toBe(true);
      expect(existsSync(root(`public/story/${id}-sm.webp`)), id).toBe(true);
    }
  });

  it("credits every photograph and every piece of footage", () => {
    for (const [id, c] of Object.entries(STILLS)) {
      expect(c.author, id).not.toBe("");
      expect(c.license, id).toMatch(/CC|Public domain/);
      expect(c.page, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
    for (const f of Object.values(FOOTAGE)) expect(f.license).toMatch(/CC/);
  });

  it("only names places the explorer profile has", () => {
    const go = readFileSync(root("../internal/explore/saudi.go"), "utf8");
    const ids = new Set([...go.matchAll(/ID:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]));
    for (const id of Object.keys(PLACE_STILLS)) expect(ids.has(id), id).toBe(true);
    for (const s of PROLOGUE) if (s.place) expect(ids.has(s.place), `${s.id} → ${s.place}`).toBe(true);
  });
});

describe("the prologue", () => {
  const ids = new Set(PROLOGUE.map((s) => s.id));
  const stills = new Set(Object.keys(STILLS));

  it("points only at scenes and pictures that exist", () => {
    for (const s of PROLOGUE) {
      for (const sh of s.shots) if ("still" in sh) expect(stills.has(sh.still), `${s.id}: ${sh.still}`).toBe(true);
      for (const c of s.choices ?? []) if (c.go) expect(ids.has(c.go), `${s.id} → ${c.go}`).toBe(true);
      for (const l of s.lines) if (l.shot !== undefined) expect(l.shot, s.id).toBeLessThan(s.shots.length);
      if (s.next) for (const first of ["MAK", "MED"] as const) expect(ids.has(resolveNext(s.next, first)), `${s.id} → ${s.next}`).toBe(true);
    }
  });

  it("visits both cities once in either order, then asks the details", () => {
    const walk = (first: "MAK" | "MED") => {
      const intro = PROLOGUE[0]!;
      let id = intro.choices!.find((c) => c.set?.first === first)!.go!;
      const seen: string[] = [];
      for (let i = 0; i < 40 && id; i++) {
        seen.push(id);
        const s = PROLOGUE.find((x) => x.id === id)!;
        if (s.end) break;
        if (s.next) id = resolveNext(s.next, first);
        else id = PROLOGUE[PROLOGUE.indexOf(s) + 1]!.id;
      }
      return seen;
    };
    for (const first of ["MAK", "MED"] as const) {
      const seen = walk(first);
      expect(seen.at(-1)).toBe("end");
      expect(seen.filter((x) => x === "train")).toHaveLength(1);
      expect(seen).toContain("mak-hotel");
      expect(seen).toContain("med-hotel");
      expect(new Set(seen).size).toBe(seen.length);
    }
    expect(walk("MED")).not.toContain("mak-arrive");
    expect(walk("MAK")).not.toContain("med-arrive");
  });

  it("reads the place's own words after the scene's", () => {
    const nour = PROLOGUE.find((s) => s.id === "mak-nour")!;
    const lines = linesOf(nour, profile).map((l) => (typeof l.text === "string" ? l.text : l.text.en));
    expect(lines.slice(-2)).toEqual(["Jabal al-Nour & the Cave of Hira story", "Jabal al-Nour & the Cave of Hira tip"]);
  });

  it("shows a path's numbers from the data", () => {
    const sai = PROLOGUE.find((s) => s.id === "mak-sai")!;
    const f = sceneFacts(sai, profile, "id");
    expect(f[0]!.value).toBe("450 m");
    expect(f[1]!.value).toBe("6′");
  });
});

describe("hotel bands", () => {
  it("groups real hotels by walk and picks the best-rated example", () => {
    const b = hotelBands(profile, "MAK");
    expect(b.map((x) => [x.band, x.count])).toEqual([["courtyard", 2], ["near", 1], ["value", 1]]);
    expect(b[0]!.sample!.name).toBe("Dar Al Tawhid InterContinental");
  });
});

describe("the draft", () => {
  it("fills from choices and reads back as the planner's first message", () => {
    let d = applyPatch(EMPTY_DRAFT, { first: "MED" });
    d = applyPatch(d, { nightsMak: 6, nightsMed: 4, party: "parents", pace: "calm" });
    d = applyPatch(d, { hotel: { city: "MAK", band: "courtyard", name: "Dar Al Tawhid InterContinental", walk_m: 180 } });
    d = applyPatch(d, { wish: "quba" });
    d = applyPatch(d, { wish: "quba" });
    expect(d.wishes).toEqual(["quba"]);
    const id = draftPrompt({ ...d, origin: "Jakarta", when: "Maret" }, "id", (x) => (x === "quba" ? "Masjid Quba" : x));
    expect(id).toContain("Saya ingin umrah dari Jakarta bersama orang tua yang sudah sepuh, 10 malam pada Maret.");
    expect(id).toContain("Madinah dulu: Madinah 4 malam, lalu Makkah 6 malam.");
    expect(id).toContain("misalnya Dar Al Tawhid InterContinental");
    expect(id).toContain("Masjid Quba");
    expect(id.endsWith("Tolong susun paketnya.")).toBe(true);
    const en = draftPrompt(d, "en", () => "Masjid Quba");
    expect(en).toContain("Madinah first: 4 nights in Madinah, then 6 nights in Makkah.");
  });

  it("says which city comes first even before the length is chosen", () => {
    expect(draftPrompt({ ...EMPTY_DRAFT, first: "MED" }, "id", String)).toContain("Madinah dulu, lalu Makkah.");
  });

  it("keeps a plan's own words in front", () => {
    const p = draftPrompt({ ...EMPTY_DRAFT, origin: "London", party: "couple" }, "en", String, "I'd like a journey like this.");
    expect(p.startsWith("I'd like a journey like this. Flying from London, the two of us.")).toBe(true);
  });

  it("survives a link", () => {
    const d = applyPatch(EMPTY_DRAFT, { first: "MAK", nightsMak: 4, nightsMed: 3, wish: "uhud", hotel: { city: "MED", band: "near" } });
    expect(decodeDraft(encodeDraft(d))).toEqual(d);
    expect(decodeDraft("%7Bnot json")).toEqual(EMPTY_DRAFT);
  });
});

describe("ask Rihla (rules)", () => {
  const here = { city: "MAK" as const };
  it("finds landmarks by their everyday names", () => {
    expect(namedPlaces("berapa jauh dari kabah ke jabal nur?", profile)).toEqual(["kaaba", "jabal-nour"]);
    expect(namedPlaces("Masjid Nabawi", profile)).toEqual(["nabawi"]);
  });
  it("turns questions into commands", () => {
    expect(readAsk("hotel dekat haram bintang 5", profile, here)).toMatchObject({ op: "hotels", city: "MAK", target: "haram", max_walk_m: 500, min_stars: 5 });
    expect(readAsk("berapa menit jalan ke Quba?", profile, { city: "MED" })).toMatchObject({ op: "route", from: "nabawi", to: "quba", mode: "walk" });
    expect(readAsk("makan dekat Nabawi", profile, here)).toMatchObject({ op: "food", city: "MED", target: "nabawi" });
    expect(readAsk("apa saja dalam 1 km sekitar Haram", profile, here)).toMatchObject({ op: "radius", radius_m: 1000, target: "haram" });
    expect(readAsk("ceritakan tentang Uhud", profile, here)).toMatchObject({ op: "fly", target: "uhud" });
    expect(readAsk("Dar Al Tawhid InterContinental", profile, here)).toMatchObject({ op: "fly", target: "h-1" });
    expect(readAsk("pasar kurma", profile, here)).toMatchObject({ op: "search", query: "pasar kurma" });
    expect(readAsk("how far to Uhud from the Nabawi?", profile, here)).toMatchObject({ op: "route", from: "nabawi", to: "uhud" });
    expect(readAsk("jarak dari Nabawi ke Uhud", profile, here)).toMatchObject({ op: "route", from: "nabawi", to: "uhud" });
  });
});

describe("stories from what the site knows", () => {
  it("tells a plan day by day, with the train when the city changes", () => {
    const s = planStory(
      {
        title: "First Umrah",
        days: [
          { label: "Day 1", title: "Labbayk", acts: ["Perform Umrah at Masjid al-Haram (tawaf and sa'i)"] },
          { label: "Day 2", title: "Quba", acts: ["Masjid Quba — pray two rak'ahs", "Madinah dates market"], area: "Madinah" },
        ],
      },
      profile,
      "en",
    );
    const ids = s.scenes.map((x) => x.id);
    expect(ids[0]).toBe("plan-intro");
    expect(ids).toContain("d1-train");
    expect(ids.indexOf("d1-train")).toBeLessThan(ids.indexOf("d1"));
    expect(s.scenes.find((x) => x.id === "d1")!.also).toEqual(["Madinah dates market"]);
    expect(s.scenes.at(-1)!.end).toBe(true);
    expect(s.prompt).toContain("First Umrah");
  });

  it("tells a tour and ends with its own hand-off", () => {
    const s = tourStory(profile.tours[0]!, profile, "id");
    expect(s.scenes[0]!.place).toBe("haram");
    expect(s.prompt).toBe("Rencanakan umrah saya");
  });

  it("tells one hotel with its walk, and says illustrations are illustrations", () => {
    const s = placeStory("h-1", profile, "en")!;
    const shots = s.scenes[0]!.shots;
    expect(shots.some((x) => "image" in x && x.illustration)).toBe(true);
    expect(s.prompt).toContain("Dar Al Tawhid InterContinental");
    const facts = sceneFacts(s.scenes[0]!, profile, "en");
    expect(facts.find((f) => f.value === "180 m")).toBeTruthy();
  });

  it("measures straight lines", () => {
    expect(Math.round(metres([24.4684, 39.6112], [24.4393, 39.6173]) / 100)).toBe(33);
  });
});

// Every still used by a place is a real still.
it("maps places to existing stills", () => {
  for (const list of Object.values(PLACE_STILLS)) for (const id of list) expect(id in STILLS, id as StillId).toBe(true);
});
