// The piazza umbrellas (SL Rasch, 2010): a PTFE membrane on eight main arms
// over a 25.5 m square. Open, each is an inverted funnel whose surface rises
// from the column head to the rim in a pointed-arch curve, so a row of them
// reads as an arcade; the membrane sags between the arms. Folded, the arms
// stand up into a prismatic casing above the column (21.7 m). The shape is
// computed on the GPU from (r, θ), so all of them open and close in a wave
// that starts at the mosque, and their shadows follow.
import * as THREE from "three/webgpu";
import {
  abs, attribute, cameraViewMatrix, clamp, cos, cross, float, frontFacing, instancedBufferAttribute, max, mix, mx_noise_float, normalize,
  pow, select, sin, smoothstep, sqrt, uniform, varying, vec3, vec4,
} from "three/tsl";
import { decal, type Shared } from "../materials";
import { aa, band, col3, mosaic, partsMaterial, type N } from "./shading";
import { Geo, lathe, prism } from "./geom";
import type { Umbrella } from "./site";

export const HEAD = 5.8; // column head, where the membrane starts
const RIM = 14.4; // rim when open
const FOLDED = 21.7; // casing top when folded

/** Membrane point for r (0 centre → 1 rim), θ, openness e, at half-size H. */
function membrane(r: N, th: N, e: N, half: N): N {
  const c: N = cos(th);
  const s: N = sin(th);
  const m: N = max(abs(c), abs(s));
  // Open: the square's boundary along θ, a pointed-arch rise, sag between arms.
  const rad: N = half.div(m).mul(r);
  const Rc: N = 1.45;
  const prof: N = sqrt(float(Rc * Rc).sub(pow(float(Rc).sub(r), 2))).div(Math.sqrt(Rc * Rc - (Rc - 1) * (Rc - 1)));
  const sag: N = pow(abs(sin(th.mul(4))), 1.4).mul(pow(r, 1.2)).mul(half.mul(0.11));
  const yo: N = float(HEAD).add(float(RIM - HEAD).mul(prof)).sub(sag);
  const open: N = vec3(c.mul(rad), yo, s.mul(rad));
  // Folded: a slim octagonal casing standing on the column head.
  const pleat: N = float(1).add(cos(th.mul(8)).mul(0.12));
  const rc: N = float(0.95).sub(r.mul(0.3)).mul(pleat);
  const closed: N = vec3(c.mul(rc), float(HEAD + 0.4).add(r.mul(FOLDED - HEAD - 0.4)), s.mul(rc));
  // Arms swing out and down; a little lift mid-way keeps the folds apart.
  const lift: N = sin(e.mul(Math.PI)).mul(r).mul(1.6);
  return mix(closed, open, e).add(vec3(0, lift, 0));
}

export type UmbrellaField = { group: THREE.Group; setTarget: (open: boolean) => void; update: (dt: number) => void; dispose: () => void };

export function buildUmbrellas(list: Umbrella[], y: number, u: Shared): UmbrellaField {
  const group = new THREE.Group();
  // --- membrane: a polar grid in (r, θ)
  const R = 14;
  const T = 96;
  const pos: number[] = [];
  const prm: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= R; i++) {
    const r = 0.035 + (i / R) * 0.965;
    for (let j = 0; j <= T; j++) {
      const th = (j / T) * Math.PI * 2;
      pos.push(Math.cos(th) * r * 12, HEAD + r * 8, Math.sin(th) * r * 12);
      prm.push(r, th);
    }
  }
  for (let i = 0; i < R; i++) {
    for (let j = 0; j < T; j++) {
      const a = i * (T + 1) + j;
      const b = (i + 1) * (T + 1) + j;
      // Front face up: a, c, b with c = next θ.
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aParam", new THREE.Float32BufferAttribute(prm, 2));
  g.setIndex(idx);
  g.instanceCount = list.length;
  const inst = new Float32Array(list.length * 4);
  const del = new Float32Array(list.length);
  list.forEach((p, i) => {
    inst.set([p.x, y, p.z, (p.size - 0.9) / 2], i * 4);
    del[i] = p.delay;
  });
  const instAttr = new THREE.InstancedBufferAttribute(inst, 4);
  const delAttr = new THREE.InstancedBufferAttribute(del, 1);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

  const phase = uniform(1.0);
  const maxDelay = Math.max(0, ...list.map((p) => p.delay));
  const ip: N = instancedBufferAttribute(instAttr);
  const id: N = instancedBufferAttribute(delAttr);
  const prmN: N = attribute("aParam", "vec2");
  const o: N = clamp(phase.sub(id).mul(1.0), 0, 1);
  const e: N = o.mul(o).mul(float(3).sub(o.mul(2)));
  const half: N = ip.w;
  const p0: N = membrane(prmN.x, prmN.y, e, half);
  const pr: N = membrane(prmN.x.add(0.01), prmN.y, e, half);
  const pt: N = membrane(prmN.x, prmN.y.add(0.01), e, half);
  const nLocal: N = normalize(cross(pt.sub(p0), pr.sub(p0)));
  const nView: N = varying(normalize(cameraViewMatrix.mul(vec4(nLocal, 0)).xyz));

  const m: N = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.75, metalness: 0 });
  m.positionNode = p0.add(ip.xyz);
  m.normalNode = select(frontFacing, nView, nView.negate());
  // Membrane: sandy white PTFE on top; underneath, the blue tapes along the
  // arms and seams and an oriental border, lit through by the sun by day and
  // by the column lamps by night.
  const r = prmN.x;
  const th = prmN.y;
  const armA = abs(sin(th.mul(4))).mul(r).mul(half); // metres from the nearest arm
  const arm = float(1).sub(aa(0.22, armA, 0.02));
  const seamA = abs(sin(th.mul(12))).mul(r).mul(half);
  const seam = float(1).sub(aa(0.06, seamA, 0.01)).mul(float(1).sub(arm));
  const rim = band(r, 0.9, 0.93, 0.002).add(band(r, 0.955, 0.965, 0.002)).min(1);
  const rosette = band(r, 0.16, 0.19, 0.002).add(band(r, 0.25, 0.265, 0.002)).min(1);
  const motif = pow(abs(sin(th.mul(32)).mul(cos(r.mul(42)))), 6.0).mul(band(r, 0.9, 0.955));
  const sand = mx_noise_float(vec3(r.mul(60), th.mul(30), 1.3)).mul(0.03);
  // Top: the arms show as faint ridges, the rim as a tape.
  const ridge = float(1).sub(aa(0.12, armA, 0.02));
  const topRim = band(r, 0.975, 1.0, 0.002);
  let top: N = col3("#ebe7de").mul(float(1).sub(sand));
  top = mix(top, top.mul(0.9), max(ridge.mul(0.6), topRim));
  let under: N = col3("#efe8da").mul(float(1).sub(sand));
  under = mix(under, col3("#2f5d8a"), max(arm.mul(0.9), seam.mul(0.85)));
  under = mix(under, col3("#c7a46a"), max(rim, rosette).mul(0.9));
  under = mix(under, col3("#2f5d8a"), motif.mul(0.7));
  m.colorNode = decal(u, select(frontFacing, top, under));
  m.roughnessNode = select(frontFacing, float(0.82), float(0.88));
  // Translucency: the sun through the fabric (day), lamps below (night).
  const day = float(1).sub(u.night);
  const lamp = smoothstep(0.85, 0.05, r).mul(0.9).add(0.25);
  m.emissiveNode = select(frontFacing, top.mul(u.night.mul(0.12)), under.mul(day.mul(0.16).mul(e).add(u.night.mul(lamp).mul(0.8))));
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  mesh.userData.id = "nabawi";
  group.add(mesh);

  // --- columns: clad in glass mosaic, lamp ring, misting fans, granite plinth
  const cg = new Geo("aPart", 1);
  const at = { x: 0, y: 0, z: 0 };
  prism(cg, 4, 1.1, 0, 0.55, 2, { ...at, rot: Math.PI / 4 }, 0, true);
  lathe(cg, [[0.62, 0.55], [0.62, 0.75], [0.5, 0.85], [0.5, HEAD - 0.7]], 20, 0, at, { arcU: true, y0uv: 0.55 });
  lathe(cg, [[0.5, HEAD - 0.7], [0.62, HEAD - 0.55], [0.75, HEAD - 0.2], [0.9, HEAD + 0.05], [0.4, HEAD + 0.3]], 20, 1, at, { smooth: false });
  const colGeo = cg.build();
  const cm = partsMaterial(u, {
    0: { color: "#e4d9c4", rough: 0.4, metal: 0, pattern: mosaic(), glow: "#ffe2b0", flood: 0.25 },
    1: { color: "#c9b48a", rough: 0.35, metal: 0.4, flood: 0.3 },
    2: { color: "#8b817a", rough: 0.3, metal: 0 },
  });
  const cols = new THREE.InstancedMesh(colGeo, cm, list.length);
  const m4 = new THREE.Matrix4();
  list.forEach((p, i) => {
    const s = p.court ? 0.85 : 1;
    cols.setMatrixAt(i, m4.makeScale(s, 1, s).setPosition(p.x, y, p.z));
  });
  cols.castShadow = true;
  cols.receiveShadow = true;
  cols.userData.id = "nabawi";
  group.add(cols);

  let target = phase.value;
  const end = 1 + maxDelay;
  return {
    group,
    setTarget: (open) => {
      target = open ? end : 0;
    },
    update: (dt) => {
      const v = phase.value as number;
      if (Math.abs(v - target) < 1e-4) return;
      // ~6 s for the whole field (the real umbrellas take 3 minutes).
      const step = (dt / 6) * (end + 0.2);
      phase.value = v < target ? Math.min(target, v + step) : Math.max(target, v - step);
    },
    dispose: () => {
      g.dispose();
      colGeo.dispose();
      m.dispose();
      cm.dispose();
    },
  };
}

