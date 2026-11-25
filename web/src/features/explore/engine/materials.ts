// Node materials (TSL) for the WebGPU renderer; the same graphs compile to
// GLSL on the WebGL2 fallback. Shared uniforms drive the time of day and the
// radius the companion rings, drawn as a decal on terrain and buildings.
import * as THREE from "three/webgpu";
import {
  abs, atan, cameraPosition, distance, float, floor, fract, hash, int, max, mix, mx_noise_float, normalize, normalView, normalWorld, positionLocal,
  positionWorld, pow, sin, smoothstep, step, uniform, uniformArray, uv, vec2, vec3, vertexColor, attribute, dot, clamp,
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
};

export function sharedUniforms(): Shared {
  return {
    time: uniform(0),
    night: uniform(0),
    center: uniform(new THREE.Vector2()),
    radius: uniform(0),
    radiusOn: uniform(0),
    ringW: uniform(12),
    ringColor: uniform(new THREE.Color("#ffd27a")),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

/** The companion's radius: a glowing ring and a tinted disc, on any surface. */
export function decal(u: Shared, col: Node): Node {
  const d = distance(positionWorld.xz, u.center);
  const ring = smoothstep(u.radius.sub(u.ringW), u.radius, d).mul(float(1).sub(smoothstep(u.radius, u.radius.add(u.ringW), d)));
  const inside = float(1).sub(smoothstep(u.radius.sub(u.ringW), u.radius, d));
  const pulse = sin(d.mul(0.03).sub(u.time.mul(3))).mul(0.5).add(0.5);
  return mix(col, u.ringColor, u.radiusOn.mul(ring.mul(0.95).add(inside.mul(pulse.mul(0.06).add(0.1)))));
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

/** aRoad: x = 0 asphalt road / 1 paved walkway, y = marking (0 none, 1 dashed centre). */
export function roadMaterial(u: Shared) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  const r = attribute("aRoad", "vec2");
  const t = uv();
  const asphalt = vec3(0.3, 0.29, 0.28).mul(float(1).add(mx_noise_float(positionWorld.mul(0.8)).mul(0.08)));
  const paving = vec3(0.84, 0.79, 0.7).mul(float(1).add(mx_noise_float(positionWorld.mul(1.5)).mul(0.05)));
  let col: Node = mix(asphalt, paving, r.x);
  const centre = step(abs(t.y.sub(0.5)), 0.035).mul(step(0.5, fract(t.x.div(7.0)))).mul(r.y);
  const edges = max(step(t.y, 0.04), step(0.96, t.y)).mul(r.y);
  col = mix(col, vec3(0.94, 0.9, 0.78), max(centre, edges.mul(0.7)));
  m.colorNode = decal(u, col);
  m.emissiveNode = vec3(1.0, 0.72, 0.42).mul(u.night.mul(0.07)).mul(float(1).sub(r.x.mul(0.5)));
  return m;
}

export function areaMaterial(u: Shared, kind: "park" | "plaza" | "water") {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: kind === "water" ? 0.2 : 0.9, metalness: kind === "water" ? 0.1 : 0 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1;
  m.polygonOffsetUnits = -1;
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

export function routeMaterial(u: Shared, color: string, len: number, dash: number) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const progress = uniform(0);
  const t = uv();
  const head = progress.mul(len);
  const edge = smoothstep(0.0, 0.18, t.y).mul(smoothstep(1.0, 0.82, t.y));
  const flow = step(0.45, fract(t.x.sub(u.time.mul(dash * 0.9)).div(dash)));
  const glow = smoothstep(head.sub(dash * 1.5), head, t.x);
  const c = new THREE.Color(color);
  const base = vec3(c.r, c.g, c.b);
  m.colorNode = mix(base.mul(0.8), vec3(1, 1, 1), flow.mul(0.5)).add(glow.mul(0.4));
  m.opacityNode = edge.mul(0.95).mul(step(t.x, head));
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

