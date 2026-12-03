// Node materials (TSL) for the WebGPU renderer; the same graphs compile to
// GLSL on the WebGL2 fallback. Shared uniforms drive the time of day and the
// radius the companion rings, drawn as a decal on terrain and buildings.
import * as THREE from "three/webgpu";
import {
  abs, atan, cameraPosition, distance, float, floor, fract, hash, int, max, mix, mx_noise_float, normalize, normalView, normalWorld, positionLocal,
  positionWorld, pow, sin, smoothstep, step, uniform, uniformArray, uv, vec2, vec3, vertexColor, attribute, dot, clamp, varying,
} from "three/tsl";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type U<T> = any & { value: T };

export type Shared = {
  time: U<number>;
  night: U<number>;
  center: U<THREE.Vector2>;
  radius: U<number>;
  radiusOn: U<number>;
  ringW: U<number>;
  ringColor: U<THREE.Color>;
  /** Lite drawing: the time of day as one colour over the baked shading. */
  tint: U<THREE.Color>;
};

export function sharedUniforms(): Shared {
  return {
    time: uniform(0),
    night: uniform(0),
    center: uniform(new THREE.Vector2()),
    radius: uniform(0),
    radiusOn: uniform(0),
    ringW: uniform(12),
    ringColor: uniform(new THREE.Color("#e9a72c")),
    tint: uniform(new THREE.Color("#ffffff")),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

/** The companion's radius, projected onto the ground from above: a crisp
 * ring, a tinted disc with faint quarter rings and a slow sweep, and the
 * land just outside dimmed so the area reads at a glance. Streets, roofs and
 * open ground take it fully; walls only a little (it lies on the ground,
 * it does not climb the buildings). */
export function decal(u: Shared, col: Node): Node {
  const rel = positionWorld.xz.sub(u.center);
  const d = rel.length();
  const r = u.radius;
  const w = u.ringW;
  const ring = float(1).sub(smoothstep(w.mul(0.35), w, abs(d.sub(r))));
  const inside = float(1).sub(smoothstep(r.sub(w.mul(0.5)), r, d));
  const q = max(r.mul(0.25), 1);
  const tick = float(1)
    .sub(smoothstep(w.mul(0.12), w.mul(0.4), abs(fract(d.div(q).add(0.5)).sub(0.5)).mul(q)))
    .mul(inside)
    .mul(step(q.mul(0.5), d));
  const ang = atan(rel.y, rel.x).div(Math.PI * 2).add(0.5);
  const sweep = pow(fract(ang.sub(u.time.mul(0.08))), 8.0);
  const flat = smoothstep(0.3, 0.8, normalWorld.y);
  const onSurface = mix(float(0.15), float(1), flat);
  const amount = clamp(ring.add(inside.mul(sweep.mul(0.22).add(0.24))).add(tick.mul(0.4)), 0, 1);
  const lit = mix(col, u.ringColor, u.radiusOn.mul(onSurface).mul(amount));
  const outside = float(1).sub(inside).mul(float(1).sub(smoothstep(r.mul(1.05), r.mul(2.2), d))).mul(flat);
  return lit.mul(float(1).sub(u.radiusOn.mul(outside).mul(0.3)));
}

/** Moves a vertex toward the camera along its own view ray: it stays where
 * it is on screen but wins the depth test against the ground it lies on
 * (no flicker, even far away). For meshes at the world origin. `k` is
 * metres per metre of distance. */
export function towardCamera(k: Node | number, base: Node | number, extra: Node = vec3(0, 0, 0)): Node {
  const p = positionLocal.add(extra);
  const toCam = cameraPosition.sub(p);
  const dist = toCam.length();
  return p.add(toCam.div(dist).mul(dist.mul(k).add(base)));
}

export function terrainMaterial(u: Shared) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  const detail = mx_noise_float(positionWorld.mul(0.06)).mul(0.07).add(mx_noise_float(positionWorld.mul(0.7)).mul(0.035));
  m.colorNode = decal(u, vertexColor().mul(float(1).add(detail)));
  return m;
}

// ---------------------------------------------------------------- buildings

export const KINDS = [
  "house_villa", "house_traditional", "house_apartment", "block", "tower", "hotel_low", "hotel_mid", "hotel_tower",
  "rest_cafe", "rest_fast", "rest_family", "mosque_s", "mosque_m", "mosque_l", "mosque_main", "kaaba", "minaret", "clocktower",
] as const;
export type Kind = (typeof KINDS)[number];

/** Per kind: [cell width, cell height, glass share, storefront band m] and [crown, night glow, style, -]. */
const KIND_A: Record<Kind, [number, number, number, number]> = {
  house_villa: [5.5, 3.4, 0.32, 0], house_traditional: [3.6, 3.4, 0.3, 0], house_apartment: [3.8, 3.3, 0.55, 0], block: [4.2, 3.8, 0.6, 0],
  tower: [2.6, 3.7, 0.86, 0], hotel_low: [3.6, 3.4, 0.5, 0], hotel_mid: [3.4, 3.3, 0.56, 0], hotel_tower: [3.0, 3.4, 0.7, 0],
  rest_cafe: [4.0, 3.6, 0.6, 3.4], rest_fast: [4.0, 3.6, 0.62, 3.6], rest_family: [4.0, 3.6, 0.5, 3.2],
  mosque_s: [3.5, 5, 0.38, 0], mosque_m: [4, 6, 0.38, 0], mosque_l: [4.5, 7, 0.4, 0], mosque_main: [5, 7.5, 0.42, 0],
  kaaba: [1, 1, 0, 0], minaret: [1, 1, 0, 0], clocktower: [3, 4, 0.6, 0],
};
const KIND_B: Record<Kind, [number, number]> = {
  house_villa: [0, 0], house_traditional: [0, 0], house_apartment: [0, 0], block: [0, 0], tower: [0, 0.05],
  hotel_low: [1, 0], hotel_mid: [1, 0], hotel_tower: [1, 0.05], rest_cafe: [0, 0], rest_fast: [0, 0], rest_family: [0, 0],
  mosque_s: [0, 0.6], mosque_m: [0, 0.7], mosque_l: [0, 0.8], mosque_main: [0, 1], kaaba: [0, 0], minaret: [0, 1], clocktower: [0, 0.8],
};
const ACCENT: Record<Kind, string> = {
  house_villa: "#c9b79a", house_traditional: "#8b6a46", house_apartment: "#b8ab95", block: "#9d978c", tower: "#7f9aa8",
  hotel_low: "#1d6f8a", hotel_mid: "#d4a648", hotel_tower: "#d4a648", rest_cafe: "#7a4a2a", rest_fast: "#c8382b", rest_family: "#2f7d4f",
  mosque_s: "#2f8f5b", mosque_m: "#2f8f5b", mosque_l: "#2f8f5b", mosque_main: "#d4a648", kaaba: "#d4a648", minaret: "#d4a648", clocktower: "#d4a648",
};
const GLASS: Record<Kind, string> = {
  house_villa: "#2b3337", house_traditional: "#5a3d28", house_apartment: "#2a3439", block: "#27323a", tower: "#5f7f92",
  hotel_low: "#26333b", hotel_mid: "#2a3a44", hotel_tower: "#39546a", rest_cafe: "#2e2a26", rest_fast: "#2a2a2a", rest_family: "#2c2a26",
  mosque_s: "#2c4a40", mosque_m: "#2c4a40", mosque_l: "#2c4a40", mosque_main: "#3a3328", kaaba: "#000000", minaret: "#000000", clocktower: "#38505e",
};
export const PALETTE: Record<Kind, string[]> = {
  house_villa: ["#f1e4cf", "#e9d8c2", "#f5eee3", "#e6d2bb"], house_traditional: ["#d8c19c", "#cbae86", "#e2cfb1", "#c9b08f"],
  house_apartment: ["#efe7da", "#e5dac8", "#f2ece2", "#ddd0bb"], block: ["#d9d2c4", "#cfc7b8", "#e3ddd1"], tower: ["#b9c3c6", "#c8c9c2", "#aeb8bd"],
  hotel_low: ["#efe1c6", "#e9d7b9"], hotel_mid: ["#ece0cc", "#e2d3ba"], hotel_tower: ["#e8dcc6", "#ded0b8", "#efe6d6"],
  rest_cafe: ["#f3e3c3"], rest_fast: ["#f7efe2"], rest_family: ["#efe1c9"],
  mosque_s: ["#f4f1e8"], mosque_m: ["#f4f1e8"], mosque_l: ["#f2eee4"], mosque_main: ["#f5f2ea"], kaaba: ["#141414"], minaret: ["#f3efe6"], clocktower: ["#e6d9bf"],
};

export function buildingMaterial(u: Shared) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 });
  const A = uniformArray(KINDS.map((k) => new THREE.Vector4(...KIND_A[k])), "vec4");
  const B = uniformArray(KINDS.map((k) => new THREE.Vector4(KIND_B[k][0], KIND_B[k][1], 0, 0)), "vec4");
  const AC = uniformArray(KINDS.map((k) => new THREE.Color(ACCENT[k])), "color");
  const GL = uniformArray(KINDS.map((k) => new THREE.Color(GLASS[k])), "color");
  const data = attribute("aData", "vec3"); // kind, seed, height of the building's top above its ground
  const k = int(data.x);
  const pa = A.element(k) as Node;
  const pb = B.element(k) as Node;
  const accent = AC.element(k) as Node;
  const glass = GL.element(k) as Node;
  const wall = step(abs(normalWorld.y), float(0.5));
  const t = uv(); // walls: x = metres along, y = metres above the building's ground
  const cell = vec2(t.x.div(pa.x), t.y.div(pa.y));
  const f = fract(cell);
  const half = pa.z.mul(0.5);
  const wx = step(float(0.5).sub(half), f.x).mul(step(f.x, float(0.5).add(half)));
  const wy = step(0.28, f.y).mul(step(f.y, 0.86));
  const aboveShop = step(pa.w.add(0.6), t.y);
  const belowTop = step(t.y, data.z.sub(1.3));
  // Far away the grid would shimmer: fade it into its average shade.
  const near = float(1).sub(smoothstep(500.0, 2200.0, distance(cameraPosition, positionWorld)));
  const facade = wall.mul(aboveShop).mul(belowTop).mul(step(0.01, pa.z));
  const win = wx.mul(wy).mul(facade).mul(near);
  const avgGlass = facade.mul(float(1).sub(near)).mul(pa.z.mul(0.5));
  const band = step(t.y, pa.w).mul(wall).mul(step(0.01, pa.w));
  const crown = step(data.z.sub(3.4), t.y).mul(wall).mul(pb.x);
  const grain = mx_noise_float(positionWorld.mul(0.35)).mul(0.035);
  let col: Node = vertexColor().mul(float(1).add(grain));
  col = mix(col, mix(col, vec3(0.96, 0.94, 0.9), 0.35), float(1).sub(wall)); // light roofs, as most are
  col = mix(col, glass, win);
  col = mix(col, glass, avgGlass.mul(0.6));
  col = mix(col, accent, max(band.mul(0.85), crown));
  m.colorNode = decal(u, col);
  const lit = step(0.42, hash(floor(cell.x).add(floor(cell.y).mul(57.0)).add(data.y.mul(977.0))));
  m.emissiveNode = vec3(1.0, 0.78, 0.45)
    .mul(win.mul(lit).mul(u.night).mul(0.95))
    .add(accent.mul(max(band, crown).mul(u.night).mul(0.75)))
    .add(vec3(1.0, 0.95, 0.85).mul(pb.y.mul(u.night).mul(0.42)));
  m.roughnessNode = mix(float(0.88), float(0.22), win);
  m.metalnessNode = win.mul(0.35);
  return m;
}

// -------------------------------------------------------------------- roads

/** aRoad: x = 0 asphalt road / 1 paved walkway, y = marking (0 none, 1 main
 * road with dashed centre and edge lines). Main roads sit in front of side
 * streets where they overlap (junctions), walkways behind both. */
export function roadMaterial(u: Shared) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  const r = attribute("aRoad", "vec2");
  const layer = float(1).sub(r.x).add(r.y.mul(2)); // walkway 0, street 1, main road 3
  m.positionNode = towardCamera(float(0.0011).mul(layer.mul(0.4).add(1)), layer.mul(0.06).add(0.12));
  const t = uv();
  const asphalt = vec3(0.3, 0.29, 0.28).mul(float(1).add(mx_noise_float(positionWorld.mul(0.8)).mul(0.08)));
  const paving = vec3(0.84, 0.79, 0.7).mul(float(1).add(mx_noise_float(positionWorld.mul(1.5)).mul(0.05)));
  let col: Node = mix(asphalt, paving, r.x);
  // Markings fade out with distance (they would only shimmer).
  const near = float(1).sub(smoothstep(700.0, 1800.0, distance(cameraPosition, positionWorld)));
  const centre = step(abs(t.y.sub(0.5)), 0.035).mul(step(0.5, fract(t.x.div(7.0)))).mul(r.y);
  const edges = max(step(t.y, 0.045), step(0.955, t.y)).mul(r.y);
  // Side streets get a pale kerb, which keeps the network legible from above.
  const kerb = max(step(t.y, 0.07), step(0.93, t.y)).mul(float(1).sub(r.y)).mul(float(1).sub(r.x));
  col = mix(col, vec3(0.94, 0.9, 0.78), max(centre, edges.mul(0.7)).mul(near));
  col = mix(col, vec3(0.7, 0.67, 0.61), kerb.mul(0.8));
  m.colorNode = decal(u, col);
  m.emissiveNode = vec3(1.0, 0.72, 0.42).mul(u.night.mul(0.07)).mul(float(1).sub(r.x.mul(0.5)));
  return m;
}

export function areaMaterial(u: Shared, kind: "park" | "plaza" | "water") {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: kind === "water" ? 0.2 : 0.9, metalness: kind === "water" ? 0.1 : 0 });
  // Above the ground, below the streets.
  m.positionNode = towardCamera(0.0007, 0.08);
  const p = positionWorld;
  let col: Node;
  if (kind === "park") {
    const n = mx_noise_float(p.mul(0.25)).mul(0.5).add(0.5);
    col = mix(vec3(0.33, 0.5, 0.24), vec3(0.46, 0.6, 0.3), n).mul(float(1).add(mx_noise_float(p.mul(2.0)).mul(0.08)));
  } else if (kind === "plaza") {
    const tile = fract(p.xz.div(1.4));
    const grout = max(step(tile.x, 0.04), step(tile.y, 0.04));
    const veins = pow(abs(mx_noise_float(p.mul(0.4))), 3.0).mul(0.25);
    col = mix(vec3(0.95, 0.94, 0.91).sub(veins), vec3(0.82, 0.8, 0.76), grout.mul(0.6));
  } else {
    const ripple = sin(p.x.mul(0.3).add(u.time.mul(1.4))).mul(sin(p.z.mul(0.27).sub(u.time))).mul(0.04);
    col = vec3(0.17, 0.45, 0.53).add(ripple);
  }
  m.colorNode = decal(u, col);
  if (kind === "plaza") m.emissiveNode = vec3(1.0, 0.96, 0.86).mul(u.night.mul(0.28));
  return m;
}

// ------------------------------------------------------------------- routes

export type PathStyle = "dots" | "dashes";

/** A route drawn the way maps draw them, on the streets: round dots for
 * walking, dashes for a car or bus, each with a dark outline so it reads on
 * pale stone. Its width is constant on screen (set per vertex from the
 * camera distance) and it is revealed up to `progress`. `xray` is the faint
 * copy that shows where buildings hide the line. */
export function pathMaterial(u: Shared, color: string, style: PathStyle, len: number, opts: { minW: number; maxW: number; xray?: boolean }) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: !opts.xray, side: THREE.DoubleSide, fog: false });
  const progress = uniform(0);
  const side = attribute("aSide", "vec3");
  const dist = cameraPosition.sub(positionLocal).length();
  const halfW = clamp(dist.mul(0.006), opts.minW, opts.maxW);
  m.positionNode = towardCamera(0.004, 0.6, side.mul(halfW));
  const hw = varying(halfW);
  const t = uv();
  const head = progress.mul(len);
  const period = hw.mul(style === "dots" ? 3.0 : 5.5);
  const flowSpeed = style === "dots" ? 0.35 : 0.6;
  const along = fract(t.x.div(period).sub(u.time.mul(flowSpeed))).sub(0.5).mul(period);
  const across = t.y.sub(0.5).mul(hw.mul(2));
  // Distance to the dot or the dash's capsule, in half-widths.
  const dx = style === "dots" ? abs(along) : max(abs(along).sub(period.mul(0.22)), 0);
  const rr = vec2(dx, across).length().div(hw);
  const shape = float(1).sub(smoothstep(0.86, 0.98, rr));
  const fill = float(1).sub(smoothstep(0.56, 0.66, rr));
  const c = new THREE.Color(color);
  const ink = vec3(0.07, 0.06, 0.05);
  const tip = smoothstep(head.sub(hw.mul(6)), head, t.x);
  m.colorNode = mix(ink, vec3(c.r, c.g, c.b).add(tip.mul(0.25)), fill);
  m.opacityNode = shape.mul(step(t.x, head)).mul(opts.xray ? 0.3 : 1);
  return { material: m, progress };
}

// ---------------------------------------------------------------------- sky

export function skyMaterial() {
  const top = uniform(new THREE.Color("#4b8fd1"));
  const bottom = uniform(new THREE.Color("#ece4d2"));
  const sunColor = uniform(new THREE.Color("#fff4dd"));
  const sunDir = uniform(new THREE.Vector3(0, 1, 0));
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
  const dir = normalize(positionLocal);
  const h = clamp(dir.y.mul(1.4).add(0.15), 0, 1);
  const s = max(dot(dir, normalize(sunDir)), 0);
  m.colorNode = mix(bottom, top, pow(h, 0.7)).add(sunColor.mul(pow(s, 400.0).mul(1.5).add(pow(s, 12.0).mul(0.35))));
  return { material: m, top, bottom, sunColor, sunDir };
}

// ---------------------------------------------------------------------- orb

export function orbMaterial(u: Shared) {
  const think = uniform(0);
  const m = new THREE.MeshBasicNodeMaterial();
  const fres = pow(float(1).sub(abs(normalView.z)), 2.0);
  const sw = sin(positionLocal.y.mul(5.0).add(atan(positionLocal.x, positionLocal.z).mul(3.0)).add(u.time.mul(think.mul(2.5).add(1.2)))).mul(0.5).add(0.5);
  const a = mix(vec3(0.06, 0.42, 0.31), vec3(0.11, 0.44, 0.54), think);
  const b = mix(vec3(0.79, 0.64, 0.29), vec3(0.17, 0.83, 0.64), think);
  const spec = pow(max(normalView.y.mul(0.6).add(normalView.z.mul(0.6)), 0), 6.0).mul(0.6);
  m.colorNode = mix(mix(a, b, sw), vec3(0.91, 0.83, 0.65), fres.mul(0.8)).add(vec3(1.0, 0.95, 0.85).mul(spec));
  return { material: m, think };
}

/** Marble with soft veins, for the procedural domes and minarets. */
export function marbleMaterial(u: Shared, tint = "#f4f1e8") {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.45, metalness: 0 });
  const veins = pow(abs(mx_noise_float(positionWorld.mul(0.18))), 4.0).mul(0.3);
  const tc = new THREE.Color(tint);
  m.colorNode = decal(u, vec3(tc.r, tc.g, tc.b).sub(veins));
  m.emissiveNode = vec3(1.0, 0.95, 0.85).mul(u.night.mul(0.4));
  return m;
}


// ------------------------------------------------------------------- lite
// The lite city is unlit: light is baked into vertex colours (a fixed,
// map-like sun) and the time of day is one tint. No noise, no PBR, no
// per-pixel lighting: a few multiplies per pixel.

/** Unlit buildings: baked colour, cheap window bands on tall buildings
 * (aWin: x = glass share, 0 on roofs and low buildings), lit at night. */
export function buildingLiteMaterial(u: Shared) {
  // Baked colours are final: tone mapping would only wash them out.
  const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  const win = attribute("aWin", "float");
  const t = uv(); // walls: y = metres above the building's ground
  const band = step(0.3, fract(t.y.div(3.4))).mul(step(fract(t.y.div(3.4)), 0.82));
  const near = float(1).sub(smoothstep(600.0, 1800.0, distance(cameraPosition, positionWorld)));
  const w = band.mul(step(0.01, win)).mul(near);
  const base = vertexColor();
  const lit = mix(base, vec3(0.16, 0.2, 0.24), w.mul(win).mul(0.75));
  const glow = vec3(1.0, 0.78, 0.45).mul(w.mul(u.night).mul(0.75));
  m.colorNode = decal(u, lit.mul(u.tint)).add(glow);
  return m;
}

/** Unlit ground, roads or areas: a vertex or flat colour under the tint. */
export function flatLiteMaterial(u: Shared, opts: { color?: string; push?: [number, number] } = {}) {
  const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  const c = opts.color ? new THREE.Color(opts.color) : null;
  const base: Node = c ? vec3(c.r, c.g, c.b) : vertexColor();
  m.colorNode = decal(u, base.mul(u.tint));
  if (opts.push) m.positionNode = towardCamera(opts.push[0], opts.push[1]);
  return m;
}

/** Unlit streets: flat asphalt or paving, dashed centre on main roads. */
export function roadLiteMaterial(u: Shared) {
  const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  const r = attribute("aRoad", "vec2");
  const layer = float(1).sub(r.x).add(r.y.mul(2));
  m.positionNode = towardCamera(float(0.0011).mul(layer.mul(0.4).add(1)), layer.mul(0.06).add(0.12));
  const t = uv();
  let col: Node = mix(vec3(0.36, 0.35, 0.34), vec3(0.8, 0.76, 0.68), r.x);
  const centre = step(abs(t.y.sub(0.5)), 0.04).mul(step(0.5, fract(t.x.div(8.0)))).mul(r.y);
  col = mix(col, vec3(0.92, 0.88, 0.76), centre);
  m.colorNode = decal(u, col.mul(u.tint)).add(vec3(1.0, 0.72, 0.42).mul(u.night.mul(0.06)));
  return m;
}

/** Domes and minarets in lite: Lambert (one light), no veins. */
export function domeLiteMaterial(u: Shared, tint = "#f4f1e8") {
  const m = new THREE.MeshLambertNodeMaterial({ color: tint });
  m.emissiveNode = vec3(1.0, 0.95, 0.85).mul(u.night.mul(0.35));
  return m;
}
