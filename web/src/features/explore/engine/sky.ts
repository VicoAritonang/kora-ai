// Time of day: a gradient sky dome, sun or moon light, fog and stars that
// blend between dawn, day, dusk and night. It returns how "night" and how
// "day" the scene is, for lit windows, glowing marble and umbrellas.
import * as THREE from "three/webgpu";
import { skyMaterial } from "./materials";

export type TimeOfDay = "dawn" | "day" | "dusk" | "night";

type Preset = { top: string; bottom: string; fog: string; sun: string; az: number; el: number; sunI: number; hemi: number; night: number; day: number };

const PRESETS: Record<TimeOfDay, Preset> = {
  dawn: { top: "#3d4377", bottom: "#f6c79a", fog: "#efd2b6", sun: "#ffd2a6", az: 95, el: 14, sunI: 2.1, hemi: 0.95, night: 0.35, day: 0.6 },
  day: { top: "#4b8fd1", bottom: "#ece4d2", fog: "#e8dfcd", sun: "#fff4dd", az: 140, el: 58, sunI: 2.6, hemi: 1.05, night: 0, day: 1 },
  dusk: { top: "#2b2150", bottom: "#f2a35a", fog: "#dba07c", sun: "#ffa468", az: 272, el: 10, sunI: 1.9, hemi: 0.75, night: 0.65, day: 0.15 },
  night: { top: "#020b14", bottom: "#0d2a33", fog: "#081b22", sun: "#8fb4d8", az: 210, el: 42, sunI: 0.35, hemi: 0.16, night: 1, day: 0 },
};

export class Sky {
  readonly dome: THREE.Mesh;
  readonly stars: THREE.InstancedMesh;
  private readonly starMat: THREE.MeshBasicNodeMaterial;
  readonly sun = new THREE.DirectionalLight("#ffffff", 2);
  readonly hemi = new THREE.HemisphereLight("#ffffff", "#8a6a4a", 1);
  private readonly mat: ReturnType<typeof skyMaterial>;
  private cur: Preset;
  private target: Preset;
  private k = 1;
  night = 0;
  day = 1;

  /** True once a change of time has finished blending. */
  get settled() {
    return this.k >= 1;
  }

  /** The sky alone (and the ground's colour below the horizon), for
   * rendering an environment map. */
  environmentScene(): THREE.Scene {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.mat.material));
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(400, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(this.cur.fog).lerp(new THREE.Color("#cdb898"), 0.5).multiplyScalar(1 - this.night * 0.8) }),
    );
    ground.position.y = -4;
    s.add(ground);
    return s;
  }

  constructor(radius: number) {
    this.mat = skyMaterial();
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), this.mat.material);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    const n = 1200;
    this.starMat = new THREE.MeshBasicNodeMaterial({ color: "#ffffff", transparent: true, opacity: 0, fog: false, depthWrite: false, depthTest: false });
    const stars = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), this.starMat, n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 0.9 + 0.08, Math.random() * 2 - 1).normalize().multiplyScalar(radius * 0.95);
      const s = radius * (0.0011 + Math.random() * 0.0011);
      stars.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(v));
    }
    stars.frustumCulled = false;
    this.stars = stars;
    this.cur = { ...PRESETS.day };
    this.target = PRESETS.day;
  }

  set(t: TimeOfDay, immediate = false) {
    this.target = PRESETS[t];
    if (immediate) {
      this.cur = { ...this.target };
      this.k = 1;
    } else this.k = 0;
  }

  update(dt: number, scene: THREE.Scene, sunDistance: number, center: THREE.Vector3) {
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / 1.6);
      const a = this.cur;
      const b = this.target;
      const f = this.k;
      const mix = (x: string, y: string) => "#" + new THREE.Color(x).lerp(new THREE.Color(y), f).getHexString();
      this.cur = {
        top: mix(a.top, b.top), bottom: mix(a.bottom, b.bottom), fog: mix(a.fog, b.fog), sun: mix(a.sun, b.sun),
        az: a.az + (b.az - a.az) * f, el: a.el + (b.el - a.el) * f, sunI: a.sunI + (b.sunI - a.sunI) * f,
        hemi: a.hemi + (b.hemi - a.hemi) * f, night: a.night + (b.night - a.night) * f, day: a.day + (b.day - a.day) * f,
      };
      if (this.k >= 1) this.cur = { ...b };
    }
    const p = this.cur;
    const az = THREE.MathUtils.degToRad(p.az);
    const el = THREE.MathUtils.degToRad(p.el);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    this.mat.top.value.set(p.top);
    this.mat.bottom.value.set(p.bottom);
    this.mat.sunColor.value.set(p.sun);
    this.mat.sunDir.value.copy(dir);
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunI;
    this.sun.position.copy(center).addScaledVector(dir, sunDistance);
    this.sun.target.position.copy(center);
    this.hemi.intensity = p.hemi;
    this.hemi.color.set(p.top).lerp(new THREE.Color("#ffffff"), 0.6);
    if (scene.fog) (scene.fog as THREE.Fog).color.set(p.fog);
    this.starMat.opacity = Math.min(1, Math.max(0, p.night - 0.3) * 1.2);
    this.night = p.night;
    this.day = p.day;
  }
}
