// The Prophet's Mosque (Masjid an-Nabawi) site, derived from OpenStreetMap:
// the real outline of the King Fahd expansion with its projecting gates, the
// ten minarets at their mapped footprints and heights, the two courtyards of
// the old mosque, the Hujrah block under the Green Dome and the service
// pavilions on the piazza. Everything the mosque module draws is placed from
// this, so a map update moves the model with it.
//
// Sources for what OSM does not hold: 27 sliding domes on 18 m square bases
// over the expansion's inner courts; 250 SL Rasch umbrellas of 25.5 m,
// aligned with the mosque's grid, in groups with gaps on the main axes
// (Wikipedia "Prophet's Mosque", "Medina Haram Piazza"; SL Rasch, U-26).
// The arrangement of the sliding domes on the roof is approximate.
import type { CityGeo } from "../city";
import type { Terrain } from "../terrain";

export type XZ = [number, number];
export type Rect = { x0: number; x1: number; z0: number; z1: number };

export type Minaret = { x: number; z: number; side: number; rot: number; h: number };
export type Gate = { a: XZ; b: XZ; mid: XZ; normal: XZ; len: number; main: boolean };
export type Kiosk = { pts: XZ[]; rect: Rect };
export type Umbrella = { x: number; z: number; size: number; delay: number; court: boolean };
export type SlidingDome = { x: number; z: number; dir: XZ };

export type NabawiSite = {
  y: number;
  roof: number;
  outline: XZ[];
  bbox: Rect;
  old: Rect;
  ottoman: Rect;
  courtyards: XZ[][];
  minarets: Minaret[];
  greenDome: XZ;
  hujrah: Rect | null;
  gates: Gate[];
  kiosks: Kiosk[];
  plaza: Rect;
  umbrellas: Umbrella[];
  domes: SlidingDome[];
  skip: Set<number>;
};

export const UMBRELLA = 25.5;
export const DOME_BASE = 18;

const ring = (flat: number[]): XZ[] => {
  const out: XZ[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i]! / 10, flat[i + 1]! / 10]);
  return out;
};

export function inside(p: XZ, r: XZ[]) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (r[i]![1] > p[1] !== r[j]![1] > p[1] && p[0] < ((r[j]![0] - r[i]![0]) * (p[1] - r[i]![1])) / (r[j]![1] - r[i]![1]) + r[i]![0]) c = !c;
  }
  return c;
}

const rectOf = (pts: XZ[]): Rect => ({
  x0: Math.min(...pts.map((p) => p[0])),
  x1: Math.max(...pts.map((p) => p[0])),
  z0: Math.min(...pts.map((p) => p[1])),
  z1: Math.max(...pts.map((p) => p[1])),
});

const area = (r: XZ[]) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j]![0] + r[i]![0]) * (r[j]![1] - r[i]![1]);
  return a / 2;
};

/** Distance from a point to the outline's edges. */
function edgeDist(p: XZ, r: XZ[]) {
  let best = Infinity;
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!;
    const b = r[(i + 1) % r.length]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz));
  }
  return best;
}

/** Orders a ring so that (dz, −dx) of every edge points out of it. */
export function outward(r: XZ[]): XZ[] {
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!;
    const b = r[(i + 1) % r.length]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const probe: XZ = [(a[0] + b[0]) / 2 + (dz / len) * 0.3, (a[1] + b[1]) / 2 - (dx / len) * 0.3];
    return inside(probe, r) ? r.slice().reverse() : r;
  }
  return r;
}

/** Projecting bays of the outline: the mosque's gates. */
function findGates(o: XZ[]): Gate[] {
  const n = o.length;
  const gates: Gate[] = [];
  for (let i = 0; i < n; i++) {
    const p = o[(i - 1 + n) % n]!;
    const a = o[i]!;
    const b = o[(i + 1) % n]!;
    const q = o[(i + 2) % n]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 7 || len > 46) continue;
    // Outward normal (the ring is ordered by outward()).
    const nx = dz / len;
    const nz = -dx / len;
    const outA = (a[0] - p[0]) * nx + (a[1] - p[1]) * nz;
    const outB = (b[0] - q[0]) * nx + (b[1] - q[1]) * nz;
    if (outA > 1.5 && outB > 1.5 && Math.hypot(a[0] - p[0], a[1] - p[1]) < 14 && Math.hypot(q[0] - b[0], q[1] - b[1]) < 14) {
      gates.push({ a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], normal: [nx, nz], len, main: false });
    }
  }
  return gates;
}

export function nabawiSite(geo: CityGeo, t: Terrain, mosque: XZ): NabawiSite | null {
  const kinds = geo.kinds;
  const kMain = kinds.indexOf("mosque_main");
  const kMinaret = kinds.indexOf("minaret");
  const kBlock = kinds.indexOf("block");
  // The main mosque: the largest mosque_main footprint near the place.
  let main = -1;
  let best = 0;
  geo.buildings.forEach((b, i) => {
    if (b.k !== kMain || b.m) return;
    const r = ring(b.p);
    const bb = rectOf(r);
    if (mosque[0] < bb.x0 - 150 || mosque[0] > bb.x1 + 150 || mosque[1] < bb.z0 - 150 || mosque[1] > bb.z1 + 150) return;
    const a = Math.abs(area(r));
    if (a > best) {
      best = a;
      main = i;
    }
  });
  if (main < 0 || best < 20000) return null;
  const outline = outward(ring(geo.buildings[main]!.p));
  const bbox = rectOf(outline);
  const skip = new Set<number>([main]);
  const cx = (bbox.x0 + bbox.x1) / 2;
  const cz = (bbox.z0 + bbox.z1) / 2;

  // Minarets at their mapped footprints.
  const minarets: Minaret[] = [];
  geo.buildings.forEach((b, i) => {
    if (b.k !== kMinaret) return;
    const r = ring(b.p);
    const c: XZ = [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
    if (c[0] < bbox.x0 - 40 || c[0] > bbox.x1 + 40 || c[1] < bbox.z0 - 40 || c[1] > bbox.z1 + 40) return;
    const e = [r[1]![0] - r[0]![0], r[1]![1] - r[0]![1]];
    let rot = Math.atan2(e[1]!, e[0]!);
    rot = rot - Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
    const side = Math.max(4.5, Math.sqrt(Math.abs(area(r))));
    minarets.push({ x: c[0], z: c[1], side, rot, h: b.h });
    skip.add(i);
  });

  // The old mosque (Ottoman hall + first Saudi expansion): framed by its
  // four lower minarets; failing that, a box around the mosque's middle.
  const low = minarets.filter((m) => m.h < 90);
  const old: Rect =
    low.length >= 4
      ? { x0: Math.min(...low.map((m) => m.x)) - 3.5, x1: Math.max(...low.map((m) => m.x)) + 3.5, z0: Math.min(...low.map((m) => m.z)) - 3.5, z1: bbox.z1 }
      : { x0: cx - 48, x1: cx + 48, z0: cz - 60, z1: bbox.z1 };

  // Courtyards: open plazas mapped inside the outline.
  const courtyards: XZ[][] = [];
  for (const a of geo.areas) {
    if (a.t !== "plaza") continue;
    const r = ring(a.p);
    if (r.length >= 3 && r.every((p) => inside(p, outline)) && Math.abs(area(r)) > 300) courtyards.push(outward(r));
  }

  // The southern projection: the Ottoman prayer hall.
  const wingSouth = Math.max(...outline.filter((p) => p[0] < old.x0 - 15).map((p) => p[1]));
  const courtSouth = courtyards.length ? Math.max(...courtyards.map((c) => rectOf(c).z1)) : wingSouth - 10;
  const ottoman: Rect = { x0: old.x0, x1: old.x1, z0: Math.min(wingSouth, courtSouth + 2), z1: bbox.z1 };

  // Buildings mapped inside the mosque (the Hujrah, service rooms) and the
  // pavilions on the piazza.
  const plaza: Rect = { x0: bbox.x0 - 180, x1: bbox.x1 + 46, z0: bbox.z0 - 155, z1: bbox.z1 + 132 };
  const kiosks: Kiosk[] = [];
  let hujrah: Rect | null = null;
  geo.buildings.forEach((b, i) => {
    if (skip.has(i)) return;
    const r = ring(b.p);
    if (r.length < 3) return;
    const bb = rectOf(r);
    const c: XZ = [(bb.x0 + bb.x1) / 2, (bb.z0 + bb.z1) / 2];
    if (inside(c, outline)) {
      skip.add(i);
      const w = bb.x1 - bb.x0;
      const d = bb.z1 - bb.z0;
      if (b.k === kBlock && c[1] > ottoman.z0 && w > 12 && w < 32 && d > 12 && d < 32 && (!hujrah || c[0] > (hujrah.x0 + hujrah.x1) / 2)) hujrah = bb;
      return;
    }
    const inPlaza = bb.x0 > plaza.x0 && bb.x1 < plaza.x1 && bb.z0 > plaza.z0 && bb.z1 < plaza.z1;
    if (inPlaza && b.k === kBlock && bb.x1 - bb.x0 < 27 && bb.z1 - bb.z0 < 27) {
      skip.add(i);
      if ((bb.x1 - bb.x0) * (bb.z1 - bb.z0) > 40) kiosks.push({ pts: r, rect: bb });
    }
  });
  const hj = hujrah as Rect | null;
  const greenDome: XZ = hj ? [(hj.x0 + hj.x1) / 2, (hj.z0 + hj.z1) / 2] : [old.x1 - 20, ottoman.z1 - 22];

  const gates = findGates(outline);
  // The King Fahd Gate: the widest gate on the north front.
  const north = gates.filter((g) => g.normal[1] < -0.9).sort((a, b) => b.len - a.len)[0];
  if (north) north.main = true;

  // Ground level of the precinct (the terrain is levelled to it).
  let y = 0;
  let n = 0;
  for (let x = bbox.x0; x <= bbox.x1; x += 40) {
    for (let z = bbox.z0; z <= bbox.z1; z += 40) {
      y += t.height(x, z);
      n++;
    }
  }
  y /= Math.max(1, n);

  const roof = Math.max(12, Math.min(16, geo.buildings[main]!.h || 13));
  const site: NabawiSite = {
    y, roof, outline, bbox, old, ottoman, courtyards, minarets, greenDome, hujrah: hj, gates, kiosks, plaza, umbrellas: [], domes: [], skip,
  };
  site.domes = slidingDomes(site);
  site.umbrellas = umbrellas(site);
  return site;
}

/** 27 sliding domes on 18 m bases over the expansion's inner courts, each
 * with an equal stretch of roof beside it to slide onto. */
function slidingDomes(s: NabawiSite): SlidingDome[] {
  const out: SlidingDome[] = [];
  const pitchX = 54;
  const pitchZ = 45;
  const cx = (s.old.x0 + s.old.x1) / 2;
  const fits = (x: number, z: number, m: number) => {
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
      const p: XZ = [x + dx * (DOME_BASE / 2 + m), z + dz * (DOME_BASE / 2 + m)];
      if (!inside(p, s.outline) || edgeDist(p, s.outline) < 6) return false;
    }
    const o = s.old;
    return x + DOME_BASE / 2 + m < o.x0 || x - DOME_BASE / 2 - m > o.x1 || z + DOME_BASE / 2 + m < o.z0;
  };
  const cands: { x: number; z: number; dir: XZ; d: number }[] = [];
  for (let i = -4; i <= 4; i++) {
    for (let j = -1; j <= 5; j++) {
      const x = cx + i * pitchX + (i === 0 ? 0 : Math.sign(i) * 0);
      const z = s.old.z0 + 30 - j * pitchZ + 120;
      // Slide away from the mosque's axis, onto the roof beside.
      const dir: XZ = [x < cx ? -1 : 1, 0];
      if (Math.abs(x - cx) < 1) dir[0] = -1;
      if (!fits(x, z, 2) || !fits(x + dir[0] * DOME_BASE, z, 1)) continue;
      cands.push({ x, z, dir, d: Math.abs(x - cx) * 0.3 + Math.abs(z - (s.old.z0 + 40)) });
    }
  }
  cands.sort((a, b) => a.d - b.d);
  for (const c of cands.slice(0, 27)) out.push({ x: c.x, z: c.z, dir: c.dir });
  return out;
}

/** The piazza umbrellas: a 25.5 m grid aligned with the mosque, nearest
 * cells first, leaving the gates' axes free; and six in each courtyard. */
function umbrellas(s: NabawiSite): Umbrella[] {
  const P = UMBRELLA;
  const x0 = s.bbox.x0 - P / 2 - 1.5;
  const z0 = s.bbox.z0 - P / 2 - 1.5;
  const cells: { x: number; z: number; d: number }[] = [];
  const pad = 4;
  const blocked = (x: number, z: number) => {
    const h = P / 2 + 0.5;
    for (const [dx, dz] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      if (inside([x + dx * h, z + dz * h], s.outline)) return true;
    }
    for (const k of s.kiosks) {
      if (x + P / 2 > k.rect.x0 - 2 && x - P / 2 < k.rect.x1 + 2 && z + P / 2 > k.rect.z0 - 2 && z - P / 2 < k.rect.z1 + 2) return true;
    }
    if (x - P / 2 < s.plaza.x0 + pad || x + P / 2 > s.plaza.x1 - pad || z - P / 2 < s.plaza.z0 + pad || z + P / 2 > s.plaza.z1 - pad) return true;
    // Keep each gate's approach open.
    for (const g of s.gates) {
      const rx = x - g.mid[0];
      const rz = z - g.mid[1];
      const along = rx * g.normal[0] + rz * g.normal[1];
      const across = Math.abs(rx * -g.normal[1] + rz * g.normal[0]);
      if (along > 0 && across < (g.main ? g.len / 2 + 6 : 9)) return true;
    }
    return false;
  };
  for (let i = -12; i <= 30; i++) {
    for (let j = -12; j <= 30; j++) {
      const x = x0 + i * P;
      const z = z0 + j * P;
      if (blocked(x, z)) continue;
      cells.push({ x, z, d: edgeDist([x, z], s.outline) });
    }
  }
  cells.sort((a, b) => a.d - b.d);
  const out: Umbrella[] = cells.slice(0, 238).map((c) => ({ x: c.x, z: c.z, size: P, delay: Math.min(1, c.d / 160), court: false }));
  // Six smaller umbrellas in each courtyard (3 × 2).
  for (const c of s.courtyards) {
    const r = rectOf(c);
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const nx = w > d ? 3 : 2;
    const nz = w > d ? 2 : 3;
    const size = Math.min(w / nx, d / nz) - 0.6;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        out.push({ x: r.x0 + (w / nx) * (i + 0.5), z: r.z0 + (d / nz) * (j + 0.5), size, delay: 0, court: true });
      }
    }
  }
  return out;
}
