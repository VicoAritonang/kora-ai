// The walk at Mount Uhud: a Gaussian splat reconstructed from a real
// recording, with the camera on the recorder's own path (COLMAP poses,
// smoothed). The traveller steps forward and back, looks around within what
// was recorded (±35° / ±15°) and can step aside up to 1.5 m. Loaded only
// when opened: it brings its own WebGPU renderer (WebGL2 fallback).
// Adapted from the "Perjalanan ke Madinah" proof of concept (walk/splat.ts),
// without the 4K video, which is too heavy for a customer web page.
import * as THREE from "three/webgpu";
import { GaussianSplatRenderer, SogStreamScheduler } from "gaussian-splat-lite";
import type { ExploreHotspot, ExploreWalk } from "@/lib/api/client";

type PathFile = {
  fovY: number;
  aspect?: number;
  metersPerUnit: number;
  up: [number, number, number];
  poses: { t: number; p: [number, number, number]; q: [number, number, number, number] }[];
};

export type WalkFrame = {
  status: "loading" | "ready" | "error";
  backend: string;
  time: number;
  start: number;
  end: number;
  auto: boolean;
  ended: boolean;
  spots: { id: string; x: number; y: number }[];
};

export type WalkHandle = {
  setInput: (dir: number) => void;
  toggleAuto: () => void;
  dispose: () => void;
};

const YAW_MAX = THREE.MathUtils.degToRad(35);
const PITCH_MAX = THREE.MathUtils.degToRad(15);
const STRAFE_MAX = 1.5;

export async function createWalk(host: HTMLElement, walk: ExploreWalk, onFrame: (f: WalkFrame) => void): Promise<WalkHandle> {
  const renderer = new THREE.WebGPURenderer({ antialias: false });
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
  renderer.domElement.className = "absolute inset-0 h-full w-full touch-none";
  host.appendChild(renderer.domElement);
  const backend = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "WebGPU" : "WebGL2";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#c9b9a0");
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 3000);
  const world = new THREE.Group();
  scene.add(world);

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  let status: WalkFrame["status"] = "loading";
  let path: PathFile | null = null;
  let splatRenderer: GaussianSplatRenderer | null = null;
  let streaming: SogStreamScheduler | null = null;
  let disposed = false;
  let time = 0;
  let input = 0;
  let wheel = 0;
  let auto = false;
  let fast = false;
  let lookX = 0;
  let lookY = 0;
  let strafe = 0;
  let strafeIn = 0;
  const up = new THREE.Vector3(0, 1, 0);

  (async () => {
    try {
      const res = await fetch(walk.path);
      if (!res.ok) throw new Error(`path ${res.status}`);
      const p = (await res.json()) as PathFile;
      world.scale.setScalar(p.metersPerUnit);
      splatRenderer = new GaussianSplatRenderer({ renderer });
      scene.add(splatRenderer);
      streaming = new SogStreamScheduler({ splatBudget: 1_200_000, maxSh: walk.sh });
      world.add(streaming.group);
      streaming.setCamera(camera);
      await streaming.addSource({ url: walk.splat });
      if (disposed) return;
      path = p;
      up.fromArray(p.up).normalize();
      time = Math.max(0, p.poses[0]!.t);
      status = "ready";
    } catch (e) {
      console.error("walk: splat failed to load", e);
      status = "error";
    }
  })();

  // ---- input
  const keys = new Set<string>();
  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
    const k = e.key.toLowerCase();
    if (down && k === " ") {
      e.preventDefault();
      auto = !auto;
      return;
    }
    if (["w", "s", "a", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) {
      if (k.startsWith("arrow")) e.preventDefault();
      if (down) keys.add(k);
      else keys.delete(k);
    }
  };
  const kd = (e: KeyboardEvent) => onKey(e, true);
  const ku = (e: KeyboardEvent) => onKey(e, false);
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    wheel = THREE.MathUtils.clamp(wheel - e.deltaY * 0.004, -3, 3);
  };
  let drag: { x: number; y: number; lx: number; ly: number } | null = null;
  const pd = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, lx: lookX, ly: lookY };
    renderer.domElement.setPointerCapture(e.pointerId);
  };
  const pm = (e: PointerEvent) => {
    if (!drag) return;
    lookX = THREE.MathUtils.clamp(drag.lx + ((e.clientX - drag.x) / host.clientWidth) * 2.2, -1, 1);
    lookY = THREE.MathUtils.clamp(drag.ly - ((e.clientY - drag.y) / host.clientHeight) * 2.2, -1, 1);
  };
  const pu = () => (drag = null);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
  renderer.domElement.addEventListener("pointerdown", pd);
  renderer.domElement.addEventListener("pointermove", pm);
  renderer.domElement.addEventListener("pointerup", pu);

  // ---- per frame
  const a = new THREE.Quaternion();
  const b = new THREE.Quaternion();
  const yaw = new THREE.Quaternion();
  const pitch = new THREE.Quaternion();
  const right = new THREE.Vector3();
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  const base = new THREE.Vector3();
  const v = new THREE.Vector3();
  const timer = new THREE.Timer();
  let lastEmit = 0;

  const pose = () => {
    const poses = path!.poses;
    let i = 0;
    while (i < poses.length - 2 && poses[i + 1]!.t < time) i++;
    const p0 = poses[i]!;
    const p1 = poses[i + 1]!;
    const f = THREE.MathUtils.clamp((time - p0.t) / (p1.t - p0.t || 1), 0, 1);
    a.fromArray(p0.q).slerp(b.fromArray(p1.q), f);
    base.copy(pa.fromArray(p0.p)).lerp(pb.fromArray(p1.p), f).multiplyScalar(path!.metersPerUnit);
  };

  /** A hotspot's frame position → a world point along that ray → screen. */
  const spotScreen = (h: ExploreHotspot): { x: number; y: number } | null => {
    const k = h.keys;
    if (!k.length || time < k[0]!.t || time > k[k.length - 1]!.t) return null;
    let i = 0;
    while (i < k.length - 2 && k[i + 1]!.t < time) i++;
    const k0 = k[i]!;
    const k1 = k[Math.min(i + 1, k.length - 1)]!;
    const f = k1.t > k0.t ? (time - k0.t) / (k1.t - k0.t) : 0;
    const fx = k0.x + (k1.x - k0.x) * f;
    const fy = k0.y + (k1.y - k0.y) * f;
    const th = Math.tan(THREE.MathUtils.degToRad(path!.fovY) / 2);
    v.set((fx * 2 - 1) * th * (path!.aspect ?? 16 / 9), -(fy * 2 - 1) * th, -1).normalize().applyQuaternion(a).multiplyScalar(30).add(base);
    v.project(camera);
    if (v.z > 1 || v.z < -1) return null;
    const x = v.x * 0.5 + 0.5;
    const y = -v.y * 0.5 + 0.5;
    return x < 0.03 || x > 0.97 || y < 0.06 || y > 0.94 ? null : { x, y };
  };

  renderer.setAnimationLoop((now) => {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.1);
    let spots: WalkFrame["spots"] = [];
    let ended = false;
    if (status === "ready" && path) {
      streaming?.update();
      const k = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
      fast = keys.has("shift");
      const dir = input || k || wheel || (auto ? 1 : 0);
      wheel *= Math.pow(0.08, dt);
      if (Math.abs(wheel) < 0.02) wheel = 0;
      const start = Math.max(0, path.poses[0]!.t);
      const end = path.poses[path.poses.length - 1]!.t;
      time = THREE.MathUtils.clamp(time + dir * dt * (fast ? 2 : 1), start, end);
      ended = time >= end - 0.05;
      if (ended) auto = false;
      strafeIn = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
      strafe = THREE.MathUtils.clamp(strafe + strafeIn * dt * 1.2, -STRAFE_MAX, STRAFE_MAX);
      if (!drag) {
        lookX *= Math.pow(0.6, dt);
        lookY *= Math.pow(0.5, dt);
      }
      pose();
      yaw.setFromAxisAngle(up, -lookX * YAW_MAX);
      pitch.setFromAxisAngle(right.set(1, 0, 0), lookY * PITCH_MAX);
      camera.quaternion.copy(yaw).multiply(a).multiply(pitch);
      right.set(1, 0, 0).applyQuaternion(a);
      camera.position.copy(base).addScaledVector(right, strafe);
      if (Math.abs(camera.fov - path.fovY) > 0.01) {
        camera.fov = path.fovY;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      for (const h of walk.hotspots) {
        const s = spotScreen(h);
        if (s) spots.push({ id: h.id, ...s });
      }
    } else spots = [];
    renderer.render(scene, camera);
    if (now - lastEmit > 50) {
      lastEmit = now;
      const start = path ? Math.max(0, path.poses[0]!.t) : 0;
      const end = path ? path.poses[path.poses.length - 1]!.t : 0;
      onFrame({ status, backend, time, start, end, auto, ended, spots });
    }
  });

  return {
    setInput: (d) => (input = d),
    toggleAuto: () => (auto = !auto),
    dispose: () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      renderer.domElement.removeEventListener("wheel", onWheel);
      streaming?.dispose();
      splatRenderer?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
