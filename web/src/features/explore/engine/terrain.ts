// Geography of one scene: a local east/south frame in metres around the
// city's origin (x = east, z = south, y = up) and the terrain. Heights come
// from real elevation (DEM) where available, relative to the origin's
// ground; the profile's mountains and seeded noise fill in elsewhere.
import * as THREE from "three/webgpu";
import type { ExploreCity } from "@/lib/api/client";
import type { DEM } from "./dem";

export class Frame {
  readonly lat0: number;
  readonly lon0: number;
  private readonly kx: number;
  private readonly kz = 110574;
  constructor(lat: number, lon: number) {
    this.lat0 = lat;
    this.lon0 = lon;
    this.kx = 111320 * Math.cos((lat * Math.PI) / 180);
  }
  /** [lat, lon] → [x, z] metres. */
  xz(lat: number, lon: number): [number, number] {
    return [(lon - this.lon0) * this.kx, -(lat - this.lat0) * this.kz];
  }
  latlon(x: number, z: number): [number, number] {
    return [this.lat0 - z / this.kz, this.lon0 + x / this.kx];
  }
}

function hash(x: number, z: number, seed: number) {
  const s = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
const smooth = (t: number) => t * t * (3 - 2 * t);
function valueNoise(x: number, z: number, seed: number) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const zf = smooth(z - zi);
  const a = hash(xi, zi, seed);
  const b = hash(xi + 1, zi, seed);
  const c = hash(xi, zi + 1, seed);
  const d = hash(xi + 1, zi + 1, seed);
  return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf;
}
export function fbm(x: number, z: number, seed: number, oct = 4) {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    v += amp * valueNoise(x * f, z * f, seed + i * 13);
    f *= 2.03;
    amp *= 0.5;
  }
  return v;
}

type Bump = { x: number; z: number; h: number; s2: number };
/** A level platform: inside the box the ground sits at y, then blends back. */
export type Flat = { x0: number; x1: number; z0: number; z1: number; y: number; blend: number };
/** A street the ground is graded to: its corridor follows a smoothed
 * long profile, as real roads are cut and filled into the hills. */
export type GradeRoad = { pts: [number, number][]; w: number; major: boolean };
/** The city's streets get a fine grid of their own (the coarse one is
 * ±60–110 m per cell, too coarse for an 8 m street to sit on). */
export type CoreSpec = { cx: number; cz: number; half: number; cell: number; roads?: GradeRoad[] };
/** Lite: only a round disc of ground (a diorama), radius `r` around (cx, cz). */
export type DiscSpec = { cx: number; cz: number; r: number; cell: number; roads?: GradeRoad[] };

const RIM = { band: 4, lift: 0.6, depth: 45 };

type Grid = { x0: number; z0: number; size: number; n: number; h: Float32Array };

const sampleGrid = (g: Grid, x: number, z: number) => {
  const n = g.n;
  const fx = ((x - g.x0) / g.size) * n;
  const fz = ((z - g.z0) / g.size) * n;
  const ix = Math.min(n - 1, Math.max(0, Math.floor(fx)));
  const iz = Math.min(n - 1, Math.max(0, Math.floor(fz)));
  const u = Math.min(1, Math.max(0, fx - ix));
  const v = Math.min(1, Math.max(0, fz - iz));
  const row = n + 1;
  const h = g.h;
  const a = h[iz * row + ix]!; // PlaneGeometry: a(0,0) b(0,1) c(1,1) d(1,0); faces abd, bcd
  const b = h[(iz + 1) * row + ix]!;
  const c = h[(iz + 1) * row + ix + 1]!;
  const d = h[iz * row + ix + 1]!;
  if (u + v <= 1) return a + (d - a) * u + (b - a) * v;
  return c + (b - c) * (1 - u) + (d - c) * (1 - v);
};

export class Terrain {
  readonly frame: Frame;
  readonly extent: number;
  readonly relief: number;
  readonly seed: number;
  readonly region: boolean;
  private readonly bumps: Bump[];
  private readonly coast: [number, number][] | null; // [z, x] sorted by z
  private readonly dem: DEM | null;
  private readonly base: number;
  private coarse: Grid | null = null;
  private core: Grid | null = null;
  private flats: Flat[] = [];

  constructor(city: ExploreCity, dem: DEM | null) {
    this.frame = new Frame(city.lat, city.lon);
    this.extent = city.extent;
    this.region = city.id === "HJZ";
    this.relief = this.region ? 3 : 1;
    this.seed = city.id === "MAK" ? 3 : city.id === "MED" ? 7 : 11;
    this.dem = dem;
    const b = dem?.at(city.lat, city.lon);
    this.base = this.region ? 0 : b !== undefined && Number.isFinite(b) ? b : 0;
    this.bumps = city.mountains.map((m) => {
      const [x, z] = this.frame.xz(m.lat, m.lon);
      const s = m.radius / 1.7;
      return { x, z, h: m.height, s2: 2 * s * s };
    });
    this.coast = city.coast?.length
      ? city.coast.map((p) => this.frame.xz(p[0]!, p[1]!)).map(([x, z]) => [z, x] as [number, number]).sort((a, c) => a[0] - c[0])
      : null;
  }

  /** x of the shoreline at z (sea lies to the west), or -Infinity. */
  coastX(z: number): number {
    const c = this.coast;
    if (!c) return -Infinity;
    if (z <= c[0]![0]) return c[0]![1];
    for (let i = 1; i < c.length; i++) {
      if (z <= c[i]![0]) {
        const [z0, x0] = c[i - 1]!;
        const [z1, x1] = c[i]!;
        return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0 || 1);
      }
    }
    return c[c.length - 1]![1];
  }

  private procedural(x: number, z: number): number {
    let h = 0;
    for (const b of this.bumps) {
      const dx = x - b.x;
      const dz = z - b.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < b.s2 * 9) h += b.h * Math.exp(-d2 / b.s2);
    }
    const n = fbm(x / 2500, z / 2500, this.seed);
    return h + 60 * Math.pow(Math.max(0, n - 0.35) / 0.65, 1.6);
  }

  /** Levels the ground in a box (a paved precinct) before the mesh is built. */
  flatten(f: Flat) {
    this.flats.push(f);
  }

  /** Height in metres relative to the origin's ground (× relief). */
  height(x: number, z: number): number {
    const h = this.rawHeight(x, z);
    let out = h;
    for (const f of this.flats) {
      const dx = Math.max(f.x0 - x, 0, x - f.x1);
      const dz = Math.max(f.z0 - z, 0, z - f.z1);
      const d = Math.hypot(dx, dz);
      if (d >= f.blend) continue;
      const k = d / f.blend;
      const w = 1 - k * k * (3 - 2 * k);
      out = out + (f.y - out) * w;
    }
    return out;
  }

  private rawHeight(x: number, z: number): number {
    if (this.coast && x < this.coastX(z)) return -40 * this.relief;
    if (this.dem) {
      const [lat, lon] = this.frame.latlon(x, z);
      const e = this.dem.at(lat, lon);
      if (Number.isFinite(e)) return (Math.max(this.region ? 1 : -1e9, e) - this.base) * this.relief;
    }
    return this.procedural(x, z) * this.relief;
  }

  /** Height of the meshed surface itself (the triangles as drawn), so roads
   * and buildings sit exactly on the ground; height() before meshing. */
  surface(x: number, z: number): number {
    const k = this.core;
    if (k && x >= k.x0 && x <= k.x0 + k.size && z >= k.z0 && z <= k.z0 + k.size) return sampleGrid(k, x, z);
    const g = this.coarse;
    return g ? sampleGrid(g, x, z) : this.height(x, z);
  }

  /** The fine city square, if any (aligned to the coarse grid). */
  get coreBox(): { x0: number; z0: number; size: number } | null {
    return this.core ? { x0: this.core.x0, z0: this.core.z0, size: this.core.size } : null;
  }

  /** Lite: a disc of fine, street-graded ground and nothing around it. Its
   * edge is a clean circle with a gold rim and an earth wall, so the edge
   * reads as intended. surface() outside the disc falls back to height(). */
  disc(material: THREE.Material, d: DiscSpec): THREE.Group {
    const half = d.r + d.cell * 2;
    const n = Math.max(8, Math.round((half * 2) / d.cell));
    const fine: Grid = { x0: d.cx - half, z0: d.cz - half, size: half * 2, n, h: new Float32Array((n + 1) ** 2) };
    this.fill(fine);
    blurGrid(fine, 2);
    if (d.roads?.length) this.grade(fine, d.roads);
    let lo = Infinity;
    let hi = -Infinity;
    for (const y of fine.h) {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const group = new THREE.Group();
    group.add(this.gridMesh(fine, material, lo, hi, null, false, { cx: d.cx, cz: d.cz, r: d.r }));
    group.add(rimMesh(fine, d, material));
    this.coarse = null;
    this.core = fine;
    return group;
  }

  /** The terrain: a coarse mesh to the horizon and, when `core` is given, a
   * fine square over the city whose ground is graded under the streets.
   * Both meshes are named "terrain" (picking stops there). */
  mesh(material: THREE.Material, segments: number, core?: CoreSpec): THREE.Group {
    const size = this.extent * 2;
    const step = size / segments;
    const coarse: Grid = { x0: -this.extent, z0: -this.extent, size, n: segments, h: new Float32Array((segments + 1) ** 2) };
    this.fill(coarse);
    let fine: Grid | null = null;
    if (core && !this.region) {
      // Snap the square to whole coarse cells so the two meshes meet on
      // shared grid lines (the coarse cells inside are lowered out of sight).
      const k = Math.max(2, Math.round(core.half / step));
      const half = k * step;
      const n = Math.max(8, Math.round((half * 2) / core.cell));
      // segments is even, so whole multiples of the step are grid lines.
      const cx = Math.round(core.cx / step) * step;
      const cz = Math.round(core.cz / step) * step;
      fine = { x0: cx - half, z0: cz - half, size: half * 2, n, h: new Float32Array((n + 1) ** 2) };
      this.fill(fine);
      // The elevation tiles are ~35 m per pixel; read bilinearly on a finer
      // grid they show as facets. Two box passes round them off.
      blurGrid(fine, 2);
      if (core.roads?.length) this.grade(fine, core.roads);
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const y of coarse.h) {
      if (y > -1) {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    }
    const group = new THREE.Group();
    const coarseMesh = this.gridMesh(coarse, material, lo, hi, fine);
    group.add(coarseMesh);
    if (fine) group.add(this.gridMesh(fine, material, lo, hi, null, true));
    this.coarse = coarse;
    this.core = fine;
    return group;
  }

  private fill(g: Grid) {
    const row = g.n + 1;
    const cell = g.size / g.n;
    for (let iz = 0; iz <= g.n; iz++) {
      for (let ix = 0; ix <= g.n; ix++) g.h[iz * row + ix] = this.height(g.x0 + ix * cell, g.z0 + iz * cell);
    }
  }

  /** Cuts and fills the ground under the streets: each street's long
   * profile is smoothed (longer for main roads), and the corridor plus a
   * soft shoulder is blended onto it. Where streets meet, they average. */
  private grade(g: Grid, roads: GradeRoad[]) {
    const row = g.n + 1;
    const cell = g.size / g.n;
    const N = row * row;
    const acc = new Float32Array(N);
    const wsum = new Float32Array(N);
    const wmax = new Float32Array(N);
    const x1 = g.x0 + g.size;
    const z1 = g.z0 + g.size;
    const STEP = 6;
    for (const r of roads) {
      const s: [number, number][] = [];
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i]!;
        const [bx, bz] = r.pts[i + 1]!;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP));
        for (let k = 0; k < n; k++) s.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      }
      s.push(r.pts[r.pts.length - 1]!);
      if (!s.some(([x, z]) => x > g.x0 - 40 && x < x1 + 40 && z > g.z0 - 40 && z < z1 + 40)) continue;
      const h = s.map(([x, z]) => sampleGrid(g, x, z));
      // Moving average along the street (prefix sums).
      const win = Math.max(2, Math.round((r.major ? 90 : 45) / STEP / 2));
      const pre = new Float64Array(h.length + 1);
      for (let i = 0; i < h.length; i++) pre[i + 1] = pre[i]! + h[i]!;
      const r0 = r.w / 2 + 2.5;
      const r1 = r0 + (r.major ? 16 : 10);
      for (let i = 0; i < s.length; i++) {
        const a = Math.max(0, i - win);
        const b = Math.min(h.length, i + win + 1);
        const hs = (pre[b]! - pre[a]!) / (b - a);
        const [x, z] = s[i]!;
        const ix0 = Math.max(0, Math.floor((x - r1 - g.x0) / cell));
        const ix1 = Math.min(g.n, Math.ceil((x + r1 - g.x0) / cell));
        const iz0 = Math.max(0, Math.floor((z - r1 - g.z0) / cell));
        const iz1 = Math.min(g.n, Math.ceil((z + r1 - g.z0) / cell));
        for (let iz = iz0; iz <= iz1; iz++) {
          for (let ix = ix0; ix <= ix1; ix++) {
            const d = Math.hypot(g.x0 + ix * cell - x, g.z0 + iz * cell - z);
            if (d >= r1) continue;
            const t = d <= r0 ? 0 : (d - r0) / (r1 - r0);
            const w = 1 - t * t * (3 - 2 * t);
            const k = iz * row + ix;
            acc[k]! += hs * w;
            wsum[k]! += w;
            if (w > wmax[k]!) wmax[k] = w;
          }
        }
      }
    }
    for (let k = 0; k < N; k++) {
      if (wsum[k]! <= 0) continue;
      const y = g.h[k]!;
      g.h[k] = y + (acc[k]! / wsum[k]! - y) * wmax[k]!;
    }
  }

  /** A grid as a mesh with vertex colours by height and slope. `hole`
   * lowers this grid's cells under a finer one; `skirt` hangs a curtain
   * from the edges so no seam shows between the two. */
  private gridMesh(gr: Grid, material: THREE.Material, lo: number, hi: number, hole: Grid | null, skirt = false, clip?: { cx: number; cz: number; r: number }): THREE.Mesh {
    const g = new THREE.PlaneGeometry(gr.size, gr.size, gr.n, gr.n);
    g.rotateX(-Math.PI / 2);
    g.translate(gr.x0 + gr.size / 2, 0, gr.z0 + gr.size / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const row = gr.n + 1;
    const step = gr.size / gr.n;
    const colors = new Float32Array(pos.count * 3);
    const sand = new THREE.Color("#e3caa1");
    const sandDark = new THREE.Color("#c9a57a");
    const rock = new THREE.Color("#8e5f45");
    const rockDark = new THREE.Color("#5e4337");
    const basalt = new THREE.Color("#4f4440");
    const seaBed = new THREE.Color("#6f9fa3");
    const c = new THREE.Color();
    // PlaneGeometry rows run from -z to +z after the rotation (row 0 = z0).
    for (let i = 0; i < pos.count; i++) {
      const ix = i % row;
      const iz = Math.floor(i / row);
      const k = iz * row + ix;
      const y = gr.h[k]!;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const inHole = !!hole && x > hole.x0 + 0.5 && x < hole.x0 + hole.size - 0.5 && z > hole.z0 + 0.5 && z < hole.z0 + hole.size - 0.5;
      pos.setY(i, inHole ? y - 60 : y);
      const yx = gr.h[iz * row + Math.min(row - 1, ix + 1)]!;
      const yz = gr.h[Math.min(row - 1, iz + 1) * row + ix]!;
      const slope = Math.min(1, (Math.abs(yx - y) + Math.abs(yz - y)) / (step * 0.6));
      const hn = Math.min(1, Math.max(0, (y - lo) / Math.max(1, hi - lo)));
      const n = fbm(x / 700, z / 700, this.seed + 5, 3);
      c.copy(sand).lerp(sandDark, n * 0.8).lerp(rock, Math.min(1, slope * 1.1 + hn * 0.35)).lerp(rockDark, Math.max(0, slope - 0.6) * 1.2);
      if (this.seed === 7 && n > 0.6) c.lerp(basalt, (n - 0.6) * 1.6); // Madinah's harrat lava fields
      if (y <= -1 && this.coast) c.copy(seaBed);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    if (clip) clipToDisc(g, gr, clip);
    g.computeVertexNormals();
    let geo: THREE.BufferGeometry = g;
    if (skirt) geo = withSkirt(g, gr.n);
    const m = new THREE.Mesh(geo, material);
    m.name = "terrain";
    m.receiveShadow = true;
    return m;
  }
}

/** Cuts a grid geometry to a circle: vertices outside move onto the rim
 * (along their radius, on the ground there), triangles wholly outside go. */
function clipToDisc(g: THREE.BufferGeometry, gr: Grid, c: { cx: number; cz: number; r: number }) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const out = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const d = Math.hypot(x - c.cx, z - c.cz);
    if (d <= c.r) continue;
    out[i] = 1;
    const k = c.r / d;
    const nx = c.cx + (x - c.cx) * k;
    const nz = c.cz + (z - c.cz) * k;
    pos.setXYZ(i, nx, sampleGrid(gr, nx, nz), nz);
  }
  const src = g.index!.array;
  const idx: number[] = [];
  for (let t = 0; t < src.length; t += 3) {
    const a = src[t]!, b = src[t + 1]!, e = src[t + 2]!;
    if (out[a] && out[b] && out[e]) continue;
    idx.push(a, b, e);
  }
  g.setIndex(idx);
}

/** The disc's edge: a gold band just inside the rim, raised a little, and an
 * earth wall from it down to a level foot (one mesh, vertex colours). */
function rimMesh(gr: Grid, d: DiscSpec, material: THREE.Material): THREE.Mesh {
  const N = Math.max(180, Math.round((Math.PI * 2 * d.r) / 10));
  const P: number[] = [];
  const Nn: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const gold = new THREE.Color("#d9b25f");
  const earthTop = new THREE.Color("#a27f5a");
  const earthFoot = new THREE.Color("#4e3c30");
  const ground: number[] = [];
  let foot = Infinity;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const y = sampleGrid(gr, d.cx + Math.cos(a) * d.r, d.cz + Math.sin(a) * d.r);
    ground.push(y);
    foot = Math.min(foot, y);
  }
  foot -= RIM.depth;
  // Per angle: inner foot of the band, inner top, outer top (band), outer
  // top and foot (wall, its own vertices for a sharp crease).
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const cs = Math.cos(a), sn = Math.sin(a);
    const ri = d.r - RIM.band;
    const yi = sampleGrid(gr, d.cx + cs * ri, d.cz + sn * ri);
    const yo = ground[i]!;
    const top = Math.max(yi, yo) + RIM.lift;
    const at = (r: number, y: number) => P.push(d.cx + cs * r, y, d.cz + sn * r);
    at(ri, yi - 0.2); Nn.push(-cs, 0, -sn); C.push(gold.r, gold.g, gold.b);
    at(ri, top); Nn.push(0, 1, 0); C.push(gold.r, gold.g, gold.b);
    at(d.r, top); Nn.push(0, 1, 0); C.push(gold.r, gold.g, gold.b);
    at(d.r, top); Nn.push(cs, 0, sn); C.push(earthTop.r, earthTop.g, earthTop.b);
    at(d.r, foot); Nn.push(cs, 0, sn); C.push(earthFoot.r, earthFoot.g, earthFoot.b);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 5;
    const b = ((i + 1) % N) * 5;
    // Inner lip, band, wall (all facing outward / up).
    for (const [p, q] of [[0, 1], [1, 2], [3, 4]] as const) I.push(a + p, b + p, a + q, b + p, b + q, a + q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.name = "terrain";
  m.userData.rim = true;
  return m;
}

/** 3×3 box blur, `passes` times (edges clamped). */
function blurGrid(g: Grid, passes: number) {
  const row = g.n + 1;
  let src: Float32Array = g.h;
  let dst: Float32Array = new Float32Array(src.length);
  for (let p = 0; p < passes; p++) {
    for (let iz = 0; iz < row; iz++) {
      for (let ix = 0; ix < row; ix++) {
        let s = 0;
        for (let dz = -1; dz <= 1; dz++) {
          const z = Math.min(row - 1, Math.max(0, iz + dz));
          for (let dx = -1; dx <= 1; dx++) s += src[z * row + Math.min(row - 1, Math.max(0, ix + dx))]!;
        }
        dst[iz * row + ix] = s / 9;
      }
    }
    [src, dst] = [dst, src];
  }
  g.h.set(src);
}

/** Appends a 40 m curtain around a grid geometry's edge. */
function withSkirt(g: THREE.BufferGeometry, n: number): THREE.BufferGeometry {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const col = g.attributes.color as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const row = n + 1;
  const ring: number[] = [];
  for (let i = 0; i < n; i++) ring.push(i); // z0 edge
  for (let i = 0; i < n; i++) ring.push(i * row + n); // x1 edge
  for (let i = n; i > 0; i--) ring.push(n * row + i); // z1 edge
  for (let i = n; i > 0; i--) ring.push(i * row); // x0 edge
  const P = Array.from(pos.array as Float32Array);
  const N = Array.from(nor.array as Float32Array);
  const C = Array.from(col.array as Float32Array);
  const U = Array.from(uv.array as Float32Array);
  const idx = Array.from(g.index!.array);
  const base = pos.count;
  for (const v of ring) {
    P.push(pos.getX(v), pos.getY(v) - 40, pos.getZ(v));
    N.push(nor.getX(v), nor.getY(v), nor.getZ(v));
    C.push(col.getX(v), col.getY(v), col.getZ(v));
    U.push(uv.getX(v), uv.getY(v));
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const a2 = base + i;
    const b2 = base + ((i + 1) % ring.length);
    // Both windings: the curtain is seen from outside only through gaps.
    idx.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  out.setIndex(idx);
  return out;
}

/** Densifies a polyline to roughly `step` metres and drapes it on the terrain. */
export function drape(t: Terrain, pts: [number, number][], step: number, lift: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i]!;
    const [x1, z1] = pts[i + 1]!;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let k = 0; k < n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      const z = z0 + ((z1 - z0) * k) / n;
      out.push(new THREE.Vector3(x, t.surface(x, z) + lift, z));
    }
  }
  const [xl, zl] = pts[pts.length - 1]!;
  out.push(new THREE.Vector3(xl, t.surface(xl, zl) + lift, zl));
  return out;
}

type RibbonOut = { pos: number[]; uv: number[]; idx: number[]; extra?: number[]; side?: number[] };
export type RibbonOpts = {
  /** Keeps each edge at least `lift` above this ground (cross slopes). */
  ground?: (x: number, z: number) => number;
  lift?: number;
  /** Round ends, so streets that meet at a node join without a notch. */
  caps?: boolean;
  /** Segments in each round end (default 6). */
  capSegments?: number;
};

/** Unit side vectors with mitred joins (scaled so the width holds on bends). */
function sides(points: THREE.Vector3[]): [number, number, number][] {
  const n = points.length;
  const out: [number, number, number][] = [];
  const seg = (i: number): [number, number] => {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  for (let i = 0; i < n; i++) {
    const d0 = seg(Math.max(0, i - 1));
    const d1 = seg(Math.min(n - 2, i));
    let sx = -(d0[1] + d1[1]);
    let sz = d0[0] + d1[0];
    const l = Math.hypot(sx, sz);
    if (l < 1e-4) {
      out.push([-d1[1], d1[0], 1]);
      continue;
    }
    sx /= l;
    sz /= l;
    const cos = sx * -d1[1] + sz * d1[0];
    out.push([sx, sz, Math.min(2.2, 1 / Math.max(0.45, cos))]);
  }
  return out;
}

const pushTri = (idx: number[], pos: number[], a: number, b: number, c: number) => {
  const ax = pos[a * 3]!, az = pos[a * 3 + 2]!;
  const bx = pos[b * 3]!, bz = pos[b * 3 + 2]!;
  const cx = pos[c * 3]!, cz = pos[c * 3 + 2]!;
  const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
  if (up >= 0) idx.push(a, b, c);
  else idx.push(a, c, b);
};

/** Appends a ribbon along points into shared arrays (u = metres along,
 * v = 0..1 across). With `out.side`, vertices stay on the centre line and
 * carry their side vector (±unit × miter) for a width set in the shader. */
export function ribbonInto(points: THREE.Vector3[], width: number, out: RibbonOut, extra?: number[], opts: RibbonOpts = {}) {
  const n = points.length;
  if (n < 2) return 0;
  const start = out.pos.length / 3;
  const half = width / 2;
  const sd = sides(points);
  const shaderWidth = !!out.side;
  const lift = opts.lift ?? 0;
  const vert = (p: THREE.Vector3, ox: number, oz: number, u: number, v: number) => {
    if (shaderWidth) {
      out.pos.push(p.x, p.y, p.z);
      out.side!.push(ox, 0, oz);
    } else {
      const x = p.x + ox * half;
      const z = p.z + oz * half;
      const y = opts.ground ? Math.max(p.y, opts.ground(x, z) + lift) : p.y;
      out.pos.push(x, y, z);
    }
    out.uv.push(u, v);
    if (extra && out.extra) out.extra.push(...extra);
  };
  let along = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i]!;
    const [sx, sz, m] = sd[i]!;
    if (i > 0) along += Math.hypot(p.x - points[i - 1]!.x, p.z - points[i - 1]!.z);
    vert(p, sx * m, sz * m, along, 0);
    vert(p, -sx * m, -sz * m, along, 1);
    if (i < n - 1) {
      const k = start + i * 2;
      out.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); // counter-clockwise from above
    }
  }
  if (opts.caps && !shaderWidth) {
    const K = opts.capSegments ?? 6;
    for (const end of [0, n - 1]) {
      const p = points[end]!;
      const [sx, sz] = sd[end]!;
      // Outward direction along the street at this end.
      const q = points[end === 0 ? 1 : n - 2]!;
      let ox = p.x - q.x;
      let oz = p.z - q.z;
      const l = Math.hypot(ox, oz) || 1;
      ox /= l;
      oz /= l;
      const u0 = end === 0 ? 0 : along;
      const c = out.pos.length / 3;
      vert(p, 0, 0, u0, 0.5);
      const ring: number[] = [];
      for (let k = 0; k <= K; k++) {
        const a = (k / K) * Math.PI;
        // From +side, around the outward tip, to −side.
        const dx = sx * Math.cos(a) + ox * Math.sin(a);
        const dz = sz * Math.cos(a) + oz * Math.sin(a);
        ring.push(out.pos.length / 3);
        vert(p, dx, dz, u0 + (end === 0 ? -1 : 1) * Math.sin(a) * half, 0.5 - Math.cos(a) * 0.5);
      }
      for (let k = 0; k < K; k++) pushTri(out.idx, out.pos, c, ring[k]!, ring[k + 1]!);
    }
  }
  return along;
}

/** A single ribbon geometry (routes). */
export function ribbon(points: THREE.Vector3[], width: number): THREE.BufferGeometry {
  const o = { pos: [] as number[], uv: [] as number[], idx: [] as number[] };
  const len = ribbonInto(points, width, o);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(o.uv, 2));
  g.setIndex(o.idx);
  g.computeVertexNormals();
  g.userData.length = len;
  return g;
}

/** A line whose width is set in the shader (constant on screen): vertices
 * on the centre line with an `aSide` vector. */
export function pathGeometry(points: THREE.Vector3[]): THREE.BufferGeometry {
  const o = { pos: [] as number[], uv: [] as number[], idx: [] as number[], side: [] as number[] };
  const len = ribbonInto(points, 1, o);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(o.uv, 2));
  g.setAttribute("aSide", new THREE.Float32BufferAttribute(o.side, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(o.pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(o.idx);
  g.computeBoundingSphere();
  if (g.boundingSphere) g.boundingSphere.radius += 200;
  g.userData.length = len;
  return g;
}
