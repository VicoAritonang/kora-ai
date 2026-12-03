// A real city from OpenStreetMap: footprints extruded to their mapped height
// (OSM Simple 3D Buildings: parts with min_height, dome roofs), typed
// buildings (three kinds of houses, restaurants, hotels, mosques), roads,
// parks and plazas. Blocks OSM does not map yet arrive pre-inferred along
// the real streets and are flagged, so the info card can say so.
import * as THREE from "three/webgpu";
import { areaMaterial, buildingMaterial, KINDS, marbleMaterial, PALETTE, roadMaterial, type Kind, type Shared } from "./materials";
import { drape, ribbonInto, type GradeRoad, type Terrain } from "./terrain";
import type { TerrainInfo } from "./dem";

export type CityGeo = {
  v: number;
  city: string;
  origin: [number, number];
  attribution: string;
  kinds: string[];
  terrain: TerrainInfo;
  buildings: { k: number; h: number; m?: number; p: number[]; i?: number[][]; g?: 1; x?: 1; r?: string; c?: string; rc?: string }[];
  roads: { t: string; w: number; p: number[]; b?: 1; u?: 1 }[];
  areas: { t: "park" | "plaza" | "water"; p: number[]; i?: number[][] }[];
  minarets: number[][];
  pois: [string, number][];
};

export type BuildingInfo = { kind: Kind; height: number; inferred: boolean; centre: THREE.Vector3; top: number; poi?: string };

export type CityModel = {
  group: THREE.Group;
  buildingMesh: THREE.Mesh | null;
  /** Which building a face belongs to (the lite city passes its tile mesh). */
  buildingAt: (faceIndex: number, mesh?: THREE.Object3D) => number;
  info: BuildingInfo[];
  poiAnchor: Map<string, THREE.Vector3>;
  mainOutline: [number, number][] | null;
  dispose: () => void;
};

export const ring = (flat: number[]): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i]! / 10, flat[i + 1]! / 10]);
  return out;
};

export function inside(p: [number, number], r: [number, number][]) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (r[i]![1] > p[1] !== r[j]![1] > p[1] && p[0] < ((r[j]![0] - r[i]![0]) * (p[1] - r[i]![1])) / (r[j]![1] - r[i]![1]) + r[i]![0]) c = !c;
  }
  return c;
}

/** Orients a ring so the wall normal (dz, −dx) of its edges points away from
 * the building: outward for the outline, into the hole for a courtyard. */
export function orient(r: [number, number][], outline: [number, number][], hole: boolean) {
  for (let i = 0; i < r.length; i++) {
    const a = r[i]!;
    const b = r[(i + 1) % r.length]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const probe: [number, number] = [(a[0] + b[0]) / 2 + (dz / len) * 0.3, (a[1] + b[1]) / 2 - (dx / len) * 0.3];
    const ok = hole ? inside(probe, r) : !inside(probe, outline);
    return ok ? r : r.slice().reverse();
  }
  return r;
}

export const seedOf = (i: number) => {
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** What a landmark module (the Prophet's Mosque) draws itself instead. */
export type CitySkip = {
  building?: (index: number) => boolean;
  road?: (pts: [number, number][]) => boolean;
  area?: (pts: [number, number][]) => boolean;
  /** Free-standing mapped minarets (scene metres). */
  minaret?: (x: number, z: number) => boolean;
};

const MAJOR = new Set(["motorway", "trunk", "primary", "secondary", "tertiary"]);

/** The streets the ground is graded to (not tunnels or bridges, which
 * leave the ground alone). */
export function gradeRoads(geo: CityGeo, skip: CitySkip = {}): GradeRoad[] {
  const out: GradeRoad[] = [];
  for (const r of geo.roads) {
    if (r.u || r.b || r.t === "footway" || r.t === "steps") continue;
    const pts = ring(r.p);
    if (pts.length < 2 || skip.road?.(pts)) continue;
    out.push({ pts, w: r.w, major: MAJOR.has(r.t) });
  }
  return out;
}

/** Builds the city; `pause` lets the caller yield a frame (and report
 * progress) between the heavy stages. */
export async function buildCity(
  geo: CityGeo,
  t: Terrain,
  u: Shared,
  skip: CitySkip = {},
  pause: (stage: "roads" | "areas") => Promise<void> = async () => undefined,
): Promise<CityModel> {
  const group = new THREE.Group();
  const info: BuildingInfo[] = [];
  const poiAnchor = new Map<string, THREE.Vector3>();
  const kindOf = (k: number): Kind => (KINDS.includes(geo.kinds[k] as Kind) ? (geo.kinds[k] as Kind) : "block");

  // ---- buildings
  const pos: number[] = [];
  const nor: number[] = [];
  const uvs: number[] = [];
  const col: number[] = [];
  const dat: number[] = [];
  const idx: number[] = [];
  const triOwner: number[] = [];
  const domes: { x: number; y: number; z: number; r: number; green?: boolean }[] = [];
  const minarets: { x: number; y: number; z: number; h: number }[] = [];
  const tanks: { x: number; y: number; z: number }[] = [];
  const c = new THREE.Color();
  let mainOutline: [number, number][] | null = null;
  let mainArea = 0;

  geo.buildings.forEach((b, bi) => {
    const kind = kindOf(b.k);
    const outer = ring(b.p);
    if (outer.length < 3) {
      info.push({ kind, height: b.h, inferred: !!b.g, centre: new THREE.Vector3(), top: 0 });
      return;
    }
    let cx = 0;
    let cz = 0;
    let ground = Infinity;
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
    if (b.x) return; // replaced by its building:parts
    if (skip.building?.(bi)) return;
    const base = ground + (b.m ?? 0);
    if (top - base < 0.3) return;
    const seed = seedOf(bi);
    const pal = PALETTE[kind];
    c.set(pal[Math.floor(seed * pal.length) % pal.length]!);
    // Mapped colours win, except the main mosque's walls (OSM tints the
    // marble brown; it reads as white stone in reality).
    if (b.c && kind !== "mosque_main") {
      try {
        c.set(b.c);
      } catch {
        /* unknown colour name */
      }
    }
    const rc = c.clone();
    if (b.rc) {
      try {
        rc.set(b.rc);
      } catch {
        /* unknown colour name */
      }
    }
    const holes = (b.i ?? []).map(ring).filter((h) => h.length >= 3);
    const rings = [orient(outer, outer, false), ...holes.map((h) => orient(h, outer, true))];
    const firstTri = idx.length / 3;
    const v0 = pos.length / 3;
    // Walls.
    for (const r of rings) {
      let along = 0;
      for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i]!;
        const [bx, bz] = r[(i + 1) % r.length]!;
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        const nx = dz / len;
        const nz = -dx / len;
        const k = pos.length / 3;
        pos.push(ax, base, az, bx, base, bz, bx, top, bz, ax, top, az);
        for (let q = 0; q < 4; q++) {
          nor.push(nx, 0, nz);
          col.push(c.r, c.g, c.b);
          dat.push(KINDS.indexOf(kind), seed, b.h);
        }
        const vb = base - ground;
        const vt = top - ground;
        uvs.push(along, vb, along + len, vb, along + len, vt, along, vt);
        idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
        along += len;
      }
    }
    // Roof.
    const contour = rings[0]!.map(([x, z]) => new THREE.Vector2(x, z));
    const holeV = rings.slice(1).map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
    const flat = [...rings[0]!, ...rings.slice(1).flat()];
    const faces = THREE.ShapeUtils.triangulateShape(contour, holeV);
    const k0 = pos.length / 3;
    for (const [x, z] of flat) {
      pos.push(x, top, z);
      nor.push(0, 1, 0);
      uvs.push(x, z);
      col.push(rc.r, rc.g, rc.b);
      dat.push(KINDS.indexOf(kind), seed, b.h);
    }
    for (const [i0, i1, i2] of faces) {
      const p0 = flat[i0!]!;
      const p1 = flat[i1!]!;
      const p2 = flat[i2!]!;
      const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
      if (up >= 0) idx.push(k0 + i0!, k0 + i1!, k0 + i2!);
      else idx.push(k0 + i0!, k0 + i2!, k0 + i1!);
    }
    for (let tri = firstTri; tri < idx.length / 3; tri++) triOwner.push(bi);
    void v0;

    // Character by kind.
    const r0 = Math.min(...outer.map(([x, z]) => Math.hypot(x - cx, z - cz)));
    if (b.r === "dome" || b.r === "onion") domes.push({ x: cx, y: top, z: cz, r: Math.max(1.5, r0 * 0.95), green: b.c === "green" });
    else if ((kind === "mosque_s" || kind === "mosque_m" || kind === "mosque_l") && !b.m) {
      domes.push({ x: cx, y: top, z: cz, r: Math.min(16, Math.max(3, r0 * 0.7)) });
      const corner = outer.reduce((best, p) => (Math.hypot(p[0] - cx, p[1] - cz) > Math.hypot(best[0] - cx, best[1] - cz) ? p : best), outer[0]!);
      const h = kind === "mosque_s" ? 18 : kind === "mosque_m" ? 28 : 40;
      minarets.push({ x: corner[0] + (cx - corner[0]) * 0.12, y: ground, z: corner[1] + (cz - corner[1]) * 0.12, h });
    } else if ((kind === "house_traditional" || kind === "house_apartment" || kind === "house_villa") && b.h < 30 && seed > 0.35) {
      tanks.push({ x: cx + (seed - 0.5) * r0, y: top, z: cz + (seed - 0.6) * r0 });
    }
  });

  let buildingMesh: THREE.Mesh | null = null;
  if (idx.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("aData", new THREE.Float32BufferAttribute(dat, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    buildingMesh = new THREE.Mesh(g, buildingMaterial(u));
    buildingMesh.name = "buildings";
    group.add(buildingMesh);
  }
  const owners = Int32Array.from(triOwner);

  // Domes, minarets and roof tanks, instanced.
  const marble = marbleMaterial(u);
  const green = marbleMaterial(u, "#2f8f5b");
  const m4 = new THREE.Matrix4();
  const domeGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const [list, mat] of [[domes.filter((d) => !d.green), marble], [domes.filter((d) => d.green), green]] as const) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(domeGeo, mat, list.length);
    list.forEach((d, i) => inst.setMatrixAt(i, m4.makeScale(d.r, d.r * 0.9, d.r).setPosition(d.x, d.y, d.z)));
    group.add(inst);
  }
  const allMinarets = minarets.concat(
    geo.minarets
      .filter(([x, z]) => !skip.minaret?.(x! / 10, z! / 10))
      .map(([x, z, h]) => ({ x: x! / 10, y: t.surface(x! / 10, z! / 10), z: z! / 10, h: h! / 10 })),
  );
  if (allMinarets.length) {
    const shaft = new THREE.CylinderGeometry(0.8, 1, 1, 10).translate(0, 0.5, 0);
    const gallery = new THREE.CylinderGeometry(1.5, 1.5, 0.05, 10).translate(0, 0.72, 0);
    const tip = new THREE.ConeGeometry(0.9, 0.12, 10).translate(0, 1.06, 0);
    const parts = [shaft, gallery, tip];
    for (const geoPart of parts) {
      const inst = new THREE.InstancedMesh(geoPart, marble, allMinarets.length);
      allMinarets.forEach((mn, i) => {
        const r = Math.max(1.2, mn.h / 26);
        inst.setMatrixAt(i, m4.makeScale(r, mn.h, r).setPosition(mn.x, mn.y, mn.z));
      });
      group.add(inst);
    }
  }
  if (tanks.length) {
    const tankGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.6, 8).translate(0, 0.8, 0);
    const inst = new THREE.InstancedMesh(tankGeo, new THREE.MeshStandardNodeMaterial({ color: "#e9eef0", roughness: 0.6 }), tanks.length);
    tanks.forEach((tk, i) => inst.setMatrixAt(i, m4.makeTranslation(tk.x, tk.y, tk.z)));
    group.add(inst);
  }

  // ---- roads
  await pause("roads");
  const ro = { pos: [] as number[], uv: [] as number[], idx: [] as number[], extra: [] as number[] };
  const walk = new Set(["footway", "steps", "pedestrian"]);
  const major = new Set(["motorway", "trunk", "primary", "secondary", "tertiary"]);
  const ground = (x: number, z: number) => t.surface(x, z);
  for (const r of geo.roads) {
    if (r.u) continue; // tunnels run under the mountains
    const pts = ring(r.p);
    if (pts.length < 2 || skip.road?.(pts)) continue;
    const lift = r.b ? 2 : 0.2;
    ribbonInto(drape(t, pts, 8, lift), r.w, ro, [walk.has(r.t) ? 1 : 0, major.has(r.t) ? 1 : 0], { ground, lift, caps: true });
  }
  if (ro.idx.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(ro.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(ro.uv, 2));
    g.setAttribute("aRoad", new THREE.Float32BufferAttribute(ro.extra, 2));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(ro.pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(ro.idx);
    const roads = new THREE.Mesh(g, roadMaterial(u));
    roads.name = "roads";
    group.add(roads);
  }

  // ---- parks, plazas, water
  await pause("areas");
  for (const kind of ["park", "plaza", "water"] as const) {
    const ap: number[] = [];
    const ai: number[] = [];
    for (const a of geo.areas.filter((x) => x.t === kind)) {
      const outer = ring(a.p);
      if (outer.length < 3 || skip.area?.(outer)) continue;
      const holes = (a.i ?? []).map(ring);
      const faces = THREE.ShapeUtils.triangulateShape(outer.map(([x, z]) => new THREE.Vector2(x, z)), holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z))));
      const flat = [...outer, ...holes.flat()];
      // Long triangles are split until they follow the ground (a park on a
      // slope would otherwise cut through the hill).
      const emit = (p0: [number, number], p1: [number, number], p2: [number, number], depth: number) => {
        const e01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const e12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
        const e20 = Math.hypot(p0[0] - p2[0], p0[1] - p2[1]);
        const longest = Math.max(e01, e12, e20);
        if (longest > 24 && depth < 14) {
          const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          if (longest === e01) {
            const m = mid(p0, p1);
            emit(p0, m, p2, depth + 1);
            emit(m, p1, p2, depth + 1);
          } else if (longest === e12) {
            const m = mid(p1, p2);
            emit(p0, p1, m, depth + 1);
            emit(p0, m, p2, depth + 1);
          } else {
            const m = mid(p2, p0);
            emit(p0, p1, m, depth + 1);
            emit(m, p1, p2, depth + 1);
          }
          return;
        }
        const k = ap.length / 3;
        for (const [x, z] of [p0, p1, p2]) ap.push(x, t.surface(x, z) + 0.3, z);
        const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
        if (up >= 0) ai.push(k, k + 1, k + 2);
        else ai.push(k, k + 2, k + 1);
      };
      for (const [i0, i1, i2] of faces) emit(flat[i0!]!, flat[i1!]!, flat[i2!]!, 0);
    }
    if (!ai.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(ap, 3));
    g.setIndex(ai);
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(ap.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const mesh = new THREE.Mesh(g, areaMaterial(u, kind));
    mesh.name = "areas";
    group.add(mesh);
  }

  // ---- where each place sits (on its building when it has one)
  for (const [id, bi] of geo.pois) {
    const b = info[bi];
    if (b && b.top) {
      poiAnchor.set(id, new THREE.Vector3(b.centre.x, b.top + 4, b.centre.z));
      b.poi = id;
    }
  }

  return {
    group,
    buildingMesh,
    buildingAt: (face) => owners[face] ?? -1,
    info,
    poiAnchor,
    mainOutline,
    dispose: () => {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | undefined;
        mat?.dispose?.();
      });
    },
  };
}
