import { describe, expect, it } from "vitest";
import { minRect, simplifyRing } from "../src/features/explore/engine/cityLite";

const area = (r: [number, number][]) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j]![0] + r[i]![0]) * (r[j]![1] - r[i]![1]);
  return Math.abs(a / 2);
};

describe("lite footprints", () => {
  it("fits a rotated house in its own rectangle, not an axis-aligned one", () => {
    // A 10 × 6 house turned 30°, with a small porch notch (7 points).
    const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
    const rot = ([x, z]: [number, number]): [number, number] => [x * c - z * s, x * s + z * c];
    const house = ([[0, 0], [10, 0], [10, 6], [6, 6], [6, 5], [4, 5], [4, 6]] as [number, number][]).map(rot);
    const box = minRect(house);
    expect(box).toHaveLength(4);
    expect(area(box)).toBeCloseTo(60, 0);
  });

  it("simplifies a wobbly outline but keeps its shape", () => {
    const wobbly: [number, number][] = [];
    for (let i = 0; i < 40; i++) wobbly.push([i, i % 2 ? 0.3 : 0]);
    wobbly.push([40, 20], [0, 20]);
    const out = simplifyRing(wobbly, 1.5);
    expect(out.length).toBeLessThanOrEqual(6);
    expect(area(out)).toBeGreaterThan(area(wobbly) * 0.95);
  });

  it("leaves small outlines alone", () => {
    const tri: [number, number][] = [[0, 0], [5, 0], [0, 5]];
    expect(simplifyRing(tri, 1.5)).toEqual(tri);
  });
});
