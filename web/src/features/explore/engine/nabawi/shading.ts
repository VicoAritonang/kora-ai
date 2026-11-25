// Shaders (TSL) for the Prophet's Mosque. Everything is procedural and
// resolution-free: arches, ablaq voussoirs, brass grilles, ashlar joints,
// inlaid marble and lead seams are drawn from metric coordinates with
// anti-aliased edges, and their relief lights through a screen-space bump
// (Mikkelsen's surface-gradient method, heights in real metres).
import * as THREE from "three/webgpu";
import {
  abs, atan, attribute, cameraPosition, cos, cross, dFdx, dFdy, distance, dot, exp, faceDirection, float, floor, fract, fwidth,
  hash, length, max, min, mix, mod, mx_noise_float, normalize, normalView, positionGeometry, positionView, positionWorld, pow, select, sign,
  smoothstep, step, uniform, uv, vec2, vec3,
} from "three/tsl";
import { decal, type Shared } from "../materials";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any;

const PI = Math.PI;
export const col3 = (hex: string): N => {
  const c = new THREE.Color(hex);
  return vec3(c.r, c.g, c.b);
};
const num = (x: number | N): N => (typeof x === "number" ? float(x) : x);

/** 0 → 1 as x crosses edge, over at least `soft` metres or one pixel. */
export function aa(edge: number | N, x: N, soft = 0.0): N {
  const w = max(fwidth(x).mul(0.75), float(Math.max(soft, 1e-4)));
  return smoothstep(num(edge).sub(w), num(edge).add(w), x);
}
/** 1 between a and b. */
export const band = (x: N, a: number | N, b: number | N, soft = 0): N => aa(a, x, soft).mul(float(1).sub(aa(b, x, soft)));

/** Signed distance to an arched opening (negative inside): jambs of half
 * width hw from the sill up to the spring, then a round arch, or a pointed
 * one when pt > 0 (two centres pt·hw off the axis). */
export function archD(x: N, v: N, hw: number, sill: number, spring: number, pt = 0): N {
  const o = hw * pt;
  const d = length(vec2(abs(x).add(o), max(v.sub(spring), 0))).sub(hw + o);
  return max(d, float(sill).sub(v));
}

/** Perturbed view-space normal from a height field sampled at the pixel and
 * one pixel right and up (heights in metres along the surface normal). */
export function bumpNormal(h0: N, hx: N, hy: N): N {
  const sx = dFdx(positionView);
  const sy = dFdy(positionView);
  const n = normalView;
  const r1 = cross(sy, n);
  const r2 = cross(n, sx);
  const det = dot(sx, r1).mul(faceDirection);
  const grad = sign(det).mul(hx.sub(h0).mul(r1).add(hy.sub(h0).mul(r2)));
  return normalize(abs(det).mul(n).sub(grad));
}

/** Relief fades out with distance, before it could shimmer. */
export const nearFade = (a: number, b: number): N => float(1).sub(smoothstep(a, b, distance(cameraPosition, positionWorld)));

// ------------------------------------------------------------- facades ----

export type FacadeStyle = {
  top: number; // wall top above ground (parapet included)
  roof: number; // roof level (cornice under it)
  bay: number;
  ground: { hw: number; sill: number; spring: number; pt: number; ring: number; vous: number; open: boolean };
  upper?: { hw: number; off: number; sill: number; spring: number; ring: number };
  course?: [number, number];
  frieze?: [number, number];
  plinth: number;
  gates: boolean;
  stone: string;
};

/** Outer walls of the King Fahd expansion: two storeys of arched windows in
 * ablaq (black and white) voussoirs behind brass grilles, pilasters, a string
 * course, a carved frieze, the cornice and the parapet; gates get a tall
 * pointed portal with gilded doors and an inscription band. */
export const FACADE: FacadeStyle = {
  top: 13.7, roof: 13, bay: 6, plinth: 0.9, gates: true, stone: "#ebe2d2",
  ground: { hw: 1.7, sill: 1.05, spring: 5.2, pt: 0.12, ring: 0.5, vous: 15, open: false },
  upper: { hw: 0.55, off: 1.25, sill: 8.85, spring: 10.6, ring: 0.22 },
  course: [7.65, 8.25], frieze: [11.75, 12.35],
};
/** Courtyard and inner-court walls: an open arcade on slender columns with
 * the striped arches the old mosque is known for. */
export const ARCADE: FacadeStyle = {
  top: 13.7, roof: 13, bay: 4.6, plinth: 0.45, gates: false, stone: "#efe8dc",
  ground: { hw: 1.75, sill: 0.45, spring: 5.6, pt: 0.18, ring: 0.42, vous: 13, open: true },
  upper: { hw: 0.42, off: 0, sill: 9.0, spring: 10.4, ring: 0.16 },
  course: [8.0, 8.5], frieze: [11.8, 12.3],
};
/** The piazza's service pavilions (escalators down to the car parks). */
export const KIOSK: FacadeStyle = {
  top: 7.6, roof: 7.0, bay: 4.4, plinth: 0.5, gates: false, stone: "#ece4d6",
  ground: { hw: 1.35, sill: 0.5, spring: 3.4, pt: 0.15, ring: 0.36, vous: 11, open: true },
  frieze: [5.55, 6.0],
};

const GATE_HALF = 6.2;

type Facade = { h: N; open: N; grille: N; dark: N; pil: N; course: N; frieze: N; plinth: N; joint: N; door: N; doorLine: N; doorBoss: N; script: N; scriptBg: N; frame: N };

function facadeAt(s: FacadeStyle, u: N, v: N, ed: N): Facade {
  const W = s.bay;
  const g = s.ground;
  const bi = floor(u.div(W).add(0.5));
  const x = u.sub(bi.mul(W));
  const fits = step(abs(bi.mul(W)).add(W / 2), ed.x.sub(0.35));
  const gate = s.gates ? ed.y.mul(step(abs(u), float(GATE_HALF))) : float(0);
  const bay = fits.mul(float(1).sub(gate)).mul(step(v, float(s.roof)));
  // Ground storey.
  const d1 = archD(x, v, g.hw, g.sill, g.spring, g.pt);
  const in1 = float(1).sub(aa(0, d1, 0.015)).mul(bay);
  const ring1 = aa(0, d1, 0.015).mul(float(1).sub(aa(g.ring, d1, 0.015))).mul(bay).mul(step(g.sill, v));
  const ang = atan(v.sub(g.spring), x);
  const vous = mod(floor(ang.div(PI).mul(g.vous)), 2);
  const jamb = mod(floor(v.sub(g.sill).div(0.5)), 2);
  let dark: N = select(v.greaterThan(g.spring), vous, jamb).mul(ring1);
  let open: N = in1;
  let ringAll: N = ring1;
  // Upper storey: a pair (or one) of small arched windows per bay.
  if (s.upper) {
    const w = s.upper;
    const x2 = w.off > 0 ? abs(x).sub(w.off) : x;
    const d2 = archD(x2, v, w.hw, w.sill, w.spring, 0.1);
    const in2 = float(1).sub(aa(0, d2, 0.01)).mul(bay);
    const ring2 = aa(0, d2, 0.01).mul(float(1).sub(aa(w.ring, d2, 0.01))).mul(bay).mul(step(w.sill, v));
    const ang2 = atan(v.sub(w.spring), x2);
    dark = max(dark, select(v.greaterThan(w.spring), mod(floor(ang2.div(PI).mul(9)), 2), mod(floor(v.sub(w.sill).div(0.36)), 2)).mul(ring2));
    open = max(open, in2);
    ringAll = max(ringAll, ring2);
  }
  // Brass lattice of eight-pointed stars inside the windows (not arcades).
  const q = fract(vec2(x, v).div(0.62)).sub(0.5);
  const lat = min(min(abs(q.x), abs(q.y)), abs(abs(q.x).add(abs(q.y)).sub(0.36)).mul(0.7071));
  const grille = g.open ? float(0) : float(1).sub(aa(0.03, lat, 0.004)).mul(open);
  // Wall articulation.
  const pil = aa(W / 2 - 0.42, abs(x), 0.02).mul(fits).mul(step(s.plinth, v)).mul(step(v, float(s.course ? s.course[0] : s.roof - 0.6)));
  const course = s.course ? band(v, s.course[0], s.course[1], 0.02) : float(0);
  const frieze = s.frieze ? band(v, s.frieze[0], s.frieze[1], 0.02) : float(0);
  const plinth = float(1).sub(aa(s.plinth, v, 0.01));
  const cornice = band(v, s.roof - 0.5, s.roof + 0.05, 0.02);
  // Ashlar courses, 0.75 m high, joints staggered by half a block.
  const row = floor(v.div(0.75));
  const fv = fract(v.div(0.75));
  const fu = fract(u.div(1.5).add(mod(row, 2).mul(0.5)));
  const joint = float(1)
    .sub(aa(0.012, min(min(fv, float(1).sub(fv)).mul(0.75), min(fu, float(1).sub(fu)).mul(1.5)), 0.004))
    .mul(float(1).sub(open))
    .mul(nearFade(90, 260));
  // Carved frieze: interlaced zigzag.
  const zz = abs(fract(u.div(0.9)).sub(0.5)).mul(2);
  const fr = frieze.mul(float(1).sub(aa(0.1, abs(zz.sub(fract(v.div(0.6)))), 0.01)));

  // Gate portal (only on the gate edges).
  let door: N = float(0);
  let script: N = float(0);
  let scriptBg: N = float(0);
  let frame: N = float(0);
  let hGate: N = float(0);
  let doorLine: N = float(0);
  let doorBoss: N = float(0);
  if (s.gates) {
    frame = gate.mul(step(v, float(12.1)));
    const dg = archD(u, v, 2.5, 0.05, 7.1, 0.4);
    const inG = float(1).sub(aa(0, dg, 0.015)).mul(gate);
    const ringG = aa(0, dg, 0.015).mul(float(1).sub(aa(0.75, dg, 0.015))).mul(gate);
    const angG = atan(v.sub(7.1), u);
    dark = max(dark, select(v.greaterThan(7.1), mod(floor(angG.div(PI).mul(21)), 2), mod(floor(v.div(0.55)), 2)).mul(ringG));
    ringAll = max(ringAll, ringG);
    door = inG.mul(step(v, float(7.1)));
    open = max(open, inG.mul(step(float(7.1), v)));
    // Two gilded leaves: framed panels, a star boss in each, studs.
    const au = abs(u);
    const px = fract(au.div(1.15)).sub(0.5).mul(1.15);
    const py = fract(v.div(1.2)).sub(0.5).mul(1.2);
    const rails = max(aa(0.5, abs(px), 0.006), aa(0.52, abs(py), 0.006));
    const seam = float(1).sub(aa(0.03, au, 0.004));
    const boss = float(1).sub(aa(0.16, max(abs(px), abs(py)).add(min(abs(px), abs(py)).mul(0.6)), 0.006));
    const sq = fract(vec2(au, v).div(0.29)).sub(0.5);
    const stud = float(1).sub(aa(0.13, length(sq), 0.01)).mul(float(1).sub(boss)).mul(float(1).sub(rails));
    doorLine = door.mul(max(rails, seam));
    doorBoss = door.mul(max(boss, stud.mul(0.6)));
    // Inscription in gold on green: thuluth-like strokes on a baseline,
    // tall alifs and lams, bowls below the line, dots and diagonals.
    scriptBg = gate.mul(band(v, 10.0, 11.5, 0.02)).mul(step(abs(u), float(5.4)));
    const cw = 0.34;
    const k = floor(u.div(cw));
    const lx = fract(u.div(cw)).sub(0.5).mul(cw);
    const ly = v.sub(10.0);
    const h1 = hash(k);
    const h2 = hash(k.add(31.7));
    const h3 = hash(k.add(7.3));
    const baseL = band(ly, 0.44, 0.54, 0.004).mul(step(0.12, h1));
    const asc = step(0.55, h2).mul(float(1).sub(aa(0.034, abs(lx), 0.004))).mul(band(ly, 0.46, float(0.95).add(h1.mul(0.42)), 0.004));
    const bowlD = abs(length(vec2(lx.div(0.13), ly.sub(0.5).div(0.22))).sub(1)).mul(0.13);
    const bowl = step(0.25, h2).mul(step(h2, 0.55)).mul(float(1).sub(aa(0.028, bowlD, 0.004))).mul(step(ly, 0.5));
    const dot = step(0.62, h3).mul(float(1).sub(aa(0.034, length(vec2(lx.sub(0.05), ly.sub(1.2))), 0.004)));
    const diag = step(0.82, h1).mul(float(1).sub(aa(0.028, abs(lx.mul(0.8).sub(ly.sub(0.8).mul(0.45))), 0.004))).mul(band(ly, 0.5, 1.1));
    const border = band(ly, 0.03, 0.07, 0.004).add(band(ly, 1.43, 1.47, 0.004)).min(1);
    script = scriptBg.mul(max(max(max(baseL, asc), max(bowl, dot)), max(diag, border)));
    hGate = frame.mul(0.22).sub(inG.mul(0.45)).add(ringG.mul(0.05)).add(scriptBg.mul(0.03)).add(doorLine.mul(0.03)).add(doorBoss.mul(0.05)).add(script.mul(0.012));
  }

  const h = plinth.mul(0.06)
    .add(pil.mul(0.14))
    .add(course.mul(float(0.12).add(band(v, (s.course?.[0] ?? 0) + 0.12, (s.course?.[1] ?? 0) - 0.12).mul(0.08))))
    .add(cornice.mul(float(0.28).add(smoothstep(s.roof - 0.5, s.roof, v).mul(0.12))))
    .add(fr.mul(0.04))
    .add(ringAll.mul(0.05))
    .sub(open.mul(g.open ? 0.9 : 0.32))
    .add(grille.mul(0.22))
    .sub(joint.mul(0.012))
    .add(hGate);
  return { h, open, grille, dark, pil, course, frieze: fr, plinth, joint, door, doorLine, doorBoss, script, scriptBg, frame };
}

/** uv = (metres along the wall from the edge's middle, metres above the ground);
 * aEdge = (half the edge length, 1 on a gate edge). */
export function facadeMaterial(u: Shared, s: FacadeStyle) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 });
  const p = uv();
  const ed = attribute("aEdge", "vec2");
  const f = facadeAt(s, p.x, p.y, ed);
  const fx = facadeAt(s, p.x.add(dFdx(p.x)), p.y.add(dFdx(p.y)), ed);
  const fy = facadeAt(s, p.x.add(dFdy(p.x)), p.y.add(dFdy(p.y)), ed);
  const relief = nearFade(400, 1400);
  m.normalNode = bumpNormal(f.h.mul(relief), fx.h.mul(relief), fy.h.mul(relief));

  const grain = mx_noise_float(positionWorld.mul(0.9)).mul(0.03).add(mx_noise_float(positionWorld.mul(0.08)).mul(0.04));
  let c: N = col3(s.stone).mul(float(1).add(grain));
  c = mix(c, col3("#8c8079").mul(float(1).add(grain)), f.plinth); // granite plinth
  c = mix(c, c.mul(1.04), f.pil.add(f.course).min(1));
  c = mix(c, c.mul(0.82), f.joint);
  c = mix(c, col3("#d9cdb8"), f.frieze);
  c = mix(c, col3("#33302d"), f.dark); // basalt voussoirs
  const interior = s.ground.open ? col3("#2a2118") : col3("#15110e");
  c = mix(c, interior, f.open);
  c = mix(c, col3("#b08443"), f.grille); // brass
  c = mix(c, col3("#b8903e"), f.door);
  c = mix(c, col3("#7e6128"), f.doorLine);
  c = mix(c, col3("#ecc96e"), f.doorBoss);
  c = mix(c, col3("#e4dccd"), f.frame.mul(float(1).sub(f.door)).mul(float(1).sub(f.open)).mul(0.5));
  c = mix(c, col3("#0f3a2c"), f.scriptBg);
  c = mix(c, col3("#d8b25a"), f.script);
  m.colorNode = decal(u, c);
  const metal = max(max(f.grille, f.door), f.script);
  m.metalnessNode = metal;
  m.roughnessNode = mix(mix(mix(float(0.62), float(0.3), f.plinth), float(0.18), f.open.mul(float(1).sub(f.grille))), float(0.3), metal);
  // Night: interior light through the openings, floodlit stone, lit gates.
  const v = p.y;
  const wash = float(0.18).add(float(0.22).mul(float(1).sub(smoothstep(0, s.roof, v)))).add(f.course.add(f.frieze).mul(0.15));
  const glow = f.open.mul(float(1).sub(f.grille.mul(0.85)));
  const inner = s.ground.open ? vec3(1.0, 0.82, 0.55).mul(0.9) : vec3(1.0, 0.8, 0.5).mul(1.4);
  m.emissiveNode = inner
    .mul(glow)
    .add(col3(s.stone).mul(wash).mul(float(1).sub(f.open)))
    .add(vec3(1.0, 0.85, 0.5).mul(max(f.door, f.script).mul(0.8)))
    .mul(u.night);
  return m;
}

// ----------------------------------------------------- roof and piazza ----

/** The marble roof: 1.2 m tiles on the expansion's 6 m grid. */
export function roofMaterial(u: Shared) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0 });
  const p = positionWorld.xz;
  const t = fract(p.div(1.2));
  const tj = min(min(t.x, float(1).sub(t.x)), min(t.y, float(1).sub(t.y))).mul(1.2);
  const tile = float(1).sub(aa(0.01, tj, 0.003)).mul(nearFade(60, 220));
  const g = fract(p.div(6.0));
  const gj = min(min(g.x, float(1).sub(g.x)), min(g.y, float(1).sub(g.y))).mul(6.0);
  const grid = float(1).sub(aa(0.16, gj, 0.01));
  const dirt = mx_noise_float(vec3(p.mul(0.05), 1.7)).mul(0.05);
  let c: N = col3("#ece8df").mul(float(1).sub(dirt));
  c = mix(c, col3("#c9c3b8"), grid.mul(0.8));
  c = mix(c, c.mul(0.86), tile);
  m.colorNode = decal(u, c);
  m.roughnessNode = mix(float(0.42), float(0.7), grid);
  m.emissiveNode = col3("#fff1d6").mul(c).mul(u.night.mul(0.2));
  return m;
}

/** Piazza paving: white heat-reflecting marble in 1.2 m slabs, grey granite
 * bands on the 25.5 m umbrella grid with black inlay, an eight-pointed star
 * in each bay and a granite ring around each umbrella column. At night the
 * umbrellas' lights pool on it. */
export function plazaMaterial(u: Shared, origin: THREE.Vector2, P: number, lit: { center: THREE.Vector2; half: THREE.Vector2; reach: number }) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.22, metalness: 0 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  const o = uniform(origin);
  const p = positionWorld.xz.sub(o);
  // Position inside the grid cell, centred on the umbrella column.
  const cellC = p.div(P).sub(floor(p.div(P))).sub(0.5).mul(P);
  const ax = abs(cellC.x);
  const az = abs(cellC.y);
  const edge = float(P / 2).sub(max(ax, az));
  const bandG = float(1).sub(aa(0.55, edge, 0.01));
  const inlay = band(edge, 0.62, 0.72, 0.004).add(band(edge, -0.05, 0.05, 0.004)).min(1);
  // Eight-pointed star (two squares) around the column.
  const sq1 = max(ax, az);
  const sq2 = abs(cellC.x).add(abs(cellC.y)).mul(0.7071);
  const star = max(sq1, sq2);
  const starLine = band(star, 7.6, 7.85, 0.004).add(band(star, 8.25, 8.4, 0.004)).min(1);
  const r = length(cellC);
  const ringC = band(r, 1.9, 2.8, 0.004);
  const ringLine = band(r, 3.05, 3.15, 0.004);
  // Slabs.
  const t = fract(positionWorld.xz.div(1.2));
  const tj = min(min(t.x, float(1).sub(t.x)), min(t.y, float(1).sub(t.y))).mul(1.2);
  const slab = float(1).sub(aa(0.008, tj, 0.002)).mul(nearFade(50, 180));
  const veins = pow(abs(mx_noise_float(vec3(positionWorld.xz.mul(0.35), 4.2))), 3.0).mul(0.18);
  const tint = mx_noise_float(vec3(floor(positionWorld.xz.div(1.2)).mul(0.37), 9.0)).mul(0.025);
  let c: N = col3("#f3f1ec").sub(veins).add(tint);
  c = mix(c, col3("#bdb7ae"), bandG.add(ringC).min(1));
  c = mix(c, col3("#d8c7b0"), starLine);
  c = mix(c, col3("#2b2a2a"), max(inlay, ringLine));
  c = mix(c, c.mul(0.9), slab);
  m.colorNode = decal(u, c);
  m.roughnessNode = mix(float(0.2), float(0.38), bandG.add(ringC).min(1));
  // Night pools of light under the umbrellas near the mosque.
  const lc = uniform(lit.center);
  const lh = uniform(lit.half);
  const dq = max(abs(positionWorld.xz.sub(lc)).sub(lh), vec2(0, 0));
  const near = float(1).sub(smoothstep(lit.reach * 0.75, lit.reach, length(dq)));
  const pool = exp(r.mul(r).mul(-1 / 70)).mul(0.9).add(0.18);
  m.emissiveNode = vec3(1.0, 0.9, 0.72).mul(c).mul(pool.mul(near).mul(0.55).add(0.06)).mul(u.night);
  return m;
}

// --------------------------------------------------------------- parts ----

/** A part of a composite model (minaret, domes): flat colour plus an
 * optional pattern on its metric uv, relief and night light. */
export type Pattern = (p: N) => { h?: N; mix?: N; mixColor?: string; glow?: N };
export type PartSpec = {
  color: string;
  rough: number;
  metal: number;
  pattern?: Pattern;
  /** Night: floodlit share of the base colour. */
  flood?: number;
  /** Night: colour of what the pattern's glow mask emits. */
  glow?: string;
  glowDay?: number;
};

/** One material for a composite mesh; aPart picks the part per vertex. */
export function partsMaterial(u: Shared, parts: Record<number, PartSpec>, opts: { side?: THREE.Side; local?: boolean } = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0, side: opts.side ?? THREE.FrontSide });
  const part = attribute("aPart", "float");
  const p = uv();
  const pdx = p.add(dFdx(p));
  const pdy = p.add(dFdy(p));
  let color: N = vec3(0, 0, 0);
  let rough: N = float(0);
  let metal: N = float(0);
  let em: N = vec3(0, 0, 0);
  let h0: N = float(0);
  let hx: N = float(0);
  let hy: N = float(0);
  const grain = mx_noise_float(positionGeometry.mul(0.8)).mul(0.035);
  for (const [k, s] of Object.entries(parts)) {
    const w = float(1).sub(step(0.5, abs(part.sub(Number(k)))));
    let c: N = col3(s.color).mul(float(1).add(s.metal > 0.5 ? 0 : grain));
    let glowMask: N = float(0);
    if (s.pattern) {
      const r = s.pattern(p);
      if (r.mix && r.mixColor) c = mix(c, col3(r.mixColor), r.mix);
      if (r.h) {
        h0 = h0.add(r.h.mul(w));
        hx = hx.add(s.pattern(pdx).h!.mul(w));
        hy = hy.add(s.pattern(pdy).h!.mul(w));
      }
      if (r.glow) glowMask = r.glow;
    }
    color = color.add(c.mul(w));
    rough = rough.add(float(s.rough).mul(w));
    metal = metal.add(float(s.metal).mul(w));
    const flood = c.mul(s.flood ?? 0).mul(u.night);
    const glowC = s.glow ? col3(s.glow).mul(glowMask).mul(u.night.mul(1 - (s.glowDay ?? 0)).add(s.glowDay ?? 0)) : vec3(0, 0, 0);
    em = em.add(flood.add(glowC).mul(w));
  }
  const relief = nearFade(300, 1200);
  m.normalNode = bumpNormal(h0.mul(relief), hx.mul(relief), hy.mul(relief));
  m.colorNode = decal(u, color);
  m.roughnessNode = rough;
  m.metalnessNode = metal;
  m.emissiveNode = em;
  return m;
}

// Patterns. Each takes the part's uv in metres (x around or along, y up).

/** Blind arched niches in panels `w` wide, every `rise` metres, on stone. */
export const niches = (w: number, rise: number, hw: number): Pattern => (p) => {
  const x = p.x.sub(floor(p.x.div(w).add(0.5)).mul(w));
  const v = mod(p.y, rise);
  const d = archD(x, v, hw, rise * 0.12, rise * 0.68, 0.35);
  const inN = float(1).sub(aa(0, d, 0.02));
  const rim = band(d, 0, 0.14, 0.01);
  const ln = band(v, rise - 0.35, rise - 0.05, 0.02);
  return { h: inN.mul(-0.1).add(rim.mul(0.03)).add(ln.mul(0.08)), mix: rim.add(ln).min(1).mul(0.35), mixColor: "#d7c9b1" };
};

/** Vertical flutes every `w` metres with rings every `rise`. */
export const flutes = (w: number, rise: number): Pattern => (p) => {
  const fl = cos(p.x.div(w).mul(PI * 2)).mul(0.5).add(0.5);
  const ring = band(mod(p.y, rise), 0, 0.3, 0.02);
  return { h: fl.mul(0.035).add(ring.mul(0.06)), mix: ring.mul(0.4), mixColor: "#d4c6ae" };
};

/** Muqarnas: rows of small pointed niches, offset row to row. */
export const muqarnas = (): Pattern => (p) => {
  const row = floor(p.y.div(0.42));
  const x = fract(p.x.div(0.55).add(mod(row, 2).mul(0.5))).sub(0.5).mul(0.55);
  const v = fract(p.y.div(0.42)).mul(0.42);
  const d = archD(x, v, 0.2, 0.02, 0.22, 0.4);
  const inN = float(1).sub(aa(0, d, 0.01));
  return { h: inN.mul(-0.07), mix: inN.mul(0.55), mixColor: "#b9a98f" };
};

/** Pierced balustrade: dark gaps with arched heads. */
export const balustrade = (): Pattern => (p) => {
  const x = fract(p.x.div(0.38)).sub(0.5).mul(0.38);
  const d = archD(x, p.y, 0.1, 0.18, 0.72, 0.3);
  const gap = float(1).sub(aa(0, d, 0.008));
  return { h: gap.mul(-0.06), mix: gap, mixColor: "#211c18" };
};

/** An open arcade (a minaret's lantern, a dome's pierced base): dark
 * openings that glow at night. */
export const arcade = (w: number, hw: number, sill: number, spring: number): Pattern => (p) => {
  const x = p.x.sub(floor(p.x.div(w).add(0.5)).mul(w));
  const d = archD(x, p.y, hw, sill, spring, 0.3);
  const o = float(1).sub(aa(0, d, 0.01));
  const rim = band(d, 0, 0.08, 0.006);
  return { h: o.mul(-0.12).add(rim.mul(0.02)), mix: o, mixColor: "#1d1712", glow: o };
};

/** Metal sheets on a dome (uv.x = 0..1 around, uv.y = metres up the profile). */
export const seams = (n: number, rise: number, rib = 0): Pattern => (p) => {
  const a = fract(p.x.mul(n));
  const sm = band(min(a, float(1).sub(a)), -0.1, 0.035, 0.004);
  const rg = band(mod(p.y, rise), 0, 0.05, 0.004);
  const ribs = rib > 0 ? pow(cos(p.x.mul(PI * 2 * n)).mul(0.5).add(0.5), 6.0).mul(rib) : float(0);
  return { h: sm.mul(0.02).add(rg.mul(0.012)).add(ribs), mix: max(sm, rg).mul(0.35), mixColor: "#4d5559" };
};

/** Gilding: a faint hammered texture. */
export const gilded = (): Pattern => (p) => ({ h: mx_noise_float(vec3(p.mul(9.0), 2.0)).mul(0.004) });

/** The Green Dome's drum: arched windows with grilles. */
export const drumWindows = (w: number): Pattern => (p) => {
  const x = p.x.sub(floor(p.x.div(w).add(0.5)).mul(w));
  const d = archD(x, p.y, 0.55, 1.0, 2.45, 0.35);
  const o = float(1).sub(aa(0, d, 0.008));
  const rim = band(d, 0, 0.14, 0.006);
  const q = fract(vec2(x, p.y).div(0.3)).sub(0.5);
  const bars = float(1).sub(aa(0.05, min(abs(q.x), abs(q.y)), 0.003)).mul(o);
  return { h: o.mul(-0.15).add(rim.mul(0.04)).add(bars.mul(0.1)), mix: max(o.mul(float(1).sub(bars)), rim.mul(0.5)), mixColor: "#0d2a1e", glow: o.mul(float(1).sub(bars)) };
};

/** Glass mosaic on the umbrella columns: small square tesserae. */
export const mosaic = (): Pattern => (p) => {
  const t: N = fract(p.div(0.06));
  const j = min(min(t.x, float(1).sub(t.x)), min(t.y, float(1).sub(t.y)));
  const grout = float(1).sub(aa(0.08, j, 0.001));
  const bandM = band(mod(p.y, 1.6), 0.6, 1.0, 0.01);
  const lamp = band(p.y, 4.1, 4.5, 0.01);
  return { h: grout.mul(-0.003).add(lamp.mul(0.04)), mix: max(bandM.mul(0.6), lamp), mixColor: "#c9a35a", glow: lamp };
};

