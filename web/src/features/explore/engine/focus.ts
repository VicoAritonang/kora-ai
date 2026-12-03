// What the lite city draws. An ordinary laptop (integrated graphics) cannot
// carry the whole OpenStreetMap extract (in Madinah some 21,000 buildings,
// nineteen in twenty of them houses inferred along the streets, on a terrain
// 25 km across), so lite draws one round "diorama" around the main mosque
// and nothing else:
//
//   • a disc of terrain, its edge cut clean (a rim and an earth wall), with
//     every building that stands wholly inside it and the streets clipped
//     to it;
//   • the heroes in full: the main mosque, the Kaaba and the clock tower
//     keep the full renderer (in Madinah the detailed Prophet's Mosque);
//   • what lies outside (Quba, Uhud, far hotels) lives in the cards: it is
//     selectable and routable, the camera stops at the rim and points to it.
//
// Building indices are unchanged (what is not drawn is skipped, not
// removed), so picking, places, hotels and routes work as in full.
// Pure data, no three.js: unit-tested in tests/focus.test.ts.

export type FocusSpec = {
  /** Radius of the disc around the main mosque (m). Full reaches ~3 km. */
  radius: number;
};

/** Per city: about half of what full draws. */
export const LITE_FOCUS: Record<string, FocusSpec> = {
  MED: { radius: 1400 },
  MAK: { radius: 1500 },
};

/** The slice of the city data the focus reads (see CityGeo). */
export type FocusGeo = {
  kinds: string[];
  buildings: { k: number; p: number[]; x?: 1 }[];
};

export type XZ = [number, number];

export type Focus = {
  centre: XZ;
  radius: number;
  /** 1 = draw this building with the lite renderer, 2 = with the full one. */
  keep: Uint8Array;
  /** Drawn by the lite renderer. */
  building: (index: number) => boolean;
  /** Drawn by the full renderer (the main mosque, the Kaaba, the clock tower). */
  hero: (index: number) => boolean;
  inside: (x: number, z: number) => boolean;
  /** A street or path cut to the disc (none, one or several pieces),
   * `inset` metres short of the rim. */
  clip: (pts: XZ[], inset?: number) => XZ[][];
  /** The nearest point on the rim toward (x, z). */
  rim: (x: number, z: number, inset?: number) => XZ;
  /** Metres from the centre. */
  dist: (x: number, z: number) => number;
  stats: { buildings: number; kept: number; heroes: number };
};

// Kinds that keep the full renderer wherever they stand in the disc.
const HERO = /^(mosque_main|kaaba|clocktower|minaret)$/;

/** Cuts a polyline to a circle: the parts inside, each ending on the rim. */
export function clipToCircle(pts: XZ[], c: XZ, r: number): XZ[][] {
  const out: XZ[][] = [];
  const r2 = r * r;
  const inside = ([x, z]: XZ) => (x - c[0]) ** 2 + (z - c[1]) ** 2 <= r2;
  // Where segment a→b meets the circle, as fractions along it.
  const cross = (a: XZ, b: XZ): number[] => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const fx = a[0] - c[0], fz = a[1] - c[1];
    const A = dx * dx + dz * dz;
    if (A < 1e-9) return [];
    const B = 2 * (fx * dx + fz * dz);
    const C = fx * fx + fz * fz - r2;
    const D = B * B - 4 * A * C;
    if (D < 0) return [];
    const s = Math.sqrt(D);
    return [(-B - s) / (2 * A), (-B + s) / (2 * A)].filter((t) => t > 0 && t < 1);
  };
  const at = (a: XZ, b: XZ, t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let cur: XZ[] | null = pts.length && inside(pts[0]!) ? [pts[0]!] : null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    for (const t of cross(a, b)) {
      const p = at(a, b, t);
      if (cur) {
        cur.push(p);
        if (cur.length >= 2) out.push(cur);
        cur = null;
      } else cur = [p];
    }
    if (inside(b)) {
      if (!cur) cur = [b];
      else cur.push(b);
    } else if (cur && cur.length) {
      // Floating-point edge case: the exit was not found; close here.
      if (cur.length >= 2) out.push(cur);
      cur = null;
    }
  }
  if (cur && cur.length >= 2) out.push(cur);
  return out;
}

/** @param centre the main mosque, scene metres */
export function focusCity(geo: FocusGeo, centre: XZ, spec: FocusSpec): Focus {
  const { radius } = spec;
  const r2 = radius * radius;
  const inside = (x: number, z: number) => (x - centre[0]) ** 2 + (z - centre[1]) ** 2 <= r2;
  const keep = new Uint8Array(geo.buildings.length);
  let kept = 0;
  let heroes = 0;
  geo.buildings.forEach((b, i) => {
    const p = b.p;
    if (p.length < 6) return;
    // Wholly inside: nothing overhangs the rim.
    for (let k = 0; k < p.length; k += 2) if (!inside(p[k]! / 10, p[k + 1]! / 10)) return;
    if (HERO.test(geo.kinds[b.k] ?? "")) {
      keep[i] = 2;
      heroes++;
    } else {
      keep[i] = 1;
      kept++;
    }
  });
  const dist = (x: number, z: number) => Math.hypot(x - centre[0], z - centre[1]);
  return {
    centre,
    radius,
    keep,
    building: (i) => keep[i] === 1,
    hero: (i) => keep[i] === 2,
    inside,
    clip: (pts, inset = 0) => clipToCircle(pts, centre, radius - inset),
    rim: (x, z, inset = 0) => {
      const d = dist(x, z) || 1;
      const k = (radius - inset) / d;
      return [centre[0] + (x - centre[0]) * k, centre[1] + (z - centre[1]) * k];
    },
    dist,
    stats: { buildings: geo.buildings.length, kept, heroes },
  };
}
