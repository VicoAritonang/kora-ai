// Worshippers on the piazza: streams walking to every gate and people
// strolling between the umbrellas. Each figure walks a segment on the GPU
// (no per-frame CPU work) and starts over, so the flow never stops.
import * as THREE from "three/webgpu";
import { float, fract, instancedBufferAttribute, mix, positionLocal, vec3 } from "three/tsl";
import { decal, type Shared } from "../materials";
import type { N } from "./shading";
import { inside, type NabawiSite, type XZ } from "./site";

const CLOTHES = [
  ["#f4f2ec", 0.42], // white thobe or ihram
  ["#1c1b1e", 0.3], // black abaya
  ["#d9cbb0", 0.08],
  ["#7d7466", 0.06],
  ["#2f4f6f", 0.05],
  ["#8a2f2f", 0.04],
  ["#3d5a3a", 0.05],
] as const;

export function buildCrowd(s: NabawiSite, u: Shared, count = 3200): { mesh: THREE.Mesh; dispose: () => void } {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const free = (p: XZ) => {
    if (p[0] < s.plaza.x0 + 3 || p[0] > s.plaza.x1 - 3 || p[1] < s.plaza.z0 + 3 || p[1] > s.plaza.z1 - 3) return false;
    if (inside(p, s.outline)) return false;
    return !s.kiosks.some((k) => p[0] > k.rect.x0 - 1 && p[0] < k.rect.x1 + 1 && p[1] > k.rect.z0 - 1 && p[1] < k.rect.z1 + 1);
  };
  const segFree = (a: XZ, b: XZ) => {
    for (let t = 0; t <= 1; t += 0.1) if (!free([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return false;
    return true;
  };
  const A = new Float32Array(count * 4); // start x, z, speed (m/s), phase
  const B = new Float32Array(count * 4); // end x, z, length, height scale
  const C = new Float32Array(count * 3);
  const colour = new THREE.Color();
  let n = 0;
  let guard = 0;
  while (n < count && guard++ < count * 40) {
    let a: XZ;
    let b: XZ;
    if (rnd() < 0.55 && s.gates.length) {
      // Walking in to a gate, from up to 170 m out.
      const g = s.gates[Math.floor(rnd() * s.gates.length)]!;
      const t = rnd() - 0.5;
      const across: XZ = [-g.normal[1], g.normal[0]];
      const w = Math.min(g.len, 16) * 0.8;
      b = [g.mid[0] + g.normal[0] * 2 + across[0] * t * w, g.mid[1] + g.normal[1] * 2 + across[1] * t * w];
      const d = 40 + rnd() * 130;
      const spread = (rnd() - 0.5) * d * 0.5;
      a = [b[0] + g.normal[0] * d + across[0] * spread, b[1] + g.normal[1] * d + across[1] * spread];
      if (rnd() < 0.3) [a, b] = [b, a]; // and some walking out
    } else {
      a = [s.plaza.x0 + rnd() * (s.plaza.x1 - s.plaza.x0), s.plaza.z0 + rnd() * (s.plaza.z1 - s.plaza.z0)];
      const ang = rnd() * Math.PI * 2;
      const d = 8 + rnd() * 30;
      b = [a[0] + Math.cos(ang) * d, a[1] + Math.sin(ang) * d];
    }
    if (!segFree(a, b)) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    A.set([a[0], a[1], 0.9 + rnd() * 0.6, rnd()], n * 4);
    B.set([b[0], b[1], len, 0.88 + rnd() * 0.22], n * 4);
    let r = rnd();
    let hex: string = CLOTHES[0][0];
    for (const [c, p] of CLOTHES) {
      if ((r -= p) <= 0) {
        hex = c;
        break;
      }
    }
    colour.set(hex).multiplyScalar(0.92 + rnd() * 0.1);
    C.set([colour.r, colour.g, colour.b], n * 3);
    n++;
  }
  const body = new THREE.CapsuleGeometry(0.23, 1.15, 2, 6).translate(0, 0.8, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = body.index;
  g.setAttribute("position", body.attributes.position!);
  g.setAttribute("normal", body.attributes.normal!);
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const ia: N = instancedBufferAttribute(new THREE.InstancedBufferAttribute(A, 4));
  const ib: N = instancedBufferAttribute(new THREE.InstancedBufferAttribute(B, 4));
  const ic: N = instancedBufferAttribute(new THREE.InstancedBufferAttribute(C, 3));
  const k: N = fract(u.time.mul(ia.z).div(ib.z).add(ia.w));
  const at: N = mix(vec3(ia.x, s.y, ia.y), vec3(ib.x, s.y, ib.y), k);
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 });
  m.positionNode = positionLocal.mul(vec3(1, ib.w, 1)).add(at);
  m.colorNode = decal(u, ic);
  m.emissiveNode = ic.mul(u.night.mul(0.25)).add(float(0));
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.userData.id = "nabawi";
  return {
    mesh,
    dispose: () => {
      g.dispose();
      body.dispose();
      m.dispose();
    },
  };
}
