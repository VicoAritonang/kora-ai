// The lite city: the same OpenStreetMap city, drawn as a semi-3D map for an
// ordinary laptop. Houses and small blocks become plain boxes on their
// best-fitting rectangle (10 triangles each), other footprints are
// simplified, light is baked into the colours (unlit materials, no noise),
// roof tanks are left out, domes and minarets are low-poly, footways and
// steps are not drawn, and everything is cut into 1 km tiles so what is off
// screen or past the haze is not drawn at all. With a focus (see focus.ts)
// only the disc around the main mosque is drawn: buildings wholly inside it
// (its heroes are left to the full renderer), streets cut at its rim.
import * as THREE from "three/webgpu";
import type { Focus } from "./focus";
import { orient, ring, seedOf, type BuildingInfo, type CityGeo, type CityModel, type CitySkip } from "./city";
import { buildingLiteMaterial, domeLiteMaterial, flatLiteMaterial, KINDS, PALETTE, roadLiteMaterial, type Kind, type Shared } from "./materials";
import { drape, ribbonInto, type Terrain } from "./terrain";

const TILE = 1000;
const tileKey = (x: number, z: number) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;

// A fixed, soft "map" sun from the south-east, high up.
const SUN = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
export const LITE_SUN = SUN;
const wallShade = (nx: number, nz: number) => 0.5 + 0.42 * Math.max(0, nx * SUN.x + nz * SUN.z) / Math.hypot(SUN.x, SUN.z);

const SIMPLE = new Set<Kind>(["house_villa", "house_traditional", "house_apartment", "rest_cafe", "rest_fast", "rest_family"]);
const KEEP_HOLES = new Set<Kind>(["mosque_main", "kaaba"]);

// ---------------------------------------------------------------- shapes --

function hull(pts: [number, number][]): [number, number][] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: number[], a: number[], b: number[]) => (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!);
  const lo: [number, number][] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: [number, number][] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (up.length >= 2 && cross(up[up.length - 2]!, up[up.length - 1]!, q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** The smallest rectangle around a footprint (rotating calipers on its hull). */
export function minRect(pts: [number, number][]): [number, number][] {
  const h = hull(pts);
  if (h.length < 3) return pts;
  let best: [number, number][] = h;
  let area = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i]!;
    const b = h[(i + 1) % h.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (b[0] - a[0]) / len;
    const uz = (b[1] - a[1]) / len;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [x, z] of h) {
      const pu = x * ux + z * uz;
      const pv = -x * uz + z * ux;
      minU = Math.min(minU, pu); maxU = Math.max(maxU, pu);
      minV = Math.min(minV, pv); maxV = Math.max(maxV, pv);
    }
    const ar = (maxU - minU) * (maxV - minV);
    if (ar < area) {
      area = ar;
      const at = (pu: number, pv: number): [number, number] => [pu * ux - pv * uz, pu * uz + pv * ux];
      best = [at(minU, minV), at(maxU, minV), at(maxU, maxV), at(minU, maxV)];
    }
  }
  return best;
}

/** Douglas–Peucker on a closed ring (keeps at least a triangle). */
export function simplifyRing(r: [number, number][], tol: number): [number, number][] {
  if (r.length <= 4) return r;
  const keep = new Uint8Array(r.length);
  const dp = (i0: number, i1: number) => {
    const [ax, az] = r[i0]!;
    const [bx, bz] = r[i1 % r.length]!;
    const dx = bx - ax, dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    let far = -1, fd = tol;
    for (let i = i0 + 1; i < i1; i++) {
      const [px, pz] = r[i]!;
      const d = Math.abs((px - ax) * dz - (pz - az) * dx) / l;
      if (d > fd) { fd = d; far = i; }
    }
    if (far >= 0) {
      keep[far] = 1;
      dp(i0, far);
      dp(far, i1);
    }
  };
  // Split at the vertex farthest from the first, so both halves are open.
  let split = 1, sd = -1;
  for (let i = 1; i < r.length; i++) {
    const d = Math.hypot(r[i]![0] - r[0]![0], r[i]![1] - r[0]![1]);
    if (d > sd) { sd = d; split = i; }
  }
  keep[0] = 1;
  keep[split] = 1;
  dp(0, split);
  dp(split, r.length);
  const out = r.filter((_, i) => keep[i]);
  return out.length >= 3 ? out : r;
}

// ---------------------------------------------------------------- buckets --

type Bucket = { pos: number[]; col: number[]; uv: number[]; win: number[]; idx: number[]; owners: number[] };
const bucket = (): Bucket => ({ pos: [], col: [], uv: [], win: [], idx: [], owners: [] });

export async function buildCityLite(
  geo: CityGeo,
  t: Terrain,
  u: Shared,
  skip: CitySkip = {},
  pause: (stage: "roads" | "areas") => Promise<void> = async () => undefined,
  focus?: Focus,
): Promise<CityModel> {
  const group = new THREE.Group();
  const info: BuildingInfo[] = [];
  const poiAnchor = new Map<string, THREE.Vector3>();
  const kindOf = (k: number): Kind => (KINDS.includes(geo.kinds[k] as Kind) ? (geo.kinds[k] as Kind) : "block");
  const tiles = new Map<string, Bucket>();
  const domes: { x: number; y: number; z: number; r: number; green?: boolean }[] = [];
  const minarets: { x: number; y: number; z: number; h: number }[] = [];
  const c = new THREE.Color();
  const roofTint = new THREE.Color(0.96, 0.94, 0.9);
  let mainOutline: [number, number][] | null = null;
  let mainArea = 0;

  geo.buildings.forEach((b, bi) => {
    const kind = kindOf(b.k);
    const outer = ring(b.p);
    if (outer.length < 3) {
      info.push({ kind, height: b.h, inferred: !!b.g, centre: new THREE.Vector3(), top: 0 });
      return;
    }
    let cx = 0, cz = 0, ground = Infinity;
    for (const [x, z] of outer) {
      cx += x;
      cz += z;
      ground = Math.min(ground, t.surface(x, z));
    }
    cx /= outer.length;
    cz /= outer.length;
    const top = ground + b.h;
    info.push({ kind, height: b.h, inferred: !!b.g, centre: new THREE.Vector3(cx, top, cz), top });
    if (kind === "mosque_main" && !b.m) {
      let a = 0;
      for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) a += (outer[j]![0] + outer[i]![0]) * (outer[j]![1] - outer[i]![1]);
      if (Math.abs(a / 2) > mainArea) {
        mainArea = Math.abs(a / 2);
        mainOutline = outer;
      }
    }
    if (b.x || skip.building?.(bi) || (focus && !focus.building(bi))) return;
    const base = ground + (b.m ?? 0);
    if (top - base < 0.3) return;
    const seed = seedOf(bi);
    const pal = PALETTE[kind];
    c.set(pal[Math.floor(seed * pal.length) % pal.length]!);
    if (b.c && kind !== "mosque_main") {
      try {
        c.set(b.c);
      } catch {
        /* unknown colour name */
      }
    }
    // Unlit, the pale palette needs the weight that lighting gives it in full.
    c.multiplyScalar(0.86);
    // Plain boxes for houses and small blocks; the rest keep a simplified
    // footprint (and the main mosques their courtyards).
    const simple = SIMPLE.has(kind) || !!b.g || (kind === "block" && b.h < 20);
    const shape = simple ? minRect(outer) : simplifyRing(outer, 1.5);
    const holes = KEEP_HOLES.has(kind) ? (b.i ?? []).map(ring).filter((h) => h.length >= 3) : [];
    const rings = [orient(shape, shape, false), ...holes.map((h) => orient(h, shape, true))];
    const glass = !simple && b.h >= 25 ? Math.min(0.8, 0.45 + seed * 0.3) : 0;
    const B = tiles.get(tileKey(cx, cz)) ?? bucket();
    tiles.set(tileKey(cx, cz), B);
    const firstTri = B.idx.length / 3;
    for (const r of rings) {
      for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i]!;
        const [bx, bz] = r[(i + 1) % r.length]!;
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.05) continue;
        const sh = wallShade((bz - az) / len, -(bx - ax) / len);
        const k = B.pos.length / 3;
        B.pos.push(ax, base, az, bx, base, bz, bx, top, bz, ax, top, az);
        // Darker at the foot of the wall: a hint of contact shadow.
        for (const f of [0.72, 0.72, 1, 1]) B.col.push(c.r * sh * f, c.g * sh * f, c.b * sh * f);
        const vb = base - ground;
        const vt = top - ground;
        B.uv.push(0, vb, len, vb, len, vt, 0, vt);
        B.win.push(glass, glass, glass, glass);
        B.idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
      }
    }
    // Roof (light, as most are).
    const rc = c.clone().lerp(roofTint, 0.35).multiplyScalar(0.94);
    if (b.rc) {
      try {
        rc.set(b.rc);
      } catch {
        /* unknown colour name */
      }
    }
    const flat = [...rings[0]!, ...rings.slice(1).flat()];
    const faces = rings[0]!.length === 4 && rings.length === 1 ? [[0, 1, 2], [0, 2, 3]] : THREE.ShapeUtils.triangulateShape(rings[0]!.map(([x, z]) => new THREE.Vector2(x, z)), rings.slice(1).map((r) => r.map(([x, z]) => new THREE.Vector2(x, z))));
    const k0 = B.pos.length / 3;
    for (const [x, z] of flat) {
      B.pos.push(x, top, z);
      B.col.push(rc.r, rc.g, rc.b);
      B.uv.push(x, z);
      B.win.push(0);
    }
    for (const [i0, i1, i2] of faces) {
      const p0 = flat[i0!]!, p1 = flat[i1!]!, p2 = flat[i2!]!;
      const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
      if (up >= 0) B.idx.push(k0 + i0!, k0 + i1!, k0 + i2!);
      else B.idx.push(k0 + i0!, k0 + i2!, k0 + i1!);
    }
    for (let tri = firstTri; tri < B.idx.length / 3; tri++) B.owners.push(bi);
    // Domes and minarets stay (they say "mosque" from far away); tanks go.
    const r0 = Math.min(...outer.map(([x, z]) => Math.hypot(x - cx, z - cz)));
    if (b.r === "dome" || b.r === "onion") domes.push({ x: cx, y: top, z: cz, r: Math.max(1.5, r0 * 0.95), green: b.c === "green" });
    else if ((kind === "mosque_s" || kind === "mosque_m" || kind === "mosque_l") && !b.m) {
      domes.push({ x: cx, y: top, z: cz, r: Math.min(16, Math.max(3, r0 * 0.7)) });
      const corner = outer.reduce((best, p) => (Math.hypot(p[0] - cx, p[1] - cz) > Math.hypot(best[0] - cx, best[1] - cz) ? p : best), outer[0]!);
      minarets.push({ x: corner[0] + (cx - corner[0]) * 0.12, y: ground, z: corner[1] + (cz - corner[1]) * 0.12, h: kind === "mosque_s" ? 18 : kind === "mosque_m" ? 28 : 40 });
    }
  });

  const bMat = buildingLiteMaterial(u);
  for (const B of tiles.values()) {
    if (!B.idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(B.col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(B.uv, 2));
    g.setAttribute("aWin", new THREE.Float32BufferAttribute(B.win, 1));
    g.setIndex(B.idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, bMat);
    mesh.name = "buildings";
    mesh.userData.owners = Int32Array.from(B.owners);
    group.add(mesh);
  }

  const m4 = new THREE.Matrix4();
  const domeGeo = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const [list, mat] of [[domes.filter((d) => !d.green), domeLiteMaterial(u)], [domes.filter((d) => d.green), domeLiteMaterial(u, "#2f8f5b")]] as const) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(domeGeo, mat, list.length);
    list.forEach((d, i) => inst.setMatrixAt(i, m4.makeScale(d.r, d.r * 0.9, d.r).setPosition(d.x, d.y, d.z)));
    group.add(inst);
  }
  const allMinarets = minarets.concat(
    geo.minarets
      .filter(([x, z]) => !skip.minaret?.(x! / 10, z! / 10) && (!focus || focus.inside(x! / 10, z! / 10)))
      .map(([x, z, h]) => ({ x: x! / 10, y: t.surface(x! / 10, z! / 10), z: z! / 10, h: h! / 10 })),
  );
  if (allMinarets.length) {
    const shaft = new THREE.CylinderGeometry(0.8, 1, 1, 6).translate(0, 0.5, 0);
    const tip = new THREE.ConeGeometry(0.9, 0.12, 6).translate(0, 1.06, 0);
    const mat = domeLiteMaterial(u);
    for (const part of [shaft, tip]) {
      const inst = new THREE.InstancedMesh(part, mat, allMinarets.length);
      allMinarets.forEach((mn, i) => {
        const r = Math.max(1.2, mn.h / 26);
        inst.setMatrixAt(i, m4.makeScale(r, mn.h, r).setPosition(mn.x, mn.y, mn.z));
      });
      group.add(inst);
    }
  }

  // ---- roads: no footways or steps; sparser samples; simple round ends
  await pause("roads");
  const walk = new Set(["pedestrian", "living_street"]);
  const major = new Set(["motorway", "trunk", "primary", "secondary", "tertiary"]);
  const ground = (x: number, z: number) => t.surface(x, z);
  const rtiles = new Map<string, { pos: number[]; uv: number[]; idx: number[]; extra: number[] }>();
  for (const r of geo.roads) {
    if (r.u || r.t === "footway" || r.t === "steps") continue;
    const all = ring(r.p);
    if (all.length < 2 || skip.road?.(all)) continue;
    // Cut at the rim, a half-width short so the round ends stay on the disc.
    for (const pts of focus ? focus.clip(all, r.w / 2 + 2) : [all]) {
      const mid = pts[Math.floor(pts.length / 2)]!;
      const key = tileKey(mid[0], mid[1]);
      const R = rtiles.get(key) ?? { pos: [], uv: [], idx: [], extra: [] };
      rtiles.set(key, R);
      const lift = r.b ? 2 : 0.2;
      ribbonInto(drape(t, pts, 18, lift), r.w, R, [walk.has(r.t) ? 1 : 0, major.has(r.t) ? 1 : 0], { ground, lift, caps: true, capSegments: 3 });
    }
  }
  const rMat = roadLiteMaterial(u);
  for (const R of rtiles.values()) {
    if (!R.idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(R.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(R.uv, 2));
    g.setAttribute("aRoad", new THREE.Float32BufferAttribute(R.extra, 2));
    g.setIndex(R.idx);
    g.computeBoundingSphere();
    const roads = new THREE.Mesh(g, rMat);
    roads.name = "roads";
    group.add(roads);
  }

  // ---- parks, plazas, water: flat colours
  await pause("areas");
  const AREA: Record<string, string> = { park: "#6f8f4e", plaza: "#ece8df", water: "#3f8796" };
  for (const kind of ["park", "plaza", "water"] as const) {
    const ap: number[] = [];
    const ai: number[] = [];
    for (const a of geo.areas.filter((x) => x.t === kind)) {
      const outer = ring(a.p);
      if (outer.length < 3 || skip.area?.(outer)) continue;
      if (focus && !outer.every(([x, z]) => focus.inside(x, z))) continue;
      const holes = (a.i ?? []).map(ring);
      const faces = THREE.ShapeUtils.triangulateShape(outer.map(([x, z]) => new THREE.Vector2(x, z)), holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))));
      const flat = [...outer, ...holes.flat()];
      const k0 = ap.length / 3;
      for (const [x, z] of flat) ap.push(x, t.surface(x, z) + 0.4, z);
      for (const [i0, i1, i2] of faces) {
        const p0 = flat[i0!]!, p1 = flat[i1!]!, p2 = flat[i2!]!;
        const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
        if (up >= 0) ai.push(k0 + i0!, k0 + i1!, k0 + i2!);
        else ai.push(k0 + i0!, k0 + i2!, k0 + i1!);
      }
    }
    if (!ai.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(ap, 3));
    g.setIndex(ai);
    const mesh = new THREE.Mesh(g, flatLiteMaterial(u, { color: AREA[kind], push: [0.0007, 0.08] }));
    mesh.name = "areas";
    group.add(mesh);
  }

  for (const [id, bi] of geo.pois) {
    const b = info[bi];
    if (b && b.top) {
      poiAnchor.set(id, new THREE.Vector3(b.centre.x, b.top + 4, b.centre.z));
      b.poi = id;
    }
  }

  return {
    group,
    buildingMesh: null,
    buildingAt: (face, mesh) => (mesh?.userData.owners as Int32Array | undefined)?.[face] ?? -1,
    info,
    poiAnchor,
    mainOutline,
    dispose: () => {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
    },
  };
}

