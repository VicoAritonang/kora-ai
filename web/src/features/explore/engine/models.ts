// Procedural, low-poly landmark models at true scale (metres). They are
// recognisable silhouettes, not survey models: no interior is modelled, and
// the Prophet's Mosque and the Haram are shown only from outside.
import * as THREE from "three/webgpu";

export type Palette = {
  marble: THREE.MeshStandardMaterial;
  cream: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  clock: THREE.MeshStandardMaterial;
  tent: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  beacon: THREE.MeshBasicMaterial;
};

export function palette(): Palette {
  const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...o });
  return {
    marble: std("#f4f1e8", { emissive: new THREE.Color("#fff6e0"), emissiveIntensity: 0 }),
    cream: std("#e9dcc3", { emissive: new THREE.Color("#ffe2b0"), emissiveIntensity: 0 }),
    stone: std("#cdb79a"),
    black: std("#141414", { roughness: 0.6 }),
    gold: std("#d4a648", { metalness: 0.6, roughness: 0.35, emissive: new THREE.Color("#b8862b"), emissiveIntensity: 0.15 }),
    green: std("#2f8f5b", { roughness: 0.5, emissive: new THREE.Color("#2fbf74"), emissiveIntensity: 0.1 }),
    glass: std("#8fb3c0", { roughness: 0.3, metalness: 0.4 }),
    clock: std("#f7f4ea", { emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.25 }),
    tent: std("#f8f6f0"),
    asphalt: std("#5d5650"),
    beacon: new THREE.MeshBasicMaterial({ color: "#ffd98a", transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
}

/** Materials that glow at night (lit marble, mosque lights). */
export const NIGHT_GLOW: (keyof Palette)[] = ["marble", "cream", "clock"];

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  return mesh;
}

function cyl(rTop: number, rBot: number, h: number, m: THREE.Material, seg = 10, x = 0, y = 0, z = 0) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  g.translate(0, h / 2, 0);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  return mesh;
}

function dome(r: number, m: THREE.Material, x = 0, y = 0, z = 0, squash = 1) {
  const g = new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1, squash, 1);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A minaret: shaft, two galleries, a pointed gold tip. */
function minaret(p: Palette, h: number, r: number, x: number, z: number, y = 0) {
  const g = new THREE.Group();
  g.add(cyl(r, r * 1.15, h * 0.82, p.marble, 10));
  g.add(cyl(r * 1.45, r * 1.45, h * 0.025, p.cream, 10, 0, h * 0.5));
  g.add(cyl(r * 1.35, r * 1.35, h * 0.025, p.cream, 10, 0, h * 0.74));
  g.add(cyl(r * 0.75, r * 0.9, h * 0.1, p.marble, 10, 0, h * 0.82));
  g.add(cyl(0, r * 0.75, h * 0.08, p.gold, 10, 0, h * 0.92));
  g.position.set(x, y, z);
  return g;
}

export type Built = { group: THREE.Group; top: number; size: number; tick?: (t: number, night: number, day: number) => void };

// ------------------------------------------------------------ Makkah ------

function haram(p: Palette): Built {
  const g = new THREE.Group();
  // Courtyard marble around the Kaaba and the outer plazas.
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(260, 48).rotateX(-Math.PI / 2), p.marble);
  plaza.position.y = 0.4;
  g.add(plaza);
  // The ring of arcades around an open mataf.
  const outer = new THREE.Shape();
  const W = 175;
  const D = 205;
  const R = 40;
  outer.moveTo(-W + R, -D);
  outer.lineTo(W - R, -D);
  outer.quadraticCurveTo(W, -D, W, -D + R);
  outer.lineTo(W, D - R);
  outer.quadraticCurveTo(W, D, W - R, D);
  outer.lineTo(-W + R, D);
  outer.quadraticCurveTo(-W, D, -W, D - R);
  outer.lineTo(-W, -D + R);
  outer.quadraticCurveTo(-W, -D, -W + R, -D);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, 72, 82, 0, Math.PI * 2, true, 0);
  outer.holes.push(hole);
  const ring = new THREE.ExtrudeGeometry(outer, { depth: 30, bevelEnabled: false, curveSegments: 24 });
  ring.rotateX(-Math.PI / 2);
  g.add(new THREE.Mesh(ring, p.marble));
  // The mataf's inner, lower arcade.
  const inner = new THREE.Shape();
  inner.absellipse(0, 0, 72, 82, 0, Math.PI * 2, false, 0);
  const innerHole = new THREE.Path();
  innerHole.absellipse(0, 0, 58, 66, 0, Math.PI * 2, true, 0);
  inner.holes.push(innerHole);
  const innerG = new THREE.ExtrudeGeometry(inner, { depth: 11, bevelEnabled: false, curveSegments: 32 });
  innerG.rotateX(-Math.PI / 2);
  g.add(new THREE.Mesh(innerG, p.cream));
  // The Mas'a (Safa–Marwa) along the east side, and the northern expansion.
  g.add(box(42, 26, 430, p.marble, 118, 0, -20));
  g.add(box(330, 34, 230, p.marble, 0, 0, -330));
  for (let i = -2; i <= 2; i++) g.add(dome(11, p.cream, i * 55, 34, -330, 0.6));
  // Thirteen minarets.
  const m: [number, number][] = [
    [-W, -D], [W, -D], [-W, D], [W, D], [-60, D], [60, D], [-W, 0], [W + 20, -80],
    [-165, -445], [165, -445], [-60, -445], [60, -445], [W + 20, 120],
  ];
  for (const [x, z] of m) g.add(minaret(p, 130, 4.2, x, z));
  return { group: g, top: 135, size: 900 };
}

function kaaba(p: Palette, withBuilding = true): Built {
  const g = new THREE.Group();
  // Pilgrims in tawaf: counter-clockwise seen from above (the Kaaba on their left).
  const n = 700;
  const rad = new Float32Array(n);
  const ang = new Float32Array(n);
  const spd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    rad[i] = 12 + Math.pow(Math.random(), 0.7) * 44;
    ang[i] = Math.random() * Math.PI * 2;
    spd[i] = (0.09 + Math.random() * 0.05) * (30 / rad[i]!);
  }
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 1.1, 2, 6).translate(0, 0.8, 0), new THREE.MeshStandardNodeMaterial({ color: "#f7f5ef", roughness: 0.9 }), n);
  people.frustumCulled = false;
  g.add(people);
  const m4 = new THREE.Matrix4();
  const tick = (t: number) => {
    for (let i = 0; i < n; i++) {
      const a = ang[i]! + t * spd[i]!;
      m4.makeTranslation(Math.cos(a) * rad[i]!, 0, -Math.sin(a) * rad[i]!);
      people.setMatrixAt(i, m4);
    }
    people.instanceMatrix.needsUpdate = true;
  };
  if (!withBuilding) return { group: g, top: 16, size: 160, tick };
  const k = new THREE.Group();
  k.add(box(11.0, 13.1, 12.9, p.black));
  k.add(box(11.2, 1.1, 13.1, p.gold, 0, 9.0));
  k.add(box(2.0, 3.2, 0.3, p.gold, 2.2, 2.1, 6.5)); // the door
  k.rotation.y = 0.52;
  g.add(k);
  return { group: g, top: 16, size: 160, tick };
}

function clockTower(p: Palette): Built {
  const g = new THREE.Group();
  g.add(box(250, 70, 210, p.cream));
  for (const [x, z, h] of [[-95, -70, 240], [95, -70, 250], [-95, 70, 265], [95, 70, 245], [0, 95, 230], [0, -95, 255]] as const) {
    g.add(box(42, h, 42, p.cream, x, 0, z));
    g.add(box(30, 14, 30, p.glass, x, h, z));
  }
  g.add(box(64, 330, 64, p.cream, 0, 70));
  g.add(box(56, 50, 56, p.glass, 0, 400 - 50));
  // The clock: four faces.
  g.add(box(50, 46, 50, p.clock, 0, 400));
  for (const [x, z, ry] of [[0, 25.5, 0], [0, -25.5, Math.PI], [25.5, 0, Math.PI / 2], [-25.5, 0, -Math.PI / 2]] as const) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(20, 32), p.clock);
    face.position.set(x, 423, z);
    face.rotation.y = ry;
    g.add(face);
  }
  g.add(cyl(12, 22, 60, p.gold, 12, 0, 446));
  g.add(cyl(1.5, 4, 80, p.gold, 8, 0, 506));
  const crescent = new THREE.Mesh(new THREE.TorusGeometry(9, 2, 8, 24, Math.PI * 1.4), p.gold);
  crescent.position.set(0, 590, 0);
  crescent.rotation.z = Math.PI * 0.8;
  g.add(crescent);
  return { group: g, top: 605, size: 1400 };
}

// ----------------------------------------------------------- Madinah ------

function nabawi(p: Palette, offset: THREE.Vector2, dome: THREE.Vector2): Built {
  const g = new THREE.Group();
  const c = new THREE.Group();
  c.position.set(offset.x, 0, offset.y);
  g.add(c);
  // Plazas.
  const plaza = box(560, 0.6, 680, p.marble, 0, 0, 0);
  c.add(plaza);
  // The roofed mosque.
  c.add(box(300, 20, 400, p.cream));
  // Sliding domes on the roof.
  for (let i = -1; i <= 1; i++) for (let j = -4; j <= 3; j++) c.add(domeAt(p, 10, i * 80, 20, j * 42 - 20));
  // Ten minarets.
  for (const [x, z] of [[-150, -200], [150, -200], [-150, 200], [150, 200], [-55, -200], [55, -200], [-150, 0], [150, 0], [-55, 200], [55, 200]] as const) {
    c.add(minaret(p, 105, 3.6, x, z));
  }
  // The Green Dome, at its real position.
  const gd = new THREE.Group();
  gd.position.set(dome.x, 20, dome.y);
  gd.add(cyl(9, 9, 7, p.green, 16));
  gd.add(domeAt(p, 10, 0, 7, 0, p.green, 1.25));
  gd.add(cyl(0, 1.2, 7, p.gold, 8, 0, 19));
  g.add(gd);
  // Umbrellas on the plazas: open by day, folded at dusk.
  const spots: [number, number][] = [];
  for (let x = -265; x <= 265; x += 27) {
    for (let z = -325; z <= 325; z += 27) {
      if (Math.abs(x) < 165 && Math.abs(z) < 215) continue;
      spots.push([x, z]);
    }
  }
  const poleG = new THREE.CylinderGeometry(0.5, 0.6, 14, 6).translate(0, 7, 0);
  // An inverted shallow pyramid on top of the pole.
  const canopyG = new THREE.ConeGeometry(17, 4, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI).translate(0, 16, 0);
  const poles = new THREE.InstancedMesh(poleG, p.marble, spots.length);
  const canopies = new THREE.InstancedMesh(canopyG, p.tent, spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach(([x, z], i) => {
    m4.makeTranslation(x + offset.x, 0, z + offset.y);
    poles.setMatrixAt(i, m4);
    canopies.setMatrixAt(i, m4);
  });
  g.add(poles, canopies);
  let open = 1;
  const tick = (_t: number, _night: number, day: number) => {
    const target = day;
    if (Math.abs(open - target) < 0.002) return;
    open += (target - open) * 0.05;
    const s = 0.12 + 0.88 * open;
    spots.forEach(([x, z], i) => {
      m4.makeScale(s, 1, s).setPosition(x + offset.x, 0, z + offset.y);
      canopies.setMatrixAt(i, m4);
    });
    canopies.instanceMatrix.needsUpdate = true;
  };
  return { group: g, top: 110, size: 900, tick };
}

function domeAt(p: Palette, r: number, x: number, y: number, z: number, m: THREE.Material = p.cream, squash = 0.8) {
  return dome(r, m, x, y, z, squash);
}

function quba(p: Palette): Built {
  const g = new THREE.Group();
  g.add(box(130, 0.5, 120, p.marble));
  g.add(box(110, 16, 95, p.marble));
  g.add(dome(16, p.marble, 0, 16, 0, 0.9));
  for (const [x, z] of [[-35, -25], [35, -25], [-35, 25], [35, 25], [0, -35]] as const) g.add(dome(7, p.marble, x, 16, z, 0.9));
  for (const [x, z] of [[-55, -47], [55, -47], [-55, 47], [55, 47]] as const) g.add(minaret(p, 47, 2.6, x, z));
  return { group: g, top: 52, size: 420 };
}

function qiblatain(p: Palette): Built {
  const g = new THREE.Group();
  g.add(box(80, 14, 60, p.marble));
  g.add(dome(9, p.marble, -18, 14, 0, 0.9));
  g.add(dome(9, p.marble, 18, 14, 0, 0.9));
  g.add(minaret(p, 42, 2.4, -40, -30));
  g.add(minaret(p, 42, 2.4, 40, -30));
  return { group: g, top: 46, size: 320 };
}

// ---------------------------------------------------------- generics ------

function mosque(p: Palette, scale = 1): Built {
  const g = new THREE.Group();
  g.add(box(55, 12, 50, p.marble));
  g.add(dome(10, p.marble, 0, 12, 0, 0.9));
  g.add(minaret(p, 40, 2.4, 25, -22));
  g.scale.setScalar(scale);
  return { group: g, top: 44 * scale, size: 300 * scale };
}

function smallMosque(p: Palette): Built {
  const g = new THREE.Group();
  g.add(box(22, 8, 20, p.marble));
  g.add(dome(6, p.marble, 0, 8, 0, 0.9));
  return { group: g, top: 16, size: 160 };
}

function gate(p: Palette): Built {
  const g = new THREE.Group();
  g.add(box(4, 22, 4, p.gold, -7, 0, 0));
  g.add(box(4, 22, 4, p.gold, 7, 0, 0));
  g.add(box(18, 4, 4, p.gold, 0, 22, 0));
  return { group: g, top: 30, size: 160 };
}

function cemetery(p: Palette, w: number, d: number): Built {
  const g = new THREE.Group();
  g.add(box(w, 0.4, d, p.stone));
  for (const [x, z, ww, dd] of [[0, -d / 2, w, 2], [0, d / 2, w, 2], [-w / 2, 0, 2, d], [w / 2, 0, 2, d]] as const) g.add(box(ww, 3.5, dd, p.cream, x, 0, z));
  return { group: g, top: 10, size: Math.max(w, d) * 2.2 };
}

function tents(p: Palette, ground: (x: number, z: number) => number): Built {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(4.5, 4, 4).rotateY(Math.PI / 4).translate(0, 2, 0);
  const spots: [number, number][] = [];
  for (let x = -1500; x <= 1500; x += 26) {
    for (let z = -650; z <= 650; z += 26) {
      if ((x / 1500) ** 2 + (z / 650) ** 2 > 1) continue;
      spots.push([x, z]);
    }
  }
  const inst = new THREE.InstancedMesh(geo, p.tent, spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach(([x, z], i) => {
    m4.makeTranslation(x, ground(x, z), z);
    inst.setMatrixAt(i, m4);
  });
  g.add(inst);
  return { group: g, top: 20, size: 4000 };
}

function bridge(p: Palette): Built {
  const g = new THREE.Group();
  const b = box(80, 42, 950, p.cream);
  g.add(b);
  for (const z of [-300, 0, 300]) g.add(cyl(6, 6, 50, p.stone, 12, 0, 0, z));
  g.rotation.y = 1.15;
  return { group: g, top: 50, size: 1800 };
}

function rahmah(p: Palette): Built {
  const g = new THREE.Group();
  g.add(cyl(1.2, 1.8, 9, p.marble, 8, 0, 0, 0));
  g.add(beaconMesh(p, 60, 4));
  return { group: g, top: 40, size: 1400 };
}

function station(p: Palette): Built {
  const g = new THREE.Group();
  g.add(box(320, 22, 90, p.marble));
  for (let i = -3; i <= 3; i++) g.add(dome(14, p.cream, i * 44, 22, 0, 0.4));
  g.add(box(500, 1.2, 40, p.asphalt, 0, 0, 70));
  return { group: g, top: 30, size: 1500 };
}

function airport(p: Palette, big: boolean): Built {
  const s = big ? 4 : 1;
  const g = new THREE.Group();
  g.add(box(3600 * s * 0.3 + 3000, 1.5, 60 * s, p.asphalt, 0, 0, 0));
  g.add(box(600 * s, 22 * s, 120 * s, p.marble, 0, 0, 260 * s));
  g.rotation.y = 0.3;
  return { group: g, top: 30 * s, size: big ? 60000 : 6000 };
}

function museum(p: Palette): Built {
  const g = new THREE.Group();
  g.add(box(70, 14, 45, p.stone));
  for (let i = -2; i <= 2; i++) g.add(box(8, 10, 2, p.cream, i * 13, 0, 23));
  return { group: g, top: 20, size: 260 };
}

function beaconMesh(p: Palette, h: number, r: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r, h, 12, 1, true).translate(0, h / 2, 0), p.beacon);
  m.renderOrder = 2;
  return m;
}

function beacon(p: Palette, h = 60, r = 5): Built {
  const g = new THREE.Group();
  g.add(beaconMesh(p, h, r));
  return { group: g, top: h, size: h * 8 };
}

/** A whole city seen from the Hijaz overview: a lit cluster. */
function cityCluster(p: Palette, seed: number): Built {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const n = 260;
  const inst = new THREE.InstancedMesh(geo, p.cream, n);
  const m4 = new THREE.Matrix4();
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.pow(rnd(), 0.6) * 7000;
    const h = 300 + (1 - r / 7000) * 1600 * rnd();
    m4.makeScale(320, h, 320).setPosition(Math.cos(a) * r, 0, Math.sin(a) * r);
    inst.setMatrixAt(i, m4);
  }
  g.add(inst);
  g.add(beaconMesh(p, 9000, 900));
  return { group: g, top: 9000, size: 90000 };
}

function miqatRing(p: Palette): Built {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(9000, 260, 6, 64).rotateX(Math.PI / 2), p.gold);
  ring.position.y = 400;
  g.add(ring);
  g.add(beaconMesh(p, 6000, 500));
  return { group: g, top: 6000, size: 90000 };
}

/** Builds the model named by a place, or null for "none". */
export function buildModel(
  key: string,
  p: Palette,
  ctx: { ground: (x: number, z: number) => number; region: boolean; nabawiOffset?: THREE.Vector2; greenDome?: THREE.Vector2; osm?: boolean },
): Built | null {
  if (ctx.osm) {
    // The real buildings come from OpenStreetMap; keep only what it lacks.
    if (key === "kaaba") return kaaba(p, false);
    if (key === "haram" || key === "clocktower" || key === "nabawi" || key === "gate" || key === "cemetery" || key === "quba" || key === "qiblatain" || key === "mosque" || key === "smallmosque" || key === "museum" || key === "station")
      return beacon(p, 0.1, 0.1);
  }
  switch (key) {
    case "haram":
      return haram(p);
    case "kaaba":
      return kaaba(p);
    case "clocktower":
      return clockTower(p);
    case "nabawi":
      return nabawi(p, ctx.nabawiOffset ?? new THREE.Vector2(0, 0), ctx.greenDome ?? new THREE.Vector2(71, 122));
    case "quba":
      return quba(p);
    case "qiblatain":
      return qiblatain(p);
    case "mosque":
      return mosque(p);
    case "smallmosque":
      return smallMosque(p);
    case "gate":
      return gate(p);
    case "cemetery":
      return cemetery(p, 420, 360);
    case "tents":
      return tents(p, ctx.ground);
    case "bridge":
      return bridge(p);
    case "rahmah":
      return rahmah(p);
    case "station":
      return ctx.region ? beacon(p, 4000, 400) : station(p);
    case "airport":
      return airport(p, ctx.region);
    case "museum":
      return museum(p);
    case "summit":
      return beacon(p, 90, 7);
    case "beacon":
      return beacon(p, 45, 3);
    case "city":
      return cityCluster(p, 7);
    case "miqat":
      return miqatRing(p);
    case "none":
      return null;
  }
  return beacon(p);
}
