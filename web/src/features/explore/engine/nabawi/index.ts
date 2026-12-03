// Masjid an-Nabawi, built on its real OpenStreetMap outline (see site.ts):
// the King Fahd expansion's arcaded walls and gates, its marble roof with 27
// sliding domes (open in the cool hours, closed in the midday heat, showing
// the inner courts beneath), the Ottoman hall's lead domes and the Green
// Dome over the Hujrah, ten minarets at their mapped places and heights, the
// two courtyards, the piazza with its pavilions and 250 umbrellas that open
// at dawn and fold at dusk. Only the exterior is modelled, by design.
import * as THREE from "three/webgpu";
import { float, fract, mix, mx_noise_float, positionWorld, step } from "three/tsl";
import { decal, type Shared } from "../materials";
import { Geo, addGeometry, box, crescentGeometry, lathe, merlonGeometry, prism, slab, walls } from "./geom";
import {
  ARCADE, FACADE, KIOSK, arcade, balustrade, col3, drumWindows, facadeMaterial, flutes, gilded, muqarnas, niches, partsMaterial, plazaMaterial,
  roofMaterial, seams, type N, type PartSpec,
} from "./shading";
import { DOME_BASE, UMBRELLA, outward, type NabawiSite, type XZ } from "./site";
import { buildCrowd } from "./crowd";
import { buildUmbrellas } from "./umbrella";

export type NabawiModel = {
  group: THREE.Group;
  greenDomeTop: THREE.Vector3;
  update: (dt: number, night: number, day: number) => void;
  dispose: () => void;
};

// Parts of the composite meshes.
const P = {
  SQ: 0, OCT: 1, CYL: 2, CORBEL: 3, BALUS: 4, LANTERN: 5, CAP: 6, GOLD: 7, LIGHT: 8, DARK: 9,
  DBASE: 10, DSHELL: 11, LEAD: 12, GREEN: 13, GDRUM: 14, DRUM: 15, STEEL: 16,
} as const;

const STONE = "#ece3d3";

function minaretParts(): Record<number, PartSpec> {
  return {
    [P.SQ]: { color: STONE, rough: 0.55, metal: 0, pattern: niches(6.4, 7.5, 1.6), flood: 0.5 },
    [P.OCT]: { color: STONE, rough: 0.55, metal: 0, pattern: niches(2.4, 7.0, 0.62), flood: 0.5 },
    [P.CYL]: { color: STONE, rough: 0.5, metal: 0, pattern: flutes(0.55, 6.0), flood: 0.5 },
    [P.CORBEL]: { color: "#e6d9c2", rough: 0.6, metal: 0, pattern: muqarnas(), flood: 0.6 },
    [P.BALUS]: { color: "#efe6d6", rough: 0.55, metal: 0, pattern: balustrade(), flood: 0.5 },
    [P.LANTERN]: { color: STONE, rough: 0.5, metal: 0, pattern: arcade(1.0, 0.3, 0.35, 2.9), glow: "#9dffc8", flood: 0.4 },
    [P.CAP]: { color: "#efe8db", rough: 0.4, metal: 0, pattern: seams(16, 100, 0.03), flood: 0.5 },
    [P.GOLD]: { color: "#e2b65c", rough: 0.22, metal: 1, pattern: gilded(), flood: 0.25 },
    [P.LIGHT]: { color: "#dfe9e3", rough: 0.2, metal: 0, pattern: () => ({ glow: float(1) }), glow: "#3ff09a", glowDay: 0 },
    [P.DARK]: { color: "#3a3532", rough: 0.4, metal: 0, flood: 0.3 },
  };
}

/** A minaret of the Prophet's Mosque: square shaft (blind arched panels),
 * octagonal shaft, two balconies on muqarnas corbels with lit soffits,
 * fluted cylinders, an open lantern, a ribbed cap and the gilded crescent. */
function minaret(g: Geo, x: number, y: number, z: number, H: number, S: number, rot: number) {
  const k = H / 104;
  const Y = (v: number) => v * k;
  const at = { x, y, z, rot };
  const Rsq = S / Math.SQRT2;
  prism(g, 4, Rsq, 0, Y(33), P.SQ, at, 0);
  prism(g, 4, Rsq * 1.08, Y(33), Y(33) + 0.6, P.CORBEL, at, 0);
  prism(g, 4, Rsq * 1.16, Y(33) + 0.6, Y(33) + 1.4, P.CORBEL, at, 0, true);
  const y0 = Y(33) + 1.4;
  const Roct = ((S * 0.5) / Math.cos(Math.PI / 8)) * 0.9;
  const ro = Roct * Math.cos(Math.PI / 8);
  const atO = { x, y, z, rot: rot + Math.PI / 8 };
  prism(g, 8, Roct, y0, Y(57), P.OCT, atO, 0);
  prism(g, 8, Roct * 1.025, Y(46), Y(46) + 0.6, P.DARK, atO, 0);
  const balcony = (yb: number, rIn: number, rOut: number, rNext: number) => {
    const c = { x, y, z };
    lathe(g, [[rIn + 0.04, yb - 0.55], [rIn + 0.04, yb]], 32, P.LIGHT, c, { arcU: true });
    lathe(g, [[rIn, yb], [rIn * 1.12, yb + 0.5], [rIn * 1.12, yb + 0.9], [(rIn + rOut) / 2, yb + 1.4], [(rIn + rOut) / 2, yb + 1.8], [rOut, yb + 2.3], [rOut, yb + 2.6], [rNext, yb + 2.6]], 32, P.CORBEL, c, { arcU: true });
    lathe(g, [[rOut - 0.05, yb + 2.6], [rOut - 0.05, yb + 3.7]], 40, P.BALUS, c, { arcU: true });
    lathe(g, [[rOut - 0.16, yb + 3.7], [rOut + 0.03, yb + 3.7], [rOut + 0.03, yb + 3.86], [rOut - 0.16, yb + 3.86]], 40, P.CORBEL, c, { arcU: true });
    return yb + 2.6;
  };
  const rc = S * 0.42;
  const y1 = balcony(Y(57), ro, S * 0.8, rc);
  lathe(g, [[rc, y1], [rc, Y(78)]], 32, P.CYL, { x, y, z }, { arcU: true });
  const ru = S * 0.36;
  const y2 = balcony(Y(78), rc, S * 0.66, ru);
  lathe(g, [[ru, y2], [ru, Y(88.4)]], 28, P.CYL, { x, y, z }, { arcU: true });
  const rl = S * 0.38;
  lathe(g, [[rl, Y(88.4)], [rl, Y(93.6)]], 32, P.LANTERN, { x, y, z }, { arcU: true });
  lathe(g, [[rl, Y(93.6)], [rl * 1.25, Y(93.6) + 0.5], [rl * 1.25, Y(93.6) + 1.0], [rl * 0.96, Y(93.6) + 1.2]], 32, P.CORBEL, { x, y, z }, { arcU: true });
  const yc = Y(93.6) + 1.2;
  const cap: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const f = (i / 14) * (Math.PI / 2);
    const r = rl * 0.96 * (1 + 0.14 * Math.sin(f * 2)) * Math.cos(f);
    cap.push([Math.max(0.02, r), yc + Y(4.4) * Math.sin(f) + Math.pow(f / (Math.PI / 2), 6) * Y(0.9)]);
  }
  lathe(g, cap, 32, P.CAP, { x, y, z }, { smooth: true });
  const yt = cap[cap.length - 1]![1];
  const s = S / 6.5;
  lathe(g, [[0.12 * s, yt - 0.1], [0.12 * s, yt + 0.4 * s], [0.38 * s, yt + 0.6 * s], [0.38 * s, yt + 0.95 * s], [0.12 * s, yt + 1.2 * s], [0.12 * s, yt + 1.5 * s], [0.28 * s, yt + 1.7 * s], [0.28 * s, yt + 1.95 * s], [0.09 * s, yt + 2.15 * s], [0.09 * s, yt + 2.6 * s]], 20, P.GOLD, { x, y, z }, { smooth: true });
  const cr = new THREE.Matrix4().compose(new THREE.Vector3(x, y + yt + 2.6 * s + 1.05 * s, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rot), new THREE.Vector3(1.05 * s, 1.05 * s, 1.6 * s));
  addGeometry(g, crescentGeometry(), P.GOLD, cr);
  return y + yt + 2.6 * s + 2.1 * s;
}

function stoneMaterial(u: Shared, color = STONE, night = 0.35) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 });
  const c = col3(color).mul(float(1).add(mx_noise_float(positionWorld.mul(0.7)).mul(0.03)));
  m.colorNode = decal(u, c);
  m.emissiveNode = c.mul(u.night.mul(night));
  return m;
}

/** Prayer carpet seen through an open dome: red, in rows facing the qibla. */
function carpetMaterial(u: Shared) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  const row = fract(positionWorld.z.div(1.25));
  const line = band(row, 0.0, 0.06);
  const n = mx_noise_float(positionWorld.mul(1.7)).mul(0.05);
  const c: N = mix(col3("#8c1d25").mul(float(1).add(n)), col3("#c9a35a"), line.mul(0.7));
  m.colorNode = decal(u, c);
  m.emissiveNode = c.mul(u.night.mul(0.9).add(0.12));
  return m;
}

function band(x: N, a: number, b: number): N {
  return step(a, x).mul(float(1).sub(step(b, x)));
}

/** `crowd`: how many pilgrims walk the piazza (0 leaves them out; the
 * lite drawing quality does). */
export function buildNabawi(s: NabawiSite, u: Shared, opts: { crowd?: number } = {}): NabawiModel {
  const group = new THREE.Group();
  const y = s.y;
  const roofY = y + s.roof;
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Material, id = "nabawi", shadows = true) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    mesh.userData.id = id;
    group.add(mesh);
    geos.push(g);
    if (!mats.includes(m)) mats.push(m);
    return mesh;
  };

  // ---- piazza
  const pz = s.plaza;
  const plazaGeo = new THREE.PlaneGeometry(pz.x1 - pz.x0, pz.z1 - pz.z0, 1, 1).rotateX(-Math.PI / 2).translate((pz.x0 + pz.x1) / 2, y + 0.02, (pz.z0 + pz.z1) / 2);
  const first = s.umbrellas.find((p) => !p.court);
  const origin = new THREE.Vector2((first?.x ?? 0) - UMBRELLA / 2, (first?.z ?? 0) - UMBRELLA / 2);
  const bb = s.bbox;
  const lit = { center: new THREE.Vector2((bb.x0 + bb.x1) / 2, (bb.z0 + bb.z1) / 2), half: new THREE.Vector2((bb.x1 - bb.x0) / 2, (bb.z1 - bb.z0) / 2), reach: 135 };
  add(plazaGeo, plazaMaterial(u, origin, UMBRELLA, lit), "nabawi", false);

  // ---- walls
  const gateEdges = new Set<number>();
  s.outline.forEach((p, i) => {
    if (s.gates.some((g) => g.a === p)) gateEdges.add(i);
  });
  const outer = new Geo("aEdge", 2);
  walls(outer, s.outline, y, y + FACADE.top, false, gateEdges);
  add(outer.build(), facadeMaterial(u, FACADE));

  const court = new Geo("aEdge", 2);
  for (const c of s.courtyards) walls(court, c, y, y + ARCADE.top, true);
  // The inner courts under the sliding domes.
  const wells: XZ[][] = s.domes.map((d) => {
    const h = DOME_BASE / 2;
    return outward([[d.x - h, d.z - h], [d.x + h, d.z - h], [d.x + h, d.z + h], [d.x - h, d.z + h]]);
  });
  for (const w of wells) walls(court, w, y + 0.3, roofY, true);
  add(court.build(), facadeMaterial(u, ARCADE));

  const kiosk = new Geo("aEdge", 2);
  const kioskRoof = new Geo();
  for (const k of s.kiosks) {
    const r = outward(k.pts);
    walls(kiosk, r, y, y + KIOSK.top);
    slab(kioskRoof, r, [], y + KIOSK.roof);
  }
  if (s.kiosks.length) add(kiosk.build(), facadeMaterial(u, KIOSK));

  // ---- roof (open over the courtyards and the inner courts)
  const roof = new Geo();
  slab(roof, s.outline, [...s.courtyards, ...wells], roofY);
  for (const k of s.kiosks) slab(roof, outward(k.pts), [], y + KIOSK.roof);
  const roofMat = roofMaterial(u);
  add(roof.build(), roofMat);
  // Parapet backs, seen from the roof.
  const back = new Geo("aEdge", 2);
  walls(back, s.outline, roofY, y + FACADE.top, true);
  for (const c of s.courtyards) walls(back, c, roofY, y + ARCADE.top);
  add(back.build(), stoneMaterial(u));
  // Carpet in the inner courts.
  const carpet = new Geo();
  for (const w of wells) slab(carpet, w, [], y + 0.3);
  add(carpet.build(), carpetMaterial(u), "nabawi", false);
  // Courtyard floors: the same marble as the piazza.
  const courtFloor = new Geo();
  for (const c of s.courtyards) slab(courtFloor, c, [], y + 0.05);
  const cu = s.umbrellas.find((p) => p.court);
  add(courtFloor.build(), plazaMaterial(u, new THREE.Vector2((cu?.x ?? 0) - (cu?.size ?? 18) / 2, (cu?.z ?? 0) - (cu?.size ?? 18) / 2), cu?.size ?? 18, { ...lit, reach: 400 }), "nabawi", false);

  // ---- parapet merlons
  const merlon = merlonGeometry();
  const spots: THREE.Matrix4[] = [];
  const line = (r: XZ[], top: number, inset: number) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!;
      const b = r[(i + 1) % r.length]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 1.3) continue;
      const n = Math.floor(len / 1.3);
      const nx = dz / len;
      const nz = -dx / len;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(dz, dx));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        const p = new THREE.Vector3(a[0] + dx * t - nx * inset, top, a[1] + dz * t - nz * inset);
        spots.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
      }
    }
  };
  line(s.outline, y + FACADE.top, 0.2);
  for (const c of s.courtyards) line(c, y + ARCADE.top, -0.2);
  for (const k of s.kiosks) line(outward(k.pts), y + KIOSK.top, 0.2);
  const merlons = new THREE.InstancedMesh(merlon, stoneMaterial(u, "#efe7d9", 0.45), spots.length);
  spots.forEach((m4, i) => merlons.setMatrixAt(i, m4));
  merlons.castShadow = true;
  merlons.receiveShadow = true;
  merlons.userData.id = "nabawi";
  group.add(merlons);
  geos.push(merlon);

  // ---- composite meshes: minarets, domes, finials
  const parts: Record<number, PartSpec> = {
    ...minaretParts(),
    [P.DBASE]: { color: "#e9e0cf", rough: 0.55, metal: 0, pattern: arcade(1.55, 0.3, 0.3, 0.95), glow: "#ffd9a0", flood: 0.4 },
    [P.DSHELL]: { color: "#c8ccca", rough: 0.32, metal: 0.45, pattern: seams(24, 1.3, 0.05), flood: 0.35 },
    [P.LEAD]: { color: "#959ea3", rough: 0.42, metal: 0.5, pattern: seams(12, 0.9), flood: 0.75 },
    [P.GREEN]: { color: "#26935e", rough: 0.32, metal: 0.18, pattern: seams(32, 1.2, 0.02), flood: 1.1 },
    [P.GDRUM]: { color: "#22895a", rough: 0.4, metal: 0.1, pattern: drumWindows(2 * 7.3 * Math.sin(Math.PI / 8)), glow: "#ffd18a", flood: 0.9 },
    [P.DRUM]: { color: "#e7ddcb", rough: 0.55, metal: 0, flood: 0.4 },
    [P.STEEL]: { color: "#b5b0a8", rough: 0.35, metal: 0.7 },
  };
  const partMat = partsMaterial(u, parts);
  mats.push(partMat);

  // Minarets.
  const mg = new Geo();
  for (const m of s.minarets) minaret(mg, m.x, y, m.z, m.h, Math.min(7.5, m.side), m.rot);
  add(mg.build(), partMat);

  // Green Dome over the Hujrah.
  const gd = new Geo();
  const [gx, gz] = s.greenDome;
  const gAt = { x: gx, y: roofY, z: gz };
  box(gd, gx - 8.0, gx + 8.0, roofY - 0.2, roofY + 0.9, gz - 8.0, gz + 8.0, P.DRUM);
  prism(gd, 8, 7.75, 0.9, 1.6, P.GREEN, { ...gAt, rot: Math.PI / 8 }, 0, true);
  prism(gd, 8, 7.3, 1.6, 6.0, P.GDRUM, { ...gAt, rot: Math.PI / 8 }, 0);
  lathe(gd, [[7.0, 6.0], [7.55, 6.25], [7.55, 6.6], [7.2, 6.8]], 48, P.GREEN, gAt);
  const domeP: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const f = (i / 24) * (Math.PI / 2);
    const r = 7.15 * Math.cos(f) * (1 + 0.04 * Math.sin(f * 2));
    domeP.push([Math.max(0.03, r), 6.8 + 8.4 * Math.sin(f) + Math.pow(f / (Math.PI / 2), 7) * 1.3]);
  }
  lathe(gd, domeP, 64, P.GREEN, gAt, { smooth: true });
  const gTop = domeP[domeP.length - 1]![1];
  lathe(gd, [[0.3, gTop - 0.1], [0.3, gTop + 0.3], [0.62, gTop + 0.55], [0.62, gTop + 0.9], [0.24, gTop + 1.15], [0.24, gTop + 1.5], [0.48, gTop + 1.75], [0.48, gTop + 2.05], [0.14, gTop + 2.3], [0.14, gTop + 3.1]], 24, P.GOLD, gAt, { smooth: true });
  addGeometry(gd, crescentGeometry(), P.GOLD, new THREE.Matrix4().compose(new THREE.Vector3(gx, roofY + gTop + 3.95, gz), new THREE.Quaternion(), new THREE.Vector3(0.95, 0.95, 1.3)));
  add(gd.build(), partMat, "green-dome");
  const greenDomeTop = new THREE.Vector3(gx, roofY + gTop + 5, gz);

  // Ottoman hall: lead domes on drums, larger ones on the qibla axis.
  const lead = new Geo();
  const oc = s.ottoman;
  const leadDome = (x: number, z: number, r: number) => {
    const at = { x, y: roofY, z };
    prism(lead, 8, r * 1.04, 0, r * 0.38, P.DRUM, { ...at, rot: Math.PI / 8 }, 0);
    const prof: [number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const f = (i / 10) * (Math.PI / 2);
      prof.push([Math.max(0.02, r * Math.cos(f)), r * 0.38 + r * 0.82 * Math.sin(f)]);
    }
    lathe(lead, prof, 20, P.LEAD, at, { smooth: true });
    lathe(lead, [[0.06 * r, r * 1.18], [0.06 * r, r * 1.45], [0.13 * r, r * 1.52], [0.03 * r, r * 1.66]], 8, P.GOLD, at, { smooth: true });
  };
  const ax = (oc.x0 + oc.x1) / 2;
  const big: [number, number, number][] = [[ax, oc.z1 - 9, 4.4], [ax, oc.z1 - 21, 3.6]];
  for (const [x, z, r] of big) leadDome(x, z, r);
  const step6 = 6.4;
  for (let x = oc.x0 + 5.5; x <= oc.x1 - 5.5; x += step6) {
    for (let z = oc.z0 + 5; z <= oc.z1 - 4.5; z += step6) {
      if (Math.hypot(x - gx, z - gz) < 13) continue;
      if (big.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r + 4)) continue;
      if (s.minarets.some((m) => Math.hypot(x - m.x, z - m.z) < 6)) continue;
      leadDome(x, z, 2.55);
    }
  }
  add(lead.build(), partMat);

  // King Fahd Gate: seven domes along its front.
  const kg = s.gates.find((g) => g.main);
  if (kg) {
    const fg = new Geo();
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7;
      const x = kg.a[0] + (kg.b[0] - kg.a[0]) * t - kg.normal[0] * 4;
      const z = kg.a[1] + (kg.b[1] - kg.a[1]) * t - kg.normal[1] * 4;
      const at = { x, y: roofY, z };
      prism(fg, 8, 2.5, 0, 1.3, P.DRUM, { ...at, rot: Math.PI / 8 }, 0);
      const prof: [number, number][] = [];
      for (let j = 0; j <= 10; j++) {
        const f = (j / 10) * (Math.PI / 2);
        prof.push([Math.max(0.02, 2.35 * Math.cos(f)), 1.3 + 2.4 * Math.sin(f) + Math.pow(f / (Math.PI / 2), 6) * 0.5]);
      }
      lathe(fg, prof, 20, P.CAP, at, { smooth: true });
      lathe(fg, [[0.1, 4.1], [0.1, 4.5], [0.25, 4.65], [0.04, 5.1]], 8, P.GOLD, at, { smooth: true });
    }
    add(fg.build(), partMat);
  }

  // Sliding domes: base with pierced arches, a silvery ribbed shell, finial.
  const dg = new Geo();
  const o = { x: 0, y: 0, z: 0 };
  box(dg, -9.3, 9.3, 0, 1.5, -9.3, 9.3, P.DBASE);
  lathe(dg, [[8.95, 1.5], [9.05, 1.65], [8.75, 1.85]], 48, P.DBASE, o);
  const Rs = (8.6 * 8.6 + 5.4 * 5.4) / (2 * 5.4);
  const shell: [number, number][] = [];
  const a0 = Math.asin(8.6 / Rs);
  for (let i = 0; i <= 16; i++) {
    const a = a0 * (1 - i / 16);
    shell.push([Math.max(0.03, Rs * Math.sin(a)), 1.85 + 5.4 - Rs + Rs * Math.cos(a)]);
  }
  lathe(dg, shell, 64, P.DSHELL, o, { smooth: true });
  lathe(dg, [[0.18, 7.2], [0.18, 7.6], [0.42, 7.85], [0.42, 8.1], [0.12, 8.35], [0.05, 8.9]], 12, P.GOLD, o, { smooth: true });
  const domeGeo = dg.build();
  geos.push(domeGeo);
  const domes = new THREE.InstancedMesh(domeGeo, partMat, s.domes.length);
  domes.castShadow = true;
  domes.receiveShadow = true;
  domes.userData.id = "nabawi";
  group.add(domes);
  // Rails the domes run on.
  const rails = new Geo();
  for (const d of s.domes) {
    const x0 = Math.min(d.x, d.x + d.dir[0] * DOME_BASE) - 9;
    const x1 = Math.max(d.x, d.x + d.dir[0] * DOME_BASE) + 9;
    for (const dz of [-9.15, 9.15]) box(rails, x0, x1, roofY, roofY + 0.14, d.z + dz - 0.09, d.z + dz + 0.09, P.STEEL);
  }
  add(rails.build(), partMat);
  const m4 = new THREE.Matrix4();
  const place = (k: number) => {
    s.domes.forEach((d, i) => {
      const e = Math.min(1, Math.max(0, k * 1.25 - (i % 5) * 0.05));
      const ee = e * e * (3 - 2 * e);
      domes.setMatrixAt(i, m4.makeTranslation(d.x + d.dir[0] * DOME_BASE * ee, roofY, d.z + d.dir[1] * DOME_BASE * ee));
    });
    domes.instanceMatrix.needsUpdate = true;
    domes.computeBoundingSphere();
  };
  let domeOpen = 0;
  let domeTarget = 0;
  place(0);

  // ---- umbrellas
  const umbrellas = buildUmbrellas(s.umbrellas, y, u);
  group.add(umbrellas.group);
  const people = opts.crowd ?? 3200;
  const crowd = people > 0 ? buildCrowd(s, u, people) : null;
  if (crowd) group.add(crowd.mesh);

  group.traverse((ob) => {
    if (!ob.userData.id) ob.userData.id = "nabawi";
  });

  return {
    group,
    greenDomeTop,
    update: (dt, _night, day) => {
      umbrellas.setTarget(day > 0.5);
      umbrellas.update(dt);
      // Domes open for air in the cool hours, close in the midday heat.
      domeTarget = day < 0.7 ? 1 : 0;
      if (Math.abs(domeOpen - domeTarget) > 1e-3) {
        domeOpen += Math.sign(domeTarget - domeOpen) * Math.min(Math.abs(domeTarget - domeOpen), dt / 5);
        place(domeOpen);
      }
    },
    dispose: () => {
      umbrellas.dispose();
      crowd?.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

