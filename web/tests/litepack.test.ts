import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ALL_MOMENTS, journey, lineOf, MEDIA, packProblems, plannerPrompt, STAYS, stayOf, suggest, TABLES } from "../src/features/lite/pack";

const root = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const go = readFileSync(root("../internal/explore/saudi.go"), "utf8");
const placeIds = new Set([...go.matchAll(/ID:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]));

describe("the lite pack", () => {
  it("points only at things that exist", () => {
    expect(packProblems()).toEqual([]);
  });

  it("has every file on disk", () => {
    for (const m of MEDIA.values()) {
      expect(existsSync(root(`public${m.src}`)), m.src).toBe(true);
      expect(existsSync(root(`public${m.sm}`)), m.sm).toBe(true);
    }
  });

  it("names real places from the explore profile", () => {
    for (const m of ALL_MOMENTS) if (m.place) expect(placeIds.has(m.place), m.place).toBe(true);
  });

  it("gives every stay a real picture first and checkable promises", () => {
    for (const s of STAYS) {
      expect(s.media[0]!.truth, s.id).not.toBe("illustration");
      expect(s.promises.length, s.id).toBeGreaterThanOrEqual(2);
      expect(s.line.id.length, s.id).toBeGreaterThan(10);
    }
    expect(STAYS.filter((s) => s.city === "MAK").length).toBeGreaterThanOrEqual(12);
    expect(STAYS.filter((s) => s.city === "MED").length).toBeGreaterThanOrEqual(12);
    expect(TABLES.length).toBeGreaterThanOrEqual(6);
  });

  it("suggests one stay per feeling of the walk", () => {
    for (const c of ["MAK", "MED"] as const) {
      const { three, pick } = suggest(c);
      expect(three.length).toBe(3);
      expect(new Set(three.map((s) => s.band)).size).toBe(3);
      expect(three).toContain(pick);
      expect(suggest(c, "family").pick.fit).toContain("family");
    }
  });

  it("runs both ways round, the train in the middle", () => {
    const a = journey("MAK");
    const b = journey("MED");
    expect(a.length).toBe(b.length);
    expect(a.findIndex((m) => m.id === "rail")).toBeGreaterThan(5);
    expect(a[0]!.city).toBe("MAK");
    expect(b[0]!.city).toBe("MED");
    expect(a.filter((m) => m.ask === "stay").map((m) => m.city)).toEqual(["MAK", "MED"]);
  });

  it("fills every blank in every line", () => {
    const stay = stayOf("mak-raffles");
    for (const m of ALL_MOMENTS) for (const l of ["en", "id"]) expect(lineOf(m, l, { stay, next: "MED" }), m.id).not.toMatch(/\{|\}/);
    expect(lineOf(ALL_MOMENTS.find((m) => m.id === "mk-ihram")!, "id", { stay })).toContain("4 menit dari lobi Raffles");
  });

  it("writes the planner's first message from the choices", () => {
    const s = plannerPrompt("id", { first: "MED", stays: { MED: "med-dar-taqwa", MAK: "mak-raffles" }, nights: { MED: 3, MAK: 4 } });
    expect(s).toContain("umrah 7 malam");
    expect(s.indexOf("Madinah")).toBeLessThan(s.indexOf("Makkah"));
    expect(s).toContain("Dar Al-Taqwa");
  });
});
