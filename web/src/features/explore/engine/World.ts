// The 3D explorer's world, rendered with WebGPU (WebGL2 fallback): real
// Makkah and Madinah from OpenStreetMap on real elevation, the Hijaz
// overview, a map-style camera, and the companion orb that flies, draws and
// points. The React HUD drives it through the public methods; every number
// it shows comes from the API.
import * as THREE from "three/webgpu";
import { pass } from "three/tsl";
import { bloom } from "three/examples/jsm/tsl/display/BloomNode.js";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import type { ExploreAction, ExploreCity, ExploreHotel, ExplorePlace, ExplorePoi, ExploreProfile } from "@/lib/api/client";
import { buildCity, type BuildingInfo, type CityGeo, type CityModel } from "./city";
import { CompanionOrb } from "./companion3d";
import { DEM } from "./dem";
import { routeMaterial, sharedUniforms, terrainMaterial, type Shared } from "./materials";
import { buildModel, NIGHT_GLOW, palette, type Built, type Palette } from "./models";
import { Sky, type TimeOfDay } from "./sky";
import { drape, ribbon, Terrain } from "./terrain";
import { buildNabawi, type NabawiModel } from "./nabawi";
import { nabawiSite, type NabawiSite } from "./nabawi/site";

export type Zoom = "wide" | "close" | "street";
export type WorldCallbacks = { onSelect: (id: string | null) => void; onReady?: () => void };

type Label = { id: string; el: HTMLButtonElement; anchor: THREE.Vector3; rank: number; kind: string; maxDist: number; w: number };
type Landmark = { place: ExplorePlace; built: Built | null; anchor: THREE.Vector3; base: THREE.Vector3 };
type Spot = { id: string; kind: string; name: string; anchor: THREE.Vector3; sub?: string; stars?: number };
type View = { target: THREE.Vector3; dist: number; phi: number; theta: number };
type Tween = { t: number; dur: number; from: View; to: View; done: () => void };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const MODE_COLOR: Record<string, string> = { walk: "#ffd27a", car: "#2bd4a4", train: "#f3f7ff" };
const PIN: Record<string, string> = {
  hotel: "#ffd27a", restaurant: "#ff8a4c", fast_food: "#ff5a4c", cafe: "#c98a5a", food_court: "#ff8a4c", park: "#6ccf6a",
  attraction: "#b48cff", mall: "#6aa8ff", mosque: "#2bd4a4",
};
const CITY_FILE: Record<string, string> = { MAK: "mak", MED: "med", HJZ: "hjz" };

export class World {
  readonly renderer: THREE.WebGPURenderer;
  readonly backend: string;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 1, 100000);
  private readonly controls: MapControls;
  private readonly u: Shared = sharedUniforms();
  private readonly pal: Palette = palette();
  private readonly orb: CompanionOrb;
  private pipeline: THREE.RenderPipeline | null = null;
  private bloomStrength: { value: number } | null = null;
  private sky: Sky | null = null;
  private profile: ExploreProfile | null = null;
  private locale = "en";
  private city: ExploreCity | null = null;
  private terrain: Terrain | null = null;
  private model: CityModel | null = null;
  private cityGroup = new THREE.Group();
  private overlay = new THREE.Group();
  private landmarks = new Map<string, Landmark>();
  private spots: Spot[] = [];
  private spotIndex = new Map<string, number>();
  private pins: THREE.InstancedMesh | null = null;
  private hot = new Set<string>();
  private labels: Label[] = [];
  private pool: HTMLButtonElement[] = [];
  private selected: string | null = null;
  private selRing: THREE.Mesh;
  private tween: Tween | null = null;
  private radiusAnim: { to: number; t: number } | null = null;
  private routeProgress: { value: number } | null = null;
  private time = 0;
  private last = performance.now();
  private running = true;
  private ro: ResizeObserver;
  private showPois = true;
  private showLabels = true;
  private down: { x: number; y: number } | null = null;
  private readonly ray = new THREE.Raycaster();
  private buildToken = 0;
  private nabawi: NabawiModel | null = null;
  private site: NabawiSite | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envTarget: THREE.RenderTarget | null = null;
  private envDirty = true;
  private envBusy = false;

  private constructor(
    private readonly host: HTMLElement,
    private readonly labelLayer: HTMLElement,
    private readonly cb: WorldCallbacks,
    renderer: THREE.WebGPURenderer,
  ) {
    this.renderer = renderer;
    this.backend = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "WebGPU" : "WebGL2";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Sun shadows, fitted to the view each frame (see fitShadow).
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.className = "absolute inset-0 h-full w-full touch-none";
    host.appendChild(renderer.domElement);
    this.orb = new CompanionOrb(this.u);

    this.controls = new MapControls(this.camera, renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = 1.42;
    this.controls.zoomToCursor = true;
    this.controls.screenSpacePanning = false;

    this.scene.add(this.cityGroup, this.overlay, this.orb.group);
    this.selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicNodeMaterial({ color: "#ffd27a", transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.selRing.visible = false;
    this.selRing.renderOrder = 5;
    this.scene.add(this.selRing);

    // Bloom lifts the lights at dusk and night: windows, lit marble, the ring.
    try {
      const scenePass = pass(this.scene, this.camera);
      const color = scenePass.getTextureNode("output");
      const b = bloom(color, 0.0, 0.45, 0.82);
      this.bloomStrength = b.strength as unknown as { value: number };
      this.pipeline = new THREE.RenderPipeline(renderer, color.add(b));
    } catch {
      this.pipeline = null;
    }

    const el = renderer.domElement;
    el.addEventListener("pointerdown", this.onDown);
    el.addEventListener("pointerup", this.onUp);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    renderer.setAnimationLoop(this.loop);
  }

  static async create(host: HTMLElement, labelLayer: HTMLElement, cb: WorldCallbacks): Promise<World> {
    const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: "high-performance" });
    await renderer.init();
    return new World(host, labelLayer, cb, renderer);
  }

  // ------------------------------------------------------------ setup ----

  setProfile(p: ExploreProfile, locale: string) {
    this.profile = p;
    this.locale = locale;
  }

  setLocale(locale: string) {
    this.locale = locale;
    for (const l of this.labels) {
      const name = this.nameOf(l.id);
      const span = l.el.querySelector(".xl-name");
      if (span && name) span.textContent = name;
      l.w = (name?.length ?? 8) * 7 + 30;
    }
  }

  private nameOf(id: string): string | undefined {
    const lm = this.landmarks.get(id);
    if (lm) return this.locale === "id" ? lm.place.name.id : lm.place.name.en;
    const s = this.spotIndex.get(id);
    return s !== undefined ? this.spots[s]!.name : undefined;
  }

  /** Builds a city scene from its real-world data. */
  async setCity(id: string, time: TimeOfDay) {
    const p = this.profile;
    const city = p?.cities.find((c) => c.id === id);
    if (!p || !city) return;
    const token = ++this.buildToken;
    const geo = (await fetch(`/explore/osm/${CITY_FILE[id]}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)) as CityGeo | null;
    const dem = geo?.terrain ? await DEM.load(geo.terrain) : null;
    if (token !== this.buildToken) return;
    this.clearCity();
    this.city = city;
    const region = city.id === "HJZ";
    const t = new Terrain(city, dem);
    this.terrain = t;
    const places = p.places.filter((x) => x.city === city.id);
    const osm = !!geo && geo.buildings.length > 0;

    // Madinah: the Prophet's Mosque is drawn by its own module on a level
    // precinct; the generic city skips what it replaces.
    this.site = null;
    if (osm && geo && city.id === "MED") {
      const mp = places.find((x) => x.id === city.mosque);
      const site = mp ? nabawiSite(geo, t, t.frame.xz(mp.lat, mp.lon)) : null;
      if (site) {
        const pz = site.plaza;
        t.flatten({ x0: pz.x0 - 30, x1: pz.x1 + 30, z0: pz.z0 - 30, z1: pz.z1 + 30, y: site.y - 0.3, blend: 140 });
        this.site = site;
      }
    }
    const terrainMesh = t.mesh(terrainMaterial(this.u), region ? 240 : 440);
    terrainMesh.receiveShadow = true;
    this.cityGroup.add(terrainMesh);
    if (city.coast?.length) {
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(city.extent * 2.4, city.extent * 2.4).rotateX(-Math.PI / 2),
        new THREE.MeshStandardNodeMaterial({ color: "#1f6f86", roughness: 0.25, metalness: 0.1 }),
      );
      sea.position.y = -20 * t.relief;
      this.cityGroup.add(sea);
    }
    if (osm && geo) {
      const st = this.site;
      const inPlaza = (pts: [number, number][]) =>
        !!st && pts.every(([x, z]) => x > st.plaza.x0 && x < st.plaza.x1 && z > st.plaza.z0 && z < st.plaza.z1);
      this.model = buildCity(geo, t, this.u, st ? { building: (i) => st.skip.has(i), road: inPlaza, area: inPlaza } : {});
      this.model.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.receiveShadow = true;
        m.castShadow = m.name !== "roads" && !(m.material as THREE.Material).polygonOffset;
      });
      this.cityGroup.add(this.model.group);
    }
    if (this.site) {
      this.nabawi = buildNabawi(this.site, this.u);
      this.cityGroup.add(this.nabawi.group);
    }
    // The Haramain railway (and, in the overview, the main roads).
    for (const r of city.roads) {
      if (r.kind === "ring" || (osm && r.kind !== "rail")) continue;
      const pts = (r.points ?? []).map((q) => t.frame.xz(q[0]!, q[1]!));
      if (pts.length < 2) continue;
      const w = region ? (r.kind === "rail" ? 1400 : 700) : 10;
      const mat = new THREE.MeshStandardNodeMaterial({ color: region ? "#ffd27a" : "#4a4f55", emissive: new THREE.Color(region ? "#c9a24a" : "#000000") });
      this.cityGroup.add(new THREE.Mesh(ribbon(drape(t, pts, region ? 2000 : 20, region ? 120 : 1.5), w), mat));
    }

    // Landmarks: real buildings come from OSM; models fill what it lacks.
    for (const pl of places) {
      const [x, z] = t.frame.xz(pl.lat, pl.lon);
      const ground = t.surface(x, z);
      const built = buildModel(pl.model, this.pal, { ground: (a, b) => t.surface(x + a, z + b) - ground, region, osm: osm && this.inOsm(geo!, x, z) });
      if (built) {
        built.group.position.set(x, ground, z);
        built.group.traverse((o) => (o.userData.id = pl.id));
        this.cityGroup.add(built.group);
      }
      const top = Math.max(built?.top ?? 20, osm && pl.height ? pl.height : 0);
      this.landmarks.set(pl.id, { place: pl, built, base: new THREE.Vector3(x, ground, z), anchor: new THREE.Vector3(x, ground + top, z) });
    }
    // The Green Dome's label sits on the dome itself.
    const gdl = this.landmarks.get("green-dome");
    if (gdl && this.nabawi && this.site) {
      if (gdl.built) this.cityGroup.remove(gdl.built.group);
      // An empty stand-in: its size frames the camera and the selection
      // ring, which lies on the roof around the dome.
      gdl.built = { group: new THREE.Group(), top: this.nabawi.greenDomeTop.y - this.site.y, size: 80 };
      gdl.anchor.copy(this.nabawi.greenDomeTop);
      gdl.base.set(this.site.greenDome[0], this.site.y + this.site.roof, this.site.greenDome[1]);
    }

    this.buildSpots(city.id, t);
    this.buildLabels(places);

    this.sky = new Sky(1);
    this.scene.add(this.sky.dome, this.sky.stars, this.sky.sun, this.sky.sun.target, this.sky.hemi);
    const sun = this.sky.sun;
    sun.castShadow = !region;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.6;
    this.envDirty = true;
    this.scene.fog = new THREE.Fog("#e8dfcd", city.extent, city.extent * 3);
    this.sky.set(time, true);

    const centre = places.find((x) => x.id === city.mosque);
    const [cx, cz] = centre ? t.frame.xz(centre.lat, centre.lon) : [0, 0];
    const d0 = region ? city.extent * 1.5 : 2600;
    this.controls.minDistance = region ? 8000 : 40;
    this.controls.maxDistance = city.extent * 2.6;
    const target = new THREE.Vector3(cx, t.surface(cx, cz), cz);
    this.setView(target, d0, 1.08, 0.35);
    this.orb.place(target.clone().add(new THREE.Vector3(d0 * 0.2, d0 * 0.25, 0)));
    this.cb.onReady?.();
  }

  private inOsm(geo: CityGeo, x: number, z: number) {
    // The OSM extract covers about 3 km around the main mosque.
    return Math.abs(x) < 3200 && Math.abs(z) < 4800 && geo.buildings.length > 0;
  }

  /** Real hotels and places: pins and their labels. */
  private buildSpots(cityId: string, t: Terrain) {
    const p = this.profile!;
    this.spots = [];
    this.spotIndex.clear();
    const anchor = (id: string, lat: number, lon: number) => {
      const a = this.model?.poiAnchor.get(id);
      if (a) return a.clone();
      const [x, z] = t.frame.xz(lat, lon);
      return new THREE.Vector3(x, t.surface(x, z) + 10, z);
    };
    for (const h of p.hotels.filter((x: ExploreHotel) => x.city === cityId)) {
      this.spots.push({ id: h.id, kind: "hotel", name: h.name, anchor: anchor(h.id, h.lat, h.lon), sub: h.stars ? `★${h.stars}` : undefined, stars: h.stars });
    }
    for (const x of (p.pois ?? []).filter((q: ExplorePoi) => q.city === cityId && q.kind !== "mosque")) {
      const name = x.name.en || x.name.ar || (x.kind === "park" ? (this.locale === "id" ? "Taman" : "Park") : x.kind);
      this.spots.push({ id: x.id, kind: x.kind, name, anchor: anchor(x.id, x.lat, x.lon), sub: x.price ? `SAR ${x.price[0]}–${x.price[1]}` : undefined });
    }
    this.spots.forEach((s, i) => this.spotIndex.set(s.id, i));
    if (!this.spots.length) return;
    const pins = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicNodeMaterial({ color: "#ffffff" }), this.spots.length);
    const c = new THREE.Color();
    this.spots.forEach((s, i) => pins.setColorAt(i, c.set(PIN[s.kind] ?? "#ffffff")));
    pins.frustumCulled = false;
    this.pins = pins;
    this.cityGroup.add(pins);
  }

  private updatePins() {
    const pins = this.pins;
    if (!pins) return;
    const m4 = new THREE.Matrix4();
    const target = this.controls.target;
    const camDist = this.camera.position.distanceTo(target);
    const reach = Math.max(800, camDist * 0.75);
    const anyHot = this.hot.size > 0;
    this.spots.forEach((s, i) => {
      const hot = this.hot.has(s.id) || this.selected === s.id;
      const far = s.anchor.distanceTo(target) > reach;
      const show = this.showPois && (hot || (!far && (!anyHot || camDist < 900)));
      const d = this.camera.position.distanceTo(s.anchor);
      const sc = show ? Math.max(2.5, d * 0.0075) * (hot ? 1.7 : 1) : 0;
      pins.setMatrixAt(i, m4.makeScale(sc * 0.7, sc * 1.15, sc * 0.7).setPosition(s.anchor.x, s.anchor.y + sc * 1.4, s.anchor.z));
    });
    pins.instanceMatrix.needsUpdate = true;
  }

  private buildLabels(places: ExplorePlace[]) {
    this.labelLayer.replaceChildren();
    this.labels = [];
    this.pool = [];
    const city = this.city!;
    const region = city.id === "HJZ";
    for (const pl of places) {
      const lm = this.landmarks.get(pl.id)!;
      const main = pl.id === city.mosque;
      const el = this.labelEl(pl.id, this.locale === "id" ? pl.name.id : pl.name.en, pl.kind, main || pl.kind === "city" ? pl.arabic : undefined);
      this.labels.push({
        id: pl.id, el, anchor: lm.anchor, rank: main || pl.kind === "city" ? 0 : pl.kind === "gate" ? 3 : 1, kind: pl.kind,
        maxDist: region ? Infinity : pl.kind === "gate" ? 2200 : pl.model === "none" ? 1600 : Infinity, w: pl.name.en.length * 7 + 30,
      });
    }
    // A pool of labels for the nearest real places (there are thousands).
    for (let i = 0; i < 48; i++) {
      const el = this.labelEl("", "", "hotel");
      this.pool.push(el);
    }
  }

  private labelEl(id: string, name: string, kind: string, sub?: string) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `xl xl-${kind}`;
    el.innerHTML = `<span class="xl-dot"></span><span class="xl-name"></span><span class="xl-sub"></span>`;
    el.querySelector(".xl-name")!.textContent = name;
    el.querySelector(".xl-sub")!.textContent = sub ?? "";
    el.style.display = "none";
    el.dataset.id = id;
    el.onclick = (e) => {
      e.stopPropagation();
      if (el.dataset.id) this.cb.onSelect(el.dataset.id);
    };
    this.labelLayer.appendChild(el);
    return el;
  }

  private clearCity() {
    this.model?.dispose();
    this.model = null;
    this.nabawi?.dispose();
    this.nabawi = null;
    this.cityGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.scene.remove(this.cityGroup);
    this.cityGroup = new THREE.Group();
    this.scene.add(this.cityGroup);
    this.clearOverlays();
    if (this.sky) this.scene.remove(this.sky.dome, this.sky.stars, this.sky.sun, this.sky.sun.target, this.sky.hemi);
    this.landmarks.clear();
    this.pins = null;
    this.spots = [];
    this.spotIndex.clear();
    this.hot.clear();
    this.selected = null;
    this.selRing.visible = false;
    this.tween?.done();
    this.tween = null;
  }

  // --------------------------------------------------------- controls ----

  setTime(t: TimeOfDay) {
    this.sky?.set(t);
    this.envDirty = true;
  }
  setThinking(on: boolean) {
    this.orb.thinking = on;
  }
  setLayers(o: { hotels?: boolean; labels?: boolean }) {
    if (o.hotels !== undefined) this.showPois = o.hotels;
    if (o.labels !== undefined) this.showLabels = o.labels;
  }
  pause() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }
  resume() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop(this.loop);
  }

  /** What an OSM building is (for buildings without a named place). */
  building(i: number): BuildingInfo | null {
    return this.model?.info[i] ?? null;
  }

  /** World position of a place, hotel, real place or building ("b:<index>"). */
  pointOf(id: string): { anchor: THREE.Vector3; base: THREE.Vector3; size: number } | null {
    const lm = this.landmarks.get(id);
    if (lm) return { anchor: lm.anchor, base: lm.base, size: lm.built?.size ?? (this.city?.id === "HJZ" ? 60000 : 500) };
    const s = this.spotIndex.get(id);
    if (s !== undefined) {
      const a = this.spots[s]!.anchor;
      return { anchor: a, base: new THREE.Vector3(a.x, (this.terrain?.surface(a.x, a.z) ?? a.y - 20), a.z), size: 380 };
    }
    if (id.startsWith("b:")) {
      const b = this.model?.info[Number(id.slice(2))];
      if (b) return { anchor: new THREE.Vector3(b.centre.x, b.top + 4, b.centre.z), base: new THREE.Vector3(b.centre.x, b.top - b.height, b.centre.z), size: 300 };
    }
    return null;
  }

  private spherical(): View {
    const off = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    const s = new THREE.Spherical().setFromVector3(off);
    return { target: this.controls.target.clone(), dist: s.radius, phi: s.phi, theta: s.theta };
  }

  private setView(target: THREE.Vector3, dist: number, phi: number, theta: number) {
    this.controls.target.copy(target);
    this.camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(dist, phi, theta)));
    this.camera.lookAt(target);
    this.controls.update();
  }

  /** Flies the camera (and the companion) to a place, hotel or building. */
  flyTo(id: string, zoom: Zoom = "close"): Promise<void> {
    const pt = this.pointOf(id);
    if (!pt) return Promise.resolve();
    const region = this.city?.id === "HJZ";
    const dist = region
      ? zoom === "wide" ? 140000 : 60000
      : zoom === "wide" ? Math.max(1600, pt.size * 1.8) : zoom === "street" ? 520 : Math.max(600, pt.size * 0.95);
    const target = pt.base.clone().lerp(pt.anchor, 0.3);
    const cur = this.spherical();
    const theta = cur.theta + THREE.MathUtils.degToRad(18);
    // Small sites inside a big complex (the Kaaba) are seen from higher up.
    const phi = zoom === "street" ? 1.08 : zoom === "wide" ? 1.08 : pt.size < 200 ? 0.85 : 1.1;
    this.orb.go([pt.anchor.clone().add(new THREE.Vector3(0, dist * 0.12, 0))], 2.2);
    this.orb.pointAt(pt.anchor);
    setTimeout(() => this.orb.pointAt(null), 4200);
    return this.tweenTo({ target, dist, phi, theta }, 2.4);
  }

  private tweenTo(to: View, seconds: number): Promise<void> {
    this.tween?.done();
    return new Promise((done) => {
      this.tween = { t: 0, dur: seconds, from: this.spherical(), to, done };
      this.controls.enabled = false;
    });
  }

  private frame(points: THREE.Vector3[], seconds = 1.8): Promise<void> {
    const box = new THREE.Box3().setFromPoints(points);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z, this.city?.id === "HJZ" ? 20000 : 600);
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = (span * 0.95) / Math.tan(fov / 2) / Math.min(1.3, Math.max(0.7, this.camera.aspect));
    const cur = this.spherical();
    return this.tweenTo({ target: c, dist, phi: 0.92, theta: cur.theta }, seconds);
  }

  // --------------------------------------------------------- overlays ----

  clearOverlays() {
    for (const o of [...this.overlay.children]) {
      this.overlay.remove(o);
      (o as THREE.Mesh).geometry?.dispose();
    }
    this.routeProgress = null;
    this.u.radiusOn.value = 0;
    this.radiusAnim = null;
    this.hot.clear();
    this.orb.pointAt(null);
  }

  /** Draws a route while the companion flies along it. */
  async showRoute(a: Pick<ExploreAction, "points" | "mode" | "from" | "to">): Promise<void> {
    const t = this.terrain;
    if (!t || !a.points?.length) return;
    for (const o of [...this.overlay.children]) if (o.userData.route) this.overlay.remove(o);
    const region = this.city?.id === "HJZ";
    const xz = a.points.map((p) => t.frame.xz(p[0]!, p[1]!));
    const pts = drape(t, xz, region ? 1500 : 6, region ? 300 : 3);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += pts[i]!.distanceTo(pts[i - 1]!);
    const width = region ? 1800 : THREE.MathUtils.clamp(len * 0.012, 7, 36);
    const colour = MODE_COLOR[a.mode ?? "walk"] ?? "#ffd27a";
    const { material, progress } = routeMaterial(this.u, colour, len, width * 2.2);
    const mesh = new THREE.Mesh(ribbon(pts, width), material);
    mesh.renderOrder = 4;
    mesh.userData.route = true;
    this.overlay.add(mesh);
    this.routeProgress = progress;
    for (const [p, col] of [[pts[0]!, "#ffffff"], [pts[pts.length - 1]!, colour]] as const) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(width * 1.4, width * 1.4, width * 0.4, 24), new THREE.MeshBasicNodeMaterial({ color: col }));
      m.position.copy(p);
      m.userData.route = true;
      this.overlay.add(m);
    }
    await this.frame(pts, 1.6);
    const lift = this.camera.position.distanceTo(this.controls.target) * 0.06;
    const path = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 40)) === 0).map((p) => p.clone().add(new THREE.Vector3(0, lift, 0)));
    path.push(pts[pts.length - 1]!.clone().add(new THREE.Vector3(0, lift, 0)));
    await this.orb.go([path[0]!], 0.8);
    await this.orb.go(path.slice(1), THREE.MathUtils.clamp(len / (region ? 120000 : 700), 2.2, 6), (k) => {
      if (this.routeProgress === progress) progress.value = k;
    }, false);
    progress.value = 1;
  }

  /** Rings an area on the terrain and buildings while the companion circles it. */
  async showRadius(a: Pick<ExploreAction, "center" | "radius_m" | "inside" | "ids">): Promise<void> {
    const t = this.terrain;
    if (!t || !a.center || !a.radius_m) return;
    const [x, z] = t.frame.xz(a.center.lat, a.center.lon);
    const r = a.radius_m;
    this.u.center.value.set(x, z);
    this.u.ringW.value = Math.max(6, r * 0.015);
    this.u.radiusOn.value = 1;
    this.radiusAnim = { to: r, t: 0 };
    this.hot = new Set((a.inside ?? []).map((n) => n.id));
    const y = t.surface(x, z);
    const ring = [0, 1, 2, 3].map((i) => new THREE.Vector3(x + Math.cos((i * Math.PI) / 2) * r, y, z + Math.sin((i * Math.PI) / 2) * r));
    await this.frame(ring, 1.8);
    const lift = this.camera.position.distanceTo(this.controls.target) * 0.05;
    const loop: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + Math.PI / 2;
      loop.push(new THREE.Vector3(x + Math.cos(ang) * r, y + lift, z + Math.sin(ang) * r));
    }
    await this.orb.go([loop[0]!], 0.8);
    await this.orb.go(loop.slice(1), 3.2, undefined, false);
  }

  /** Highlights hotels or places to eat and frames them. */
  markHotels(ids: string[]) {
    this.hot = new Set(ids);
    const pts = ids.map((id) => this.pointOf(id)?.anchor).filter((p): p is THREE.Vector3 => !!p);
    return pts.length ? this.frame(pts, 1.8) : Promise.resolve();
  }

  highlight(ids: string[]) {
    for (const id of ids) this.hot.add(id);
  }

  select(id: string | null) {
    this.selected = id;
    const pt = id ? this.pointOf(id) : null;
    this.selRing.visible = !!pt;
    if (pt) {
      this.selRing.position.copy(pt.base).setY(pt.base.y + 2);
      this.selRing.userData.size = Math.min(pt.size * 0.12, this.city?.id === "HJZ" ? 20000 : 120) + 18;
    }
  }

  orbScreen(): { x: number; y: number; visible: boolean; r: number } {
    const p = this.orb.shownPosition.clone().project(this.camera);
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const r = (this.orb.size / this.camera.position.distanceTo(this.orb.shownPosition)) * (h / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))));
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, visible: p.z < 1 && p.z > -1, r };
  }

  // ------------------------------------------------------------- loop ----

  private resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    if (!this.running) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.frameStep(dt);
    if (this.pipeline) this.pipeline.render();
    else this.renderer.render(this.scene, this.camera);
  };

  private frameStep(dt: number) {
    const tw = this.tween;
    if (tw) {
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = easeInOut(tw.t);
      const target = tw.from.target.clone().lerp(tw.to.target, k);
      const far = tw.from.target.distanceTo(tw.to.target);
      const bump = Math.sin(Math.PI * k) * Math.min(far * 0.6, Math.max(tw.from.dist, tw.to.dist));
      const dist = tw.from.dist + (tw.to.dist - tw.from.dist) * k + bump;
      let dTheta = tw.to.theta - tw.from.theta;
      dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
      this.setView(target, dist, tw.from.phi + (tw.to.phi - tw.from.phi) * k, tw.from.theta + dTheta * k);
      if (tw.t >= 1) {
        this.tween = null;
        this.controls.enabled = true;
        tw.done();
      }
    } else this.controls.update();
    const t = this.terrain;
    if (t) {
      const g = t.surface(this.camera.position.x, this.camera.position.z);
      if (this.camera.position.y < g + 20) this.camera.position.y = g + 20;
    }
    const d = this.camera.position.distanceTo(this.controls.target);
    const ext = this.city?.extent ?? 10000;
    this.camera.near = THREE.MathUtils.clamp(d * 0.01, 0.5, 4000);
    this.camera.far = Math.max(d * 30, ext * 5);
    this.camera.updateProjectionMatrix();
    if (this.scene.fog) {
      const f = this.scene.fog as THREE.Fog;
      f.near = d * 1.6;
      f.far = d * 1.6 + ext * 3.2;
    }
    if (this.sky) {
      const R = this.camera.far * 0.9;
      this.sky.dome.position.copy(this.camera.position);
      this.sky.dome.scale.setScalar(R);
      this.sky.stars.position.copy(this.camera.position);
      this.sky.stars.scale.setScalar(R);
      this.sky.update(dt, this.scene, ext, this.controls.target);
      this.u.night.value = this.sky.night;
      for (const k of NIGHT_GLOW) (this.pal[k] as THREE.MeshStandardMaterial).emissiveIntensity = this.sky.night * (k === "clock" ? 1.2 : 0.55);
      this.renderer.toneMappingExposure = 1.05 - this.sky.night * 0.2;
      if (this.bloomStrength) this.bloomStrength.value = 0.12 + this.sky.night * 0.55;
      this.fitShadow(d);
      this.updateEnvironment();
      this.nabawi?.update(dt, this.sky.night, this.sky.day);
    }
    this.u.time.value = this.time;
    if (this.radiusAnim) {
      const ra = this.radiusAnim;
      ra.t = Math.min(1, ra.t + dt / 1.4);
      this.u.radius.value = ra.to * easeInOut(ra.t);
      if (ra.t >= 1) this.radiusAnim = null;
    }
    for (const lm of this.landmarks.values()) lm.built?.tick?.(this.time, this.sky?.night ?? 0, this.sky?.day ?? 1);
    if (this.selRing.visible) this.selRing.scale.setScalar((this.selRing.userData.size as number) * (1 + 0.08 * Math.sin(this.time * 4)));
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    this.orb.setHome(this.controls.target.clone().addScaledVector(right, d * 0.16).add(new THREE.Vector3(0, d * 0.12, 0)));
    this.orb.update(dt, this.camera);
    this.updatePins();
    this.updateLabels();
  }

  /** Fits the sun's shadow box to what the camera sees, snapped to whole
   * shadow-map texels so edges do not crawl while the view moves. */
  private fitShadow(camDist: number) {
    const sun = this.sky?.sun;
    if (!sun || !sun.castShadow) return;
    const cam = sun.shadow.camera as THREE.OrthographicCamera;
    const half = THREE.MathUtils.clamp(camDist * 0.8, 140, 1600);
    const texel = (2 * half) / sun.shadow.mapSize.x;
    const dir = new THREE.Vector3().subVectors(sun.position, sun.target.position).normalize();
    const up = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();
    const top = new THREE.Vector3().crossVectors(dir, right).normalize();
    const c = this.controls.target.clone();
    const sr = Math.round(c.dot(right) / texel) * texel - c.dot(right);
    const st = Math.round(c.dot(top) / texel) * texel - c.dot(top);
    c.addScaledVector(right, sr).addScaledVector(top, st);
    const far = 6000;
    sun.target.position.copy(c);
    sun.position.copy(c).addScaledVector(dir, far * 0.5);
    sun.target.updateMatrixWorld();
    if (cam.right !== half || cam.far !== far) {
      cam.left = -half;
      cam.right = half;
      cam.top = half;
      cam.bottom = -half;
      cam.near = 1;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
  }

  /** Image-based light from the current sky, for reflections on marble,
   * gold and metal domes; rebuilt when the time of day has settled. */
  private updateEnvironment() {
    const sky = this.sky;
    if (!sky || !this.envDirty || this.envBusy || !sky.settled) return;
    this.envDirty = false;
    this.envBusy = true;
    this.pmrem ??= new THREE.PMREMGenerator(this.renderer);
    const envScene = sky.environmentScene();
    try {
      const rt = this.pmrem.fromScene(envScene, 0.02, 0.1, 1000);
      this.envTarget?.dispose();
      this.envTarget = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = 0.4 - sky.night * 0.28;
    } catch {
      /* no image-based light: the hemisphere light still lights the scene */
    } finally {
      this.envBusy = false;
      envScene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
  }

  private updateLabels() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const v = new THREE.Vector3();
    const placed: [number, number, number, number][] = [];
    const camDist = this.camera.position.distanceTo(this.controls.target);
    type Item = { id: string; name: string; kind: string; sub?: string; anchor: THREE.Vector3; rank: number; hot: boolean; dist: number; label?: Label };
    const items: Item[] = this.labels.map((l) => ({
      id: l.id, name: "", kind: l.kind, anchor: l.anchor, rank: l.rank, label: l,
      hot: this.hot.has(l.id) || this.selected === l.id, dist: this.camera.position.distanceTo(l.anchor),
    }));
    // Real places near the view's centre compete for the label pool.
    const reach = Math.min(1400, Math.max(500, camDist * 0.9));
    for (const s of this.spots) {
      const hot = this.hot.has(s.id) || this.selected === s.id;
      if (!this.showPois && !hot) continue;
      if (!hot && (camDist > 2600 || s.anchor.distanceTo(this.controls.target) > reach)) continue;
      // Zoomed out, named hotels with stars speak first; zoomed in, everything near.
      const rank = s.kind === "hotel" ? (camDist > 900 && !(s.stars && s.stars >= 4) ? 6 : 4) : 5;
      items.push({ id: s.id, name: s.name, kind: s.kind, sub: s.sub, anchor: s.anchor, rank, hot, dist: this.camera.position.distanceTo(s.anchor) });
    }
    items.sort((a, b) => Number(b.hot) - Number(a.hot) || a.rank - b.rank || a.dist - b.dist);
    let free = 0;
    const budget = camDist > 1800 ? 10 : camDist > 900 ? 18 : camDist > 450 ? 30 : this.pool.length;
    const shown = new Set<HTMLButtonElement>();
    for (const it of items) {
      const l = it.label;
      let show = (this.showLabels || it.hot) && (it.hot || !l || it.dist <= l.maxDist);
      if (show) {
        v.copy(it.anchor).project(this.camera);
        if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) show = false;
      }
      if (!show) continue;
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const width = l ? l.w : it.name.length * 6.5 + (it.sub ? 60 : 26);
      const box: [number, number, number, number] = [x - width / 2, y - 30, x + width / 2, y];
      if (y < 165 || y > h - 120) continue;
      if (this.selected !== it.id && placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      placed.push(box);
      let el: HTMLButtonElement;
      if (l) el = l.el;
      else {
        if (free >= budget && !it.hot) continue;
        if (free >= this.pool.length) continue;
        el = this.pool[free++]!;
        if (el.dataset.id !== it.id) {
          el.dataset.id = it.id;
          el.className = `xl xl-${it.kind === "hotel" ? "hotel" : it.kind === "park" ? "park" : "food"}`;
          el.querySelector(".xl-name")!.textContent = it.name;
          el.querySelector(".xl-sub")!.textContent = it.sub ?? "";
        }
      }
      shown.add(el);
      el.style.display = "";
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.classList.toggle("is-hot", it.hot);
      el.classList.toggle("is-sel", this.selected === it.id);
    }
    for (const l of this.labels) if (!shown.has(l.el) && l.el.style.display !== "none") l.el.style.display = "none";
    for (const el of this.pool) if (!shown.has(el) && el.style.display !== "none") el.style.display = "none";
  }

  // ----------------------------------------------------------- picking ---

  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY };
  };

  private onUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    if (this.pins) {
      const hit = this.ray.intersectObject(this.pins, false)[0];
      if (hit?.instanceId !== undefined) {
        this.cb.onSelect(this.spots[hit.instanceId]?.id ?? null);
        return;
      }
    }
    const targets = this.cityGroup.children.filter((o) => o.name !== "roads");
    for (const h of this.ray.intersectObjects(targets, true)) {
      if (h.object.name === "buildings" && h.faceIndex != null && this.model) {
        const bi = this.model.buildingAt(h.faceIndex);
        const b = this.model.info[bi];
        if (b) {
          this.cb.onSelect(b.poi ?? `b:${bi}`);
          return;
        }
      }
      const id = h.object.userData.id as string | undefined;
      if (id) {
        this.cb.onSelect(id);
        return;
      }
      if (h.object.name === "terrain") break;
    }
    this.cb.onSelect(null);
  };

  dispose() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onDown);
    el.removeEventListener("pointerup", this.onUp);
    this.clearCity();
    this.envTarget?.dispose();
    this.pmrem?.dispose();
    this.orb.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    el.remove();
    this.labelLayer.replaceChildren();
  }
}
