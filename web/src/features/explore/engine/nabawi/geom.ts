// Geometry builders for the mosque: buffers with metric uvs and a per-vertex
// tag (the part a vertex belongs to, or a wall edge's data), lathes with
// hard or smooth edges, flat-sided prisms, walls along a ring, the stepped
// merlons of the parapet and the crescent finials.
import * as THREE from "three/webgpu";
import type { XZ } from "./site";

/** Accumulates triangles with position, normal, uv and an extra attribute. */
export class Geo {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly ext: number[] = [];
  readonly idx: number[] = [];
  constructor(readonly extName = "aPart", readonly extSize = 1) {}

  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, ...e: number[]): number {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, w);
    for (let i = 0; i < this.extSize; i++) this.ext.push(e[i] ?? 0);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  /** a, b, c, d counter-clockwise as seen from the front. */
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d);
  }

  get count() {
    return this.pos.length / 3;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute(this.extName, new THREE.Float32BufferAttribute(this.ext, this.extSize));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export type Place = { x: number; y: number; z: number; rot?: number };

/**
 * A lathe around a vertical axis. profile: [radius, height] from bottom to
 * top. Hard: every profile segment gets its own normal (terraced mouldings);
 * smooth: normals blend along the profile (domes). uv: x = 0..1 around (or
 * metres of arc at the segment's radius when arcU), y = metres along the
 * profile from its start.
 */
export function lathe(g: Geo, profile: [number, number][], seg: number, part: number, at: Place, opts: { smooth?: boolean; arcU?: boolean; y0uv?: number } = {}) {
  const cumul: number[] = [opts.y0uv ?? 0];
  for (let i = 1; i < profile.length; i++) {
    cumul.push(cumul[i - 1]! + Math.hypot(profile[i]![0] - profile[i - 1]![0], profile[i]![1] - profile[i - 1]![1]));
  }
  const segNormal = (i: number): [number, number] => {
    const [r0, y0] = profile[i]!;
    const [r1, y1] = profile[i + 1]!;
    const dr = r1 - r0;
    const dy = y1 - y0;
    const l = Math.hypot(dr, dy) || 1;
    return [dy / l, -dr / l]; // outward (radial, up)
  };
  const rot = at.rot ?? 0;
  const ringV = (r: number, y: number, nr: number, ny: number, vv: number, rArc: number) => {
    const ids: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2 + rot;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ids.push(g.v(at.x + c * r, at.y + y, at.z + s * r, c * nr, ny, s * nr, opts.arcU ? (j / seg) * Math.PI * 2 * rArc : j / seg, vv, part));
    }
    return ids;
  };
  if (opts.smooth) {
    const rings: number[][] = [];
    for (let i = 0; i < profile.length; i++) {
      const a = i > 0 ? segNormal(i - 1) : segNormal(0);
      const b = i < profile.length - 1 ? segNormal(i) : segNormal(i - 1);
      let nr = a[0] + b[0];
      let ny = a[1] + b[1];
      const l = Math.hypot(nr, ny) || 1;
      nr /= l;
      ny /= l;
      rings.push(ringV(profile[i]![0], profile[i]![1], nr, ny, cumul[i]!, profile[i]![0]));
    }
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < seg; j++) g.quad(rings[i]![j]!, rings[i + 1]![j]!, rings[i + 1]![j + 1]!, rings[i]![j + 1]!);
    }
    return;
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const [nr, ny] = segNormal(i);
    const rArc = (profile[i]![0] + profile[i + 1]![0]) / 2;
    const lo = ringV(profile[i]![0], profile[i]![1], nr, ny, cumul[i]!, rArc);
    const hi = ringV(profile[i + 1]![0], profile[i + 1]![1], nr, ny, cumul[i + 1]!, rArc);
    for (let j = 0; j < seg; j++) g.quad(lo[j]!, hi[j]!, hi[j + 1]!, lo[j + 1]!);
  }
}

/**
 * A prism with flat faces. R: circumradius; faces start at angle rot + π/sides
 * so a square has its faces on the axes. uv: x = metres from the face's
 * middle, y = metres above y0 + uvBase.
 */
export function prism(g: Geo, sides: number, R: number, y0: number, y1: number, part: number, at: Place, uvBase = 0, cap = false) {
  const rot = (at.rot ?? 0) + Math.PI / sides;
  const half = R * Math.sin(Math.PI / sides);
  for (let i = 0; i < sides; i++) {
    const a0 = rot + (i / sides) * Math.PI * 2;
    const a1 = rot + ((i + 1) / sides) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const nx = Math.cos(am);
    const nz = Math.sin(am);
    const p0 = [at.x + Math.cos(a0) * R, at.z + Math.sin(a0) * R];
    const p1 = [at.x + Math.cos(a1) * R, at.z + Math.sin(a1) * R];
    const a = g.v(p0[0]!, at.y + y0, p0[1]!, nx, 0, nz, -half, uvBase, part);
    const b = g.v(p1[0]!, at.y + y0, p1[1]!, nx, 0, nz, half, uvBase, part);
    const c = g.v(p1[0]!, at.y + y1, p1[1]!, nx, 0, nz, half, uvBase + y1 - y0, part);
    const d = g.v(p0[0]!, at.y + y1, p0[1]!, nx, 0, nz, -half, uvBase + y1 - y0, part);
    g.quad(a, d, c, b);
  }
  if (cap) {
    const ids: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      ids.push(g.v(at.x + Math.cos(a) * R, at.y + y1, at.z + Math.sin(a) * R, 0, 1, 0, Math.cos(a) * R, Math.sin(a) * R, part));
    }
    for (let i = 1; i < sides - 1; i++) g.tri(ids[0]!, ids[i + 1]!, ids[i]!);
  }
}

/** An axis-aligned box (all six faces), uv in metres per face. */
export function box(g: Geo, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, part: number) {
  const faces: [number[], number[], number[], number[], number[]][] = [
    [[1, 0, 0], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
    [[-1, 0, 0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    [[0, 0, 1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    [[0, 0, -1], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
    [[0, 1, 0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
    [[0, -1, 0], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
  ];
  for (const [n, a, b, c, d] of faces) {
    const w = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) || Math.abs(b[0]! - a[0]!);
    const h = Math.hypot(d[0]! - a[0]!, d[1]! - a[1]!, d[2]! - a[2]!);
    const ids = [
      g.v(a[0]!, a[1]!, a[2]!, n[0]!, n[1]!, n[2]!, -w / 2, 0, part),
      g.v(b[0]!, b[1]!, b[2]!, n[0]!, n[1]!, n[2]!, w / 2, 0, part),
      g.v(c[0]!, c[1]!, c[2]!, n[0]!, n[1]!, n[2]!, w / 2, h, part),
      g.v(d[0]!, d[1]!, d[2]!, n[0]!, n[1]!, n[2]!, -w / 2, h, part),
    ];
    g.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
  }
}

/**
 * Walls along a ring ordered by outward(): faces point out (or in, for a
 * courtyard seen from inside: inward = true). uv = (metres from the edge's
 * middle, metres above y0); aEdge = (half the edge length, gate flag).
 */
export function walls(g: Geo, ring: XZ[], y0: number, y1: number, inward = false, gateEdges: Set<number> = new Set()) {
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    let nx = dz / len;
    let nz = -dx / len;
    // Seen from outside (looking along −normal) b is on the left of a.
    let p = b;
    let q = a;
    if (inward) {
      nx = -nx;
      nz = -nz;
      p = a;
      q = b;
    }
    const gate = gateEdges.has(i) ? 1 : 0;
    const h = y1 - y0;
    // Seen from the front, p is on the left: u runs from −len/2 to +len/2.
    const v0 = g.v(p[0], y0, p[1], nx, 0, nz, -len / 2, 0, len / 2, gate);
    const v1 = g.v(q[0], y0, q[1], nx, 0, nz, len / 2, 0, len / 2, gate);
    const v2 = g.v(q[0], y1, q[1], nx, 0, nz, len / 2, h, len / 2, gate);
    const v3 = g.v(p[0], y1, p[1], nx, 0, nz, -len / 2, h, len / 2, gate);
    // Counter-clockwise from the outside: left-bottom, left-top, right-top, right-bottom
    // seen with the normal towards the viewer.
    g.quad(v0, v1, v2, v3);
  }
}

/** A flat polygon (with holes) at height y, facing up. */
export function slab(g: Geo, outer: XZ[], holes: XZ[][], y: number, part = 0) {
  const contour = outer.map(([x, z]) => new THREE.Vector2(x, z));
  const hv = holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, hv);
  const flat = [...outer, ...holes.flat()];
  const k0 = g.count;
  for (const [x, z] of flat) g.v(x, y, z, 0, 1, 0, x, z, part);
  for (const [i0, i1, i2] of faces) {
    const p0 = flat[i0!]!;
    const p1 = flat[i1!]!;
    const p2 = flat[i2!]!;
    const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
    if (up >= 0) g.tri(k0 + i0!, k0 + i1!, k0 + i2!);
    else g.tri(k0 + i0!, k0 + i2!, k0 + i1!);
  }
}

/** The stepped merlon (shurfa) of the parapet, 0.9 m wide, 1.05 m tall. */
export function merlonGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const pts: [number, number][] = [
    [-0.45, 0], [0.45, 0], [0.45, 0.42], [0.3, 0.42], [0.3, 0.74], [0.13, 0.74], [0.13, 1.05], [-0.13, 1.05], [-0.13, 0.74], [-0.3, 0.74], [-0.3, 0.42], [-0.45, 0.42],
  ];
  s.moveTo(pts[0]![0], pts[0]![1]);
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false });
  g.translate(0, 0, -0.17);
  return g;
}

/** A crescent opening upwards, radius 1, in the x/y plane, 0.16 thick. */
export function crescentGeometry(): THREE.BufferGeometry {
  // Outer circle r = 1 at the origin; inner circle r = 0.85 at (0.35, 0):
  // they meet at x = 0.5714, y = ±0.8207.
  const s = new THREE.Shape();
  const a0 = Math.atan2(0.8207, 0.5714);
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (i / n) * (Math.PI * 2 - 2 * a0);
    const x = Math.cos(a);
    const y = Math.sin(a);
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  const b0 = Math.atan2(-0.8207, 0.5714 - 0.35);
  for (let i = 1; i < n; i++) {
    const b = b0 - (i / n) * (Math.PI * 2 + 2 * b0);
    s.lineTo(0.35 + Math.cos(b) * 0.85, Math.sin(b) * 0.85);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  g.translate(0, 0, -0.08);
  g.rotateZ(Math.PI / 2); // horns up
  return g;
}

/** Copies a geometry into a Geo, tagging it as `part` and placing it. */
export function addGeometry(g: Geo, src: THREE.BufferGeometry, part: number, m: THREE.Matrix4) {
  const s = src.index ? src.toNonIndexed() : src;
  const p = s.attributes.position as THREE.BufferAttribute;
  const n = s.attributes.normal as THREE.BufferAttribute;
  const uvA = s.attributes.uv as THREE.BufferAttribute | undefined;
  const nm = new THREE.Matrix3().getNormalMatrix(m);
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const k0 = g.count;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m);
    w.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
    g.v(v.x, v.y, v.z, w.x, w.y, w.z, uvA ? uvA.getX(i) : 0, uvA ? uvA.getY(i) : 0, part);
  }
  for (let i = 0; i < p.count; i += 3) g.tri(k0 + i, k0 + i + 1, k0 + i + 2);
}
