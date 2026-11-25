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
  private grid: Float32Array | null = null;
  private flats: Flat[] = [];
  private seg = 0;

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
    const g = this.grid;
    if (!g) return this.height(x, z);
    const size = this.extent * 2;
    const n = this.seg;
    const fx = ((x + this.extent) / size) * n;
    const fz = ((z + this.extent) / size) * n;
    const ix = Math.min(n - 1, Math.max(0, Math.floor(fx)));
    const iz = Math.min(n - 1, Math.max(0, Math.floor(fz)));
    const u = Math.min(1, Math.max(0, fx - ix));
    const v = Math.min(1, Math.max(0, fz - iz));
    const row = n + 1;
    const a = g[iz * row + ix]!; // PlaneGeometry: a(0,0) b(0,1) c(1,1) d(1,0); faces abd, bcd
    const b = g[(iz + 1) * row + ix]!;
    const c = g[(iz + 1) * row + ix + 1]!;
    const d = g[iz * row + ix + 1]!;
    if (u + v <= 1) return a + (d - a) * u + (b - a) * v;
    return c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }

  /** The terrain mesh with vertex colours by height and slope. */
  mesh(material: THREE.Material, segments: number): THREE.Mesh {
    const size = this.extent * 2;
    const g = new THREE.PlaneGeometry(size, size, segments, segments);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const grid = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const y = this.height(pos.getX(i), pos.getZ(i));
      pos.setY(i, y);
      grid[i] = y;
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const y of grid) {
      if (y > -1) {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    }
    const colors = new Float32Array(pos.count * 3);
    const sand = new THREE.Color("#e3caa1");
    const sandDark = new THREE.Color("#c9a57a");
    const rock = new THREE.Color("#8e5f45");
    const rockDark = new THREE.Color("#5e4337");
    const basalt = new THREE.Color("#4f4440");
    const seaBed = new THREE.Color("#6f9fa3");
    const c = new THREE.Color();
    const row = segments + 1;
    const step = size / segments;
    for (let i = 0; i < pos.count; i++) {
      const ix = i % row;
      const iz = Math.floor(i / row);
      const y = grid[i]!;
      const yx = grid[iz * row + Math.min(row - 1, ix + 1)]!;
      const yz = grid[Math.min(row - 1, iz + 1) * row + ix]!;
      const slope = Math.min(1, (Math.abs(yx - y) + Math.abs(yz - y)) / (step * 0.6));
      const hn = Math.min(1, Math.max(0, (y - lo) / Math.max(1, hi - lo)));
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const n = fbm(x / 700, z / 700, this.seed + 5, 3);
      c.copy(sand).lerp(sandDark, n * 0.8).lerp(rock, Math.min(1, slope * 1.1 + hn * 0.35)).lerp(rockDark, Math.max(0, slope - 0.6) * 1.2);
      if (this.seed === 7 && n > 0.6) c.lerp(basalt, (n - 0.6) * 1.6); // Madinah's harrat lava fields
      if (y <= -1 && this.coast) c.copy(seaBed);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    this.grid = grid;
    this.seg = segments;
    const m = new THREE.Mesh(g, material);
    m.name = "terrain";
    return m;
  }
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

/** Appends a flat ribbon along points into shared arrays (u = metres along, v = 0..1 across). */
export function ribbonInto(
  points: THREE.Vector3[],
  width: number,
  out: { pos: number[]; uv: number[]; idx: number[]; extra?: number[] },
  extra?: number[],
) {
  const n = points.length;
  const start = out.pos.length / 3;
  let along = 0;
  const side = new THREE.Vector3();
  const dir = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = points[i]!;
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(n - 1, i + 1)]!;
    dir.subVectors(b, a).setY(0).normalize();
    side.set(-dir.z, 0, dir.x).multiplyScalar(width / 2);
    if (i > 0) along += p.distanceTo(points[i - 1]!);
    out.pos.push(p.x + side.x, p.y, p.z + side.z, p.x - side.x, p.y, p.z - side.z);
    out.uv.push(along, 0, along, 1);
    if (extra && out.extra) out.extra.push(...extra, ...extra);
    if (i < n - 1) {
      const k = start + i * 2;
      out.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); // counter-clockwise from above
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
