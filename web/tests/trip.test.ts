import { describe, expect, test } from "vitest";
import { around, gateFor, stayOf } from "@/features/lite/pack";
import { partsOf, simHref, stayByName, when } from "@/features/trip/parse";
import type { Workspace } from "@/lib/api/client";

describe("journey page", () => {
  test("an Umrah bundle names two hotels, matched to Niyvaru's stays by city", () => {
    const p = partsOf({ name: "Makkah: Al Marwa Rayhaan by Rotana (5 nights) + Madinah: Makarem Haram View Suites (4 nights)" });
    expect(p.map((x) => [x.city, x.nights, x.stay?.id])).toEqual([
      ["MAK", 5, "mak-marwa-rayhaan"],
      ["MED", 4, "med-makarem"],
    ]);
    expect(stayByName("Pullman Zamzam Madinah", "MED")?.id).toBe("med-pullman-zamzam");
    expect(stayByName("Pullman ZamZam Makkah", "MAK")?.id).toBe("mak-pullman-zamzam");
    expect(partsOf({ name: "Makkah: Bayt Al-Rahma Jabal Omar (5 nights) + Madinah: Diyafat Taibah (4 nights)" }).every((x) => !x.stay)).toBe(true);
  });

  test("flight times carry their airport", () => {
    expect(when("2027-03-01 19:00 CGK")).toEqual({ date: "2027-03-01", time: "19:00", airport: "CGK" });
  });

  test("simulate opens the lite reel with the recommended hotels", () => {
    const ws = {
      trip: { pax: { adults: 2, children: 0 }, special_requests: [{ kind: "elderly" }] },
      recommendation: { tier: "seimbang" },
      packages: [],
      stays: { items: [{ id: "s1", name: "Makkah: Al Marwa Rayhaan by Rotana (5 nights) + Madinah: Makarem Haram View Suites (4 nights)", used_by: ["seimbang"], total_idr: 1 }] },
    } as unknown as Workspace;
    const q = new URL(`http://x${simHref(ws, "conv-1234567890")}`).searchParams;
    expect(Object.fromEntries(q)).toMatchObject({ sim: "1", mak: "mak-marwa-rayhaan", med: "med-makarem", nm: "5", nd: "4", who: "elders", from: "conv-1234567890" });
  });

  test("around a stay: grouped, within 1 km by the streets, nearest first", () => {
    const s = stayOf("mak-marwa-rayhaan")!;
    const groups = around(s, 1000);
    expect(groups.length).toBeGreaterThan(2);
    for (const g of groups) {
      expect(g.items.length).toBeGreaterThan(0);
      for (let i = 1; i < g.items.length; i++) expect(g.items[i]!.m).toBeGreaterThanOrEqual(g.items[i - 1]!.m);
    }
    expect(gateFor(s).name.en).toBeTruthy();
  });
});
