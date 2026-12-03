import { describe, expect, it } from "vitest";
import { exploreHref, modeFor } from "@/features/explore/mode";

describe("explore mode routing", () => {
  it("keeps the chosen mode for ordinary links", () => {
    expect(modeFor(new URLSearchParams("city=MAK&time=night"), "full")).toBe("full");
    expect(modeFor(new URLSearchParams("tour=madinah"), "lite")).toBe("lite");
  });
  it("sends trip-page and old-world links to the 2D journey", () => {
    for (const q of ["sim=1&mak=x", "walk=s1&from=c", "near=s1", "v=world"]) expect(modeFor(new URLSearchParams(q), "full")).toBe("lite");
  });
  it("builds each route with its query", () => {
    expect(exploreHref("full")).toBe("/explore/full");
    expect(exploreHref("lite", { v: "world" })).toBe("/explore/lite?v=world");
    expect(exploreHref("full", new URLSearchParams("place=haram&city=MAK"))).toBe("/explore/full?place=haram&city=MAK");
  });
});
