// Rihla in the scene: a glowing orb with eyes that flies to what it talks
// about, travels along the routes it draws, circles the areas it rings and
// points at places with a beam. Its size follows the camera distance, so it
// reads the same at street level and over the whole Hijaz.
import * as THREE from "three/webgpu";
import { orbMaterial, type Shared } from "./materials";

function haloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,240,200,0.95)");
  grad.addColorStop(0.25, "rgba(233,211,166,0.55)");
  grad.addColorStop(0.6, "rgba(43,212,164,0.18)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type Travel = { curve: THREE.Curve<THREE.Vector3>; t: number; dur: number; onProgress?: (p: number) => void; done: () => void; ease: boolean };

export class CompanionOrb {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3();
  private readonly body = new THREE.Group();
  private readonly core: THREE.Mesh;
  private readonly coreMat: THREE.MeshBasicNodeMaterial;
  private readonly think: { value: number };
  private readonly halo: THREE.Sprite;
  private readonly eyes: THREE.Mesh[] = [];
  private readonly ring: THREE.Mesh;
  private readonly trail: THREE.Line;
  private readonly trailPts: THREE.Vector3[] = [];
  private readonly beam: THREE.Line;
  private beamTarget: THREE.Vector3 | null = null;
  private travel: Travel | null = null;
  private home = new THREE.Vector3();
  private time = 0;
  private blink = 0;
  private scale = 1;
  thinking = false;

  constructor(u: Shared) {
    const orb = orbMaterial(u);
    this.coreMat = orb.material;
    this.think = orb.think;
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.coreMat);
    this.body.add(this.core);
    const eyeMat = new THREE.MeshBasicMaterial({ color: "#10201b" });
    for (const x of [-0.3, 0.3]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), eyeMat);
      e.scale.set(1, 1.5, 0.5);
      e.position.set(x, 0.12, 0.93);
      this.eyes.push(e);
      this.body.add(e);
    }
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.scale.setScalar(5.5);
    this.body.add(this.halo);
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.05, 6, 48),
      new THREE.MeshBasicMaterial({ color: "#2bd4a4", transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.ring.visible = false;
    this.body.add(this.ring);
    this.group.add(this.body);

    const tg = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, () => new THREE.Vector3()));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: "#ffe2a0", transparent: true, opacity: 0.55, depthWrite: false }));
    this.trail.frustumCulled = false;
    this.group.add(this.trail);
    const bg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.beam = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: "#ffd27a", transparent: true, opacity: 0.85, depthWrite: false }));
    this.beam.frustumCulled = false;
    this.beam.visible = false;
    this.group.add(this.beam);
    this.group.renderOrder = 10;
  }

  /** Jumps the orb (city change). */
  place(p: THREE.Vector3) {
    this.position.copy(p);
    this.trailPts.length = 0;
    this.travel?.done();
    this.travel = null;
  }

  /** Where the orb rests when it isn't going anywhere. */
  setHome(p: THREE.Vector3) {
    this.home.copy(p);
  }

  /** Flies along `points` (or from here to a single point, in an arc). */
  go(points: THREE.Vector3[], seconds: number, onProgress?: (p: number) => void, ease = true): Promise<void> {
    this.travel?.done();
    const pts = points.length === 1 ? this.arcTo(points[0]!) : [this.position.clone(), ...points];
    const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, "centripetal") : new THREE.LineCurve3(pts[0]!, pts[1]!);
    return new Promise((done) => {
      this.travel = { curve, t: 0, dur: Math.max(0.3, seconds), onProgress, done, ease };
    });
  }

  private arcTo(to: THREE.Vector3): THREE.Vector3[] {
    const from = this.position.clone();
    const mid = from.clone().lerp(to, 0.5);
    mid.y += from.distanceTo(to) * 0.25;
    return [from, mid, to];
  }

  /** Points a beam at a world position (null hides it). */
  pointAt(p: THREE.Vector3 | null) {
    this.beamTarget = p ? p.clone() : null;
  }

  isTravelling() {
    return this.travel !== null;
  }

  update(dt: number, camera: THREE.PerspectiveCamera) {
    this.time += dt;
    const think = this.think;
    think.value += ((this.thinking ? 1 : 0) - think.value) * Math.min(1, dt * 3);
    this.ring.visible = think.value > 0.05;
    this.ring.rotation.x = this.time * 2.2;
    this.ring.rotation.y = this.time * 1.3;

    if (this.travel) {
      const tr = this.travel;
      tr.t = Math.min(1, tr.t + dt / tr.dur);
      const k = tr.ease ? easeInOut(tr.t) : tr.t;
      tr.curve.getPointAt(k, this.position);
      tr.onProgress?.(k);
      if (tr.t >= 1) {
        this.travel = null;
        tr.done();
      }
    } else {
      // Drift toward home with a gentle bob.
      this.position.lerp(this.home, Math.min(1, dt * 1.8));
    }
    const dist = camera.position.distanceTo(this.position);
    this.scale = Math.max(0.6, dist * 0.022);
    this.body.position.copy(this.position);
    this.body.position.y += Math.sin(this.time * 2) * this.scale * 0.25;
    this.body.scale.setScalar(this.scale);
    this.body.quaternion.copy(camera.quaternion);

    // Blink every few seconds.
    this.blink -= dt;
    const closed = this.blink < 0.12 && this.blink > 0;
    if (this.blink <= 0) this.blink = 2.5 + Math.random() * 3;
    for (const e of this.eyes) e.scale.y = closed ? 0.15 : 1.5;

    // Trail of recent positions.
    this.trailPts.unshift(this.body.position.clone());
    if (this.trailPts.length > 40) this.trailPts.pop();
    const tp = this.trail.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 40; i++) {
      const p = this.trailPts[Math.min(i, this.trailPts.length - 1)] ?? this.body.position;
      tp.setXYZ(i, p.x, p.y, p.z);
    }
    tp.needsUpdate = true;

    if (this.beamTarget) {
      const bp = this.beam.geometry.attributes.position as THREE.BufferAttribute;
      bp.setXYZ(0, this.body.position.x, this.body.position.y, this.body.position.z);
      bp.setXYZ(1, this.beamTarget.x, this.beamTarget.y, this.beamTarget.z);
      bp.needsUpdate = true;
      this.beam.visible = true;
    } else {
      this.beam.visible = false;
    }
  }

  /** The orb's world position including the bob (for the speech bubble). */
  get shownPosition(): THREE.Vector3 {
    return this.body.position;
  }

  get size(): number {
    return this.scale;
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
