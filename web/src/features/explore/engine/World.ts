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
import { buildCityLite, LITE_SUN } from "./cityLite";
import { buildCity, gradeRoads, type BuildingInfo, type CityGeo, type CityModel, type CitySkip } from "./city";
import { CompanionOrb } from "./companion3d";
import { DEM } from "./dem";
import { focusCity, LITE_FOCUS, type Focus } from "./focus";
import { flatLiteMaterial, pathMaterial, sharedUniforms, terrainMaterial, type Shared } from "./materials";
import { buildModel, NIGHT_GLOW, palette, type Built, type Palette } from "./models";
import { RoadNet } from "./roadnet";
import { Sky, type TimeOfDay } from "./sky";
import { drape, pathGeometry, ribbon, Terrain } from "./terrain";
import { buildNabawi, type NabawiModel } from "./nabawi";
import { nabawiSite, type NabawiSite } from "./nabawi/site";
import { QUALITY, type Quality, type QualityPreset } from "./quality";

export type Zoom = "wide" | "close" | "street";
/** Stages of building a city, for the loading veil. */
export type BuildStage = "data" | "terrain" | "streets" | "buildings" | "places" | "shaders";
export type WorldCallbacks = {
  onSelect: (id: string | null) => void;
  onReady?: () => void;
  /** In "street view" pick mode, a click on the map gives its place on Earth. */
  onPick?: (p: { lat: number; lon: number; heading: number }) => void;
};
/** A numbered stop of a day drawn on the map (day-by-day mode). */
export type DayStop = { id: string; n: number };

// The fine, street-graded terrain square over each city (scene metres),
// sized to the OpenStreetMap extract.
const CORE: Record<string, { cx: number; cz: number; half: number; cell: number }> = {
  MAK: { cx: 0, cz: 0, half: 3400, cell: 16 },
  MED: { cx: 0, cz: -600, half: 4500, cell: 18 },
};
// How far the camera may pull back over a city, and how far past the
// places it may pan. The views stay on the two cities (and stay light).
const CITY_MAX_DIST = 9000;
const BOUNDS_MARGIN = 1500;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

type Label = { id: string; el: HTMLButtonElement; anchor: THREE.Vector3; rank: number; kind: string; maxDist: number; w: number; away?: boolean };
type Landmark = { place: ExplorePlace; built: Built | null; anchor: THREE.Vector3; base: THREE.Vector3 };
type Spot = { id: string; kind: string; name: string; anchor: THREE.Vector3; sub?: string; stars?: number; away?: boolean };
type View = { target: THREE.Vector3; dist: number; phi: number; theta: number };
type Tween = { t: number; dur: number; from: View; to: View; done: () => void };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// Saturated enough to read on pale stone and sand.
const MODE_COLOR: Record<string, string> = { walk: "#ffae1a", car: "#1fc79a", train: "#f3f7ff" };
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
  private net: RoadNet | null = null;
  private bounds: { x0: number; x1: number; z0: number; z1: number } | null = null;
  private markers: { mesh: THREE.Object3D; scale: number }[] = [];
  private radiusLabel: HTMLDivElement | null = null;
  private radiusAt: THREE.Vector3 | null = null;
  private stopLabels: { el: HTMLDivElement; anchor: THREE.Vector3 }[] = [];
  private picking = false;
  /** Lite: the disc that is drawn (null in full and over the region map). */
  private focus: Focus | null = null;
  /** Lite: a pointer on the rim toward a selected place outside the disc. */
  private edgeHint: { el: HTMLDivElement; anchor: THREE.Vector3 | null } | null = null;
  /** Drawing quality (fixed for the life of the renderer). */
  readonly quality: Quality;
  private readonly q: QualityPreset;
  private lastDraw = 0;
  private activeUntil = 0;

  private constructor(
    private readonly host: HTMLElement,
    private readonly labelLayer: HTMLElement,
    private readonly cb: WorldCallbacks,
    renderer: THREE.WebGPURenderer,
    quality: Quality,
  ) {
    this.renderer = renderer;
    this.quality = quality;
    this.q = QUALITY[quality];
    this.backend = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "WebGPU" : "WebGL2";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.q.pixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Sun shadows, fitted to the view each frame (see fitShadow).
    renderer.shadowMap.enabled = this.q.shadows;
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
    // Lite draws only as often as needed: faster while the view moves.
    this.controls.addEventListener("change", this.wake);

    this.scene.add(this.cityGroup, this.overlay, this.orb.group);
    this.selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicNodeMaterial({ color: "#ffd27a", transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.selRing.visible = false;
    this.selRing.renderOrder = 5;
    this.scene.add(this.selRing);

    // Bloom lifts the lights at dusk and night: windows, lit marble, the ring.
    if (this.q.bloom) try {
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
    el.addEventListener("pointermove", this.wake);
    el.addEventListener("wheel", this.wake, { passive: true });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    renderer.setAnimationLoop(this.loop);
  }

  static async create(host: HTMLElement, labelLayer: HTMLElement, cb: WorldCallbacks, quality: Quality = "full"): Promise<World> {
    const q = QUALITY[quality];
    const renderer = new THREE.WebGPURenderer({ antialias: q.antialias, powerPreference: q.powerPreference });
    await renderer.init();
    return new World(host, labelLayer, cb, renderer, quality);
  }

  /** Something is moving: draw at the active rate for a moment. */
  private wake = () => {
    this.activeUntil = performance.now() + 600;
  };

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
    if (s !== undefined) return this.spots[s]!.name;
    const poi = this.profile?.pois?.find((q) => q.id === id);
    return poi ? poi.name.en || poi.name.ar : undefined;
  }

  /** Builds a city scene from its real-world data. */
  /** Builds a city in stages, yielding a frame between them so the page
   * stays responsive and the veil can say what is happening. */
  async setCity(id: string, time: TimeOfDay, onStage?: (s: BuildStage) => void) {
    const p = this.profile;
    const city = p?.cities.find((c) => c.id === id);
    if (!p || !city) return;
    const token = ++this.buildToken;
    const stage = async (s: BuildStage) => {
      onStage?.(s);
      await nextFrame();
      return token === this.buildToken;
    };
    if (!(await stage("data"))) return;
    const geo = (await fetch(`/explore/osm/${CITY_FILE[id]}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)) as CityGeo | null;
    const dem = geo?.terrain ? await DEM.load(geo.terrain) : null;
    if (!(await stage("terrain"))) return;
    this.clearCity();
    this.city = city;
    const region = city.id === "HJZ";
    const t = new Terrain(city, dem);
    this.terrain = t;
    const places = p.places.filter((x) => x.city === city.id);
    const osm = !!geo && geo.buildings.length > 0;

    const lite = this.quality === "lite";
    // Lite draws one disc around the main mosque and nothing else (focus.ts).
    const spec = lite && osm && geo ? LITE_FOCUS[city.id] : undefined;
    const mosque = places.find((x) => x.id === city.mosque);
    const focus = spec && geo && mosque ? focusCity(geo, t.frame.xz(mosque.lat, mosque.lon), spec) : null;
    this.focus = focus;

    // Madinah: the Prophet's Mosque is drawn by its own module on a level
    // precinct; the generic city skips what it replaces. Lite keeps it too
    // (it is what the traveller came for), without the crowd.
    this.site = null;
    if (osm && geo && city.id === "MED" && mosque) {
      const site = nabawiSite(geo, t, t.frame.xz(mosque.lat, mosque.lon));
      if (site) {
        const pz = site.plaza;
        t.flatten({ x0: pz.x0 - 30, x1: pz.x1 + 30, z0: pz.z0 - 30, z1: pz.z1 + 30, y: site.y - 0.3, blend: 140 });
        this.site = site;
      }
    }
    const st0 = this.site;
    const inPlaza0 = (pts: [number, number][]) =>
      !!st0 && pts.every(([x, z]) => x > st0.plaza.x0 && x < st0.plaza.x1 && z > st0.plaza.z0 && z < st0.plaza.z1);
    const skip: CitySkip = st0 ? { building: (i) => st0.skip.has(i), road: inPlaza0, area: inPlaza0 } : {};
    const core = CORE[city.id];
    // A coarse mesh to the horizon; over the city a fine one, graded under
    // the streets so they lie on the ground instead of cutting through it.
    // Lite: the disc alone, at the full mode's street-grade cell.
    const terrainMat = lite ? flatLiteMaterial(this.u) : terrainMaterial(this.u);
    const terrainMesh =
      focus && geo && core
        ? t.disc(terrainMat, { cx: focus.centre[0], cz: focus.centre[1], r: focus.radius, cell: core.cell, roads: gradeRoads(geo, skip) })
        : t.mesh(
            terrainMat,
            region ? 240 : this.q.coarseSegments,
            osm && geo && core ? { ...core, cell: core.cell * this.q.coreCellScale, roads: gradeRoads(geo, skip) } : undefined,
          );
    if (lite) bakeHillshade(terrainMesh);
    this.cityGroup.add(terrainMesh);
    if (!(await stage("buildings"))) return;
    if (city.coast?.length && !focus) {
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(city.extent * 2.4, city.extent * 2.4).rotateX(-Math.PI / 2),
        new THREE.MeshStandardNodeMaterial({ color: "#1f6f86", roughness: 0.25, metalness: 0.1 }),
      );
      sea.position.y = -20 * t.relief;
      this.cityGroup.add(sea);
    }
    if (osm && geo) {
      const pause = async (s: "roads" | "areas") => {
        if (s === "roads") await stage("streets");
      };
      let model: CityModel;
      if (focus) {
        // The heroes (main mosque, Kaaba, clock tower) with the full
        // renderer, everything else in the disc with the lite one.
        const none = () => true;
        const hero = await buildCity(geo, t, this.u, { building: (i) => !focus.hero(i) || !!skip.building?.(i), road: none, area: none, minaret: (x, z) => !focus.inside(x, z) }, async () => undefined);
        const rest = await buildCityLite(geo, t, this.u, { ...skip, minaret: none }, pause, focus);
        model = mergeModels(rest, hero);
      } else if (lite) model = await buildCityLite(geo, t, this.u, skip, pause);
      else model = await buildCity(geo, t, this.u, skip, pause);
      if (token !== this.buildToken) {
        model.dispose();
        return;
      }
      this.model = model;
      this.net = RoadNet.build(geo);
      this.model.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.receiveShadow = true;
        m.castShadow = m.name !== "roads" && m.name !== "areas";
      });
      this.cityGroup.add(this.model.group);
    }
    if (this.site) {
      this.nabawi = buildNabawi(this.site, this.u, { crowd: this.q.crowd });
      this.cityGroup.add(this.nabawi.group);
    }
    // The Haramain railway (and, in the overview, the main roads). Lite:
    // only what crosses the disc, cut at its rim.
    for (const r of city.roads) {
      if (r.kind === "ring" || (osm && r.kind !== "rail")) continue;
      const all = (r.points ?? []).map((q) => t.frame.xz(q[0]!, q[1]!));
      for (const pts of focus ? focus.clip(all, 8) : [all]) {
        if (pts.length < 2) continue;
        const w = region ? (r.kind === "rail" ? 1400 : 700) : 10;
        const mat = new THREE.MeshStandardNodeMaterial({ color: region ? "#ffd27a" : "#4a4f55", emissive: new THREE.Color(region ? "#c9a24a" : "#000000") });
        this.cityGroup.add(new THREE.Mesh(ribbon(drape(t, pts, region ? 2000 : 20, region ? 120 : 1.5), w), mat));
      }
    }

    if (!(await stage("places"))) return;
    // Landmarks: real buildings come from OSM; models fill what it lacks.
    for (const pl of places) {
      const [x, z] = t.frame.xz(pl.lat, pl.lon);
      const ground = t.surface(x, z);
      // Lite: what lies outside the disc has no model (it lives in its card).
      const away = !!focus && !focus.inside(x, z);
      const built = away ? null : buildModel(pl.model, this.pal, { ground: (a, b) => t.surface(x + a, z + b) - ground, region, osm: osm && this.inOsm(geo!, x, z) });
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
    sun.castShadow = !region && this.q.shadows;
    if (this.q.shadows) sun.shadow.mapSize.set(this.q.shadowMap, this.q.shadowMap);
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.6;
    this.envDirty = true;
    this.scene.fog = new THREE.Fog("#e8dfcd", city.extent, city.extent * 3);
    this.sky.set(time, true);

    const centre = places.find((x) => x.id === city.mosque);
    const [cx, cz] = centre ? t.frame.xz(centre.lat, centre.lon) : [0, 0];
    // Lite: the whole disc fits the view when pulled back all the way.
    const d0 = region ? city.extent * 1.5 : focus ? Math.min(2600, focus.radius * 1.75) : 2600;
    this.controls.minDistance = region ? 8000 : 40;
    this.controls.maxDistance = region ? city.extent * 2.6 : focus ? focus.radius * 2.6 : Math.min(CITY_MAX_DIST, this.q.maxDist);
    this.bounds = region || focus ? null : this.cityBounds(places, t);
    const target = new THREE.Vector3(cx, t.surface(cx, cz), cz);
    this.setView(target, d0, 1.08, 0.35);
    this.orb.place(target.clone().add(new THREE.Vector3(d0 * 0.2, d0 * 0.25, 0)));
    // Compile every material now, behind the veil, so the first frames do
    // not stall when it lifts.
    if (!(await stage("shaders"))) return;
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      /* compiled on first use instead */
    }
    if (token !== this.buildToken) return;
    this.cb.onReady?.();
  }

  /** Where the camera may look: the places of the city and its mapped
   * streets, plus a margin. */
  private cityBounds(places: ExplorePlace[], t: Terrain) {
    const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    const add = (x: number, z: number) => {
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x);
      b.z0 = Math.min(b.z0, z);
      b.z1 = Math.max(b.z1, z);
    };
    for (const pl of places) add(...t.frame.xz(pl.lat, pl.lon));
    const k = t.coreBox;
    if (k) {
      add(k.x0, k.z0);
      add(k.x0 + k.size, k.z0 + k.size);
    }
    if (!Number.isFinite(b.x0)) return null;
    return { x0: b.x0 - BOUNDS_MARGIN, x1: b.x1 + BOUNDS_MARGIN, z0: b.z0 - BOUNDS_MARGIN, z1: b.z1 + BOUNDS_MARGIN };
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
    const f = this.focus;
    this.spots.forEach((s, i) => {
      this.spotIndex.set(s.id, i);
      // Lite: places beyond the disc keep their card, not a pin.
      if (f && !f.inside(s.anchor.x, s.anchor.z)) s.away = true;
    });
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
      const show = !s.away && this.showPois && (hot || (!far && (!anyHot || camDist < 900)));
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
    this.edgeHint = null;
    this.radiusLabel = null;
    const city = this.city!;
    const region = city.id === "HJZ";
    for (const pl of places) {
      const lm = this.landmarks.get(pl.id)!;
      const main = pl.id === city.mosque;
      const el = this.labelEl(pl.id, this.locale === "id" ? pl.name.id : pl.name.en, pl.kind, main || pl.kind === "city" ? pl.arabic : undefined);
      this.labels.push({
        id: pl.id, el, anchor: lm.anchor, rank: main || pl.kind === "city" ? 0 : pl.kind === "gate" ? 3 : 1, kind: pl.kind,
        maxDist: region ? Infinity : pl.kind === "gate" ? 2200 : pl.model === "none" ? 1600 : Infinity, w: pl.name.en.length * 7 + 30,
        away: !!this.focus && !this.focus.inside(lm.base.x, lm.base.z),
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
    this.net = null;
    this.bounds = null;
    this.focus = null;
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
    // A real place without a pin (small mosques), from its coordinates.
    const poi = this.profile?.pois?.find((q) => q.id === id && q.city === this.city?.id);
    if (poi && this.terrain) {
      const a = this.model?.poiAnchor.get(id);
      const [x, z] = a ? [a.x, a.z] : this.terrain.frame.xz(poi.lat, poi.lon);
      const g = this.terrain.surface(x, z);
      return { anchor: a?.clone() ?? new THREE.Vector3(x, g + 12, z), base: new THREE.Vector3(x, g, z), size: 300 };
    }
    return null;
  }

  /** Lite: a place beyond the drawn disc (its card says so, with how far it
   * lies from the main mosque); null when it is drawn, and always in full. */
  away(id: string): { m: number } | null {
    const f = this.focus;
    const pt = f ? this.pointOf(id) : null;
    if (!f || !pt || f.inside(pt.base.x, pt.base.z)) return null;
    return { m: Math.round(f.dist(pt.base.x, pt.base.z)) };
  }

  /** Lite: the rim label toward a place beyond the disc (null hides it). */
  private showEdge(x: number | null, z = 0, name?: string) {
    const f = this.focus;
    if (x === null || !f || !this.terrain || f.inside(x, z)) {
      if (this.edgeHint) this.edgeHint.el.style.display = "none";
      this.edgeHint = this.edgeHint && { ...this.edgeHint, anchor: null };
      return;
    }
    const el = this.edgeHint?.el ?? document.createElement("div");
    if (!this.edgeHint) {
      el.className = "xl-edge";
      this.labelLayer.appendChild(el);
    }
    const km = f.dist(x, z) / 1000;
    const kmText = this.locale === "id" ? km.toFixed(1).replace(".", ",") : km.toFixed(1);
    el.replaceChildren(document.createTextNode(name ?? ""), Object.assign(document.createElement("b"), { textContent: `${kmText} km →` }));
    const [rx, rz] = f.rim(x, z, 8);
    this.edgeHint = { el, anchor: new THREE.Vector3(rx, this.terrain.surface(rx, rz) + 6, rz) };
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
    const f = this.focus;
    if (f && this.terrain && !f.inside(pt.base.x, pt.base.z)) {
      // Lite: beyond the disc. Stop at the rim and look out toward it; the
      // rim says what lies that way and how far.
      const [rx, rz] = f.rim(pt.base.x, pt.base.z, 240);
      const target = new THREE.Vector3(rx, this.terrain.surface(rx, rz), rz);
      const theta = Math.atan2(f.centre[0] - rx, f.centre[1] - rz);
      this.showEdge(pt.base.x, pt.base.z, this.nameOf(id));
      const [ex, ez] = f.rim(pt.base.x, pt.base.z);
      const edge = new THREE.Vector3(ex, target.y + 60, ez);
      this.orb.go([edge], 2.2);
      this.orb.pointAt(pt.anchor);
      setTimeout(() => this.orb.pointAt(null), 4200);
      return this.tweenTo({ target, dist: 1050, phi: 1.14, theta }, 2.4);
    }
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
    // Lite: frame what is on the disc (the rest lives in the cards).
    const f = this.focus;
    if (f) {
      const on = points.filter((p) => f.inside(p.x, p.z));
      if (!on.length) return Promise.resolve();
      points = on;
    }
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
    this.markers = [];
    this.routeProgress = null;
    this.u.radiusOn.value = 0;
    this.radiusAnim = null;
    this.radiusAt = null;
    if (this.radiusLabel) this.radiusLabel.style.display = "none";
    this.clearStops();
    this.hot.clear();
    this.orb.pointAt(null);
    if (this.selected) this.select(this.selected);
    else this.showEdge(null);
  }

  /** The street route between two scene points, or null (off the network,
   * or the overview map). */
  private streetRoute(a: [number, number], b: [number, number], mode: string): [number, number][] | null {
    if (!this.net || this.city?.id === "HJZ" || (mode !== "walk" && mode !== "car")) return null;
    return this.net.route(a, b, mode);
  }

  /** A route as maps draw it: dots for walking, dashes for a car, lying on
   * the streets, plus a faint copy where buildings hide it. */
  private drawPath(xz: [number, number][], mode: string, tag: string) {
    const t = this.terrain!;
    const region = this.city?.id === "HJZ";
    const pts = drape(t, xz, region ? 1500 : 4, region ? 300 : 0.5);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
    const colour = MODE_COLOR[mode] ?? "#ffd27a";
    const style = mode === "walk" ? "dots" : "dashes";
    const w = region ? { minW: 250, maxW: 3000 } : { minW: 1.1, maxW: 40 };
    const geo = pathGeometry(pts);
    const main = pathMaterial(this.u, colour, style, len, w);
    const xray = pathMaterial(this.u, colour, style, len, { ...w, xray: true });
    const mesh = new THREE.Mesh(geo, main.material);
    const ghost = new THREE.Mesh(geo, xray.material);
    mesh.renderOrder = 6;
    ghost.renderOrder = 5;
    mesh.frustumCulled = ghost.frustumCulled = false;
    mesh.userData[tag] = ghost.userData[tag] = true;
    this.overlay.add(ghost, mesh);
    // Both copies reveal together.
    const progress = { set value(v: number) { main.progress.value = v; xray.progress.value = v; }, get value() { return main.progress.value as number; } };
    return { pts, len, progress, colour };
  }

  /** An end marker that keeps its size on screen. */
  private marker(p: THREE.Vector3, colour: string, tag: string, kind: "start" | "end") {
    const geo = kind === "start" ? new THREE.TorusGeometry(1, 0.32, 8, 32).rotateX(Math.PI / 2) : new THREE.CylinderGeometry(1, 1, 0.35, 32);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicNodeMaterial({ color: colour, depthTest: false, transparent: true, opacity: 0.95 }));
    m.position.copy(p).setY(p.y + 0.6);
    m.renderOrder = 7;
    m.userData[tag] = true;
    this.overlay.add(m);
    this.markers.push({ mesh: m, scale: kind === "start" ? 0.009 : 0.008 });
  }

  /** Draws a route while the companion flies along it. Outside curated
   * paths it follows the real streets (OSM); the card keeps the API's
   * distance and minutes. */
  async showRoute(a: Pick<ExploreAction, "points" | "mode" | "from" | "to"> & { curated?: string }): Promise<void> {
    const t = this.terrain;
    if (!t || !a.points?.length) return;
    for (const o of [...this.overlay.children]) if (o.userData.route) this.overlay.remove(o);
    this.markers = this.markers.filter((m) => !m.mesh.userData.route);
    const mode = a.mode ?? "walk";
    let xz = a.points.map((p) => t.frame.xz(p[0]!, p[1]!));
    if (!a.curated && xz.length === 2) xz = this.streetRoute(xz[0]!, xz[1]!, mode) ?? xz;
    const f = this.focus;
    if (f) {
      // Lite: the part on the disc (the longest, if it leaves and comes
      // back); the card keeps the whole distance and time, and the rim
      // names the end that lies beyond.
      const parts = f.clip(xz, 6);
      if (!parts.length) return;
      xz = parts.reduce((best, q) => (polyLen(q) > polyLen(best) ? q : best));
      const far = [a.to, a.from].find((q) => q && !f.inside(...t.frame.xz(q.lat, q.lon)));
      if (far) this.showEdge(...t.frame.xz(far.lat, far.lon), far.name);
    }
    const { pts, len, progress, colour } = this.drawPath(xz, mode, "route");
    this.routeProgress = progress;
    this.marker(pts[0]!, "#ffffff", "route", "start");
    this.marker(pts[pts.length - 1]!, colour, "route", "end");
    const region = this.city?.id === "HJZ";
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
    if (this.focus && !this.focus.inside(x, z)) return;
    const r = a.radius_m;
    this.u.center.value.set(x, z);
    this.u.radiusOn.value = 1;
    this.radiusAnim = { to: r, t: 0 };
    this.hot = new Set((a.inside ?? []).map((n) => n.id));
    const y = t.surface(x, z);
    this.radiusAt = new THREE.Vector3(x, y, z);
    if (!this.radiusLabel) {
      this.radiusLabel = document.createElement("div");
      this.radiusLabel.className = "xl-radius";
      this.labelLayer.appendChild(this.radiusLabel);
    }
    const km = r / 1000;
    this.radiusLabel.textContent = r >= 1000 ? `${this.locale === "id" ? String(km).replace(".", ",") : km} km` : `${r} m`;
    this.radiusLabel.style.display = "none";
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

  // ------------------------------------------------------- day by day ---

  /** Numbers the stops of a day on the map and joins them with a path along
   * the streets (dots on foot, dashes by car when the hop is long). */
  showStops(stops: DayStop[], onClick: (id: string) => void): THREE.Vector3[] {
    this.clearStops();
    const t = this.terrain;
    if (!t) return [];
    const pts: THREE.Vector3[] = [];
    let prev: { p: THREE.Vector3 } | null = null;
    for (const s of stops) {
      const pt = this.pointOf(s.id);
      if (!pt) continue;
      const base = pt.base.clone();
      // Lite: a stop beyond the disc has no marker (the day panel lists it);
      // the path toward it runs to the rim.
      const awayStop = !!this.focus && !this.focus.inside(base.x, base.z);
      if (awayStop) {
        if (prev && this.city?.id !== "HJZ") {
          for (const piece of this.focus!.clip([[prev.p.x, prev.p.z], [base.x, base.z]], 6)) this.drawPath(piece, "car", "stops").progress.value = 1;
        }
        prev = { p: base };
        continue;
      }
      const el = document.createElement("div");
      el.className = "xl-stop";
      el.innerHTML = `<b></b><span></span>`;
      el.querySelector("b")!.textContent = String(s.n);
      el.querySelector("span")!.textContent = this.nameOf(s.id) ?? "";
      el.dataset.id = s.id;
      el.onclick = (e) => {
        e.stopPropagation();
        onClick(s.id);
      };
      this.labelLayer.appendChild(el);
      this.stopLabels.push({ el, anchor: pt.anchor.clone().lerp(base, 0.4) });
      if (prev && this.city?.id !== "HJZ") {
        const a: [number, number] = [prev.p.x, prev.p.z];
        const b: [number, number] = [base.x, base.z];
        const far = Math.hypot(b[0] - a[0], b[1] - a[1]) > 2500;
        const mode = far ? "car" : "walk";
        const xz = this.streetRoute(a, b, mode) ?? [a, b];
        for (const piece of this.focus ? this.focus.clip(xz, 6) : [xz]) this.drawPath(piece, mode, "stops").progress.value = 1;
      }
      this.marker(base, "#cfb27f", "stops", "end");
      prev = { p: base };
      pts.push(pt.anchor, base);
    }
    return pts;
  }

  /** Marks the stop being told right now. */
  focusStop(id: string | null) {
    for (const s of this.stopLabels) s.el.classList.toggle("is-now", s.el.dataset.id === id);
  }

  clearStops() {
    for (const s of this.stopLabels) s.el.remove();
    this.stopLabels = [];
    for (const o of [...this.overlay.children]) {
      if (!o.userData.stops) continue;
      this.overlay.remove(o);
      (o as THREE.Mesh).geometry?.dispose();
    }
    this.markers = this.markers.filter((m) => !m.mesh.userData.stops);
  }

  /** Frames a set of points (the stops of a day). */
  frameAll(points: THREE.Vector3[]) {
    return points.length ? this.frame(points, 2) : Promise.resolve();
  }

  // ------------------------------------------------------ street view ---

  /** Latitude/longitude of a place, hotel, real place or building. */
  latLonOf(id: string): { lat: number; lon: number } | null {
    const pt = this.pointOf(id);
    if (!pt || !this.terrain) return null;
    const [lat, lon] = this.terrain.frame.latlon(pt.base.x, pt.base.z);
    return { lat, lon };
  }

  /** The compass heading the camera looks along (0 = north, 90 = east). */
  heading(): number {
    const d = new THREE.Vector3().subVectors(this.controls.target, this.camera.position);
    // Scene x = east, z = south.
    return (THREE.MathUtils.radToDeg(Math.atan2(d.x, -d.z)) + 360) % 360;
  }

  /** The point on Earth under the middle of the view. */
  viewCentre(): { lat: number; lon: number } | null {
    if (!this.terrain) return null;
    const [lat, lon] = this.terrain.frame.latlon(this.controls.target.x, this.controls.target.z);
    return { lat, lon };
  }

  /** While on, a click on the map reports where on Earth it landed
   * (onPick) instead of selecting. */
  setPicking(on: boolean) {
    this.picking = on;
    this.renderer.domElement.style.cursor = on ? "crosshair" : "";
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
    const away = !!pt && !!this.focus && !this.focus.inside(pt.base.x, pt.base.z);
    this.showEdge(away ? pt!.base.x : null, pt?.base.z, id ? this.nameOf(id) : undefined);
    this.selRing.visible = !!pt && !away;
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

  /** Lite: when frames come slower than asked while moving, draw fewer
   * pixels (down to 60 %); when there is room again, go back up. */
  private scale = 1;
  private slow = 0;
  private adapt(interval: number, fps: number) {
    if (fps <= 0 || interval > 500) return;
    const target = 1000 / fps;
    this.slow += interval > target * 1.5 ? 1 : interval < target * 1.1 ? -1 : 0;
    if (this.slow > 20 && this.scale > 0.6) this.setScale(this.scale - 0.1);
    else if (this.slow < -90 && this.scale < 1) this.setScale(this.scale + 0.1);
  }
  private setScale(k: number) {
    this.scale = Math.round(Math.min(1, Math.max(0.6, k)) * 10) / 10;
    this.slow = 0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.q.pixelRatio) * this.scale);
    this.resize();
  }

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
    // Lite: a frame budget. Moving (camera, a flight, an animation being
    // drawn) gets the active rate; a still view only a few frames a second
    // (the orb and the flowing routes keep living, slowly).
    const busy = now < this.activeUntil || !!this.tween || !!this.radiusAnim || this.orb.isTravelling() || this.orb.thinking || (this.sky ? !this.sky.settled : false);
    const fps = busy ? this.q.activeFps : this.q.idleFps;
    if (fps > 0 && now - this.lastDraw < 1000 / fps - 2) return;
    if (busy && this.quality === "lite") this.adapt(now - this.lastDraw, fps);
    this.lastDraw = now;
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
    } else {
      this.controls.update();
      // Keep the view over the city: the point looked at stays inside the
      // city's bounds (the camera moves with it, so nothing jumps).
      const b = this.bounds;
      const f = this.focus;
      if (f) {
        // Lite: the point looked at stays over the disc.
        const tg = this.controls.target;
        const lim = f.radius * 0.92;
        const d = f.dist(tg.x, tg.z);
        if (d > lim) {
          const [nx, nz] = f.rim(tg.x, tg.z, f.radius - lim);
          this.camera.position.x += nx - tg.x;
          this.camera.position.z += nz - tg.z;
          tg.x = nx;
          tg.z = nz;
        }
      } else if (b) {
        const tg = this.controls.target;
        const dx = THREE.MathUtils.clamp(tg.x, b.x0, b.x1) - tg.x;
        const dz = THREE.MathUtils.clamp(tg.z, b.z0, b.z1) - tg.z;
        if (dx || dz) {
          tg.x += dx;
          tg.z += dz;
          this.camera.position.x += dx;
          this.camera.position.z += dz;
        }
      }
    }
    const t = this.terrain;
    if (t) {
      const g = t.surface(this.camera.position.x, this.camera.position.z);
      if (this.camera.position.y < g + 20) this.camera.position.y = g + 20;
    }
    const d = this.camera.position.distanceTo(this.controls.target);
    const ext = this.city?.extent ?? 10000;
    this.camera.near = THREE.MathUtils.clamp(d * 0.01, 0.5, 4000);
    if (this.city?.id === "HJZ") {
      this.camera.far = Math.max(d * 30, ext * 5);
      if (this.scene.fog) {
        const f = this.scene.fog as THREE.Fog;
        f.near = d * 1.6;
        f.far = d * 1.6 + ext * 3.2;
      }
    } else {
      // Over a city the view ends in haze a few kilometres past what is
      // looked at: less to draw, and a much finer depth buffer.
      const fogNear = d * 0.9 + 1800;
      const fogFar = d * 1.25 + this.q.fogFar;
      this.camera.far = fogFar * 1.08;
      if (this.scene.fog) {
        const f = this.scene.fog as THREE.Fog;
        f.near = fogNear;
        f.far = fogFar;
      }
    }
    this.camera.updateProjectionMatrix();
    // The radius ring keeps a readable width on screen.
    this.u.ringW.value = THREE.MathUtils.clamp(d * 0.0032, 2, Math.max(4, (this.u.radius.value as number) * 0.04));
    for (const m of this.markers) {
      const s = Math.max(1.5, this.camera.position.distanceTo(m.mesh.position) * m.scale);
      m.mesh.scale.setScalar(s);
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
    if (this.quality === "lite" && this.sky) {
      // The time of day as one colour over the baked light: warm at dawn
      // and dusk, deep blue at night.
      const n = this.sky.night;
      const warm = (1 - this.sky.day) * (1 - n);
      (this.u.tint.value as THREE.Color).setRGB(1 - warm * 0.08 - n * 0.82, 1 - warm * 0.22 - n * 0.78, 1 - warm * 0.36 - n * 0.66);
    }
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
    if (!this.q.reflections) return;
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
      if (s.away) continue;
      const hot = this.hot.has(s.id) || this.selected === s.id;
      if (!this.showPois && !hot) continue;
      if (!hot && (camDist > 2600 || s.anchor.distanceTo(this.controls.target) > reach)) continue;
      // Zoomed out, named hotels with stars speak first; zoomed in, everything near.
      const rank = s.kind === "hotel" ? (camDist > 900 && !(s.stars && s.stars >= 4) ? 6 : 4) : 5;
      items.push({ id: s.id, name: s.name, kind: s.kind, sub: s.sub, anchor: s.anchor, rank, hot, dist: this.camera.position.distanceTo(s.anchor) });
    }
    items.sort((a, b) => Number(b.hot) - Number(a.hot) || a.rank - b.rank || a.dist - b.dist);
    let free = 0;
    const full = camDist > 1800 ? 10 : camDist > 900 ? 18 : camDist > 450 ? 30 : this.pool.length;
    // Lite keeps fewer labels on screen (each is a DOM element moved per frame).
    const budget = this.quality === "lite" ? Math.min(full, camDist > 900 ? 8 : 16) : full;
    const shown = new Set<HTMLButtonElement>();
    for (const it of items) {
      const l = it.label;
      if (l?.away) continue;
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
    this.updateOverlayLabels(w, h);
  }

  /** The radius written on its ring (the edge nearest the camera) and the
   * numbered stops of a day. */
  private updateOverlayLabels(w: number, h: number) {
    const v = new THREE.Vector3();
    const place = (el: HTMLElement, p: THREE.Vector3, dy: number, ax = "-50%") => {
      v.copy(p).project(this.camera);
      const on = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      el.style.display = on ? "" : "none";
      if (on) el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * h + dy).toFixed(1)}px, 0) translate(${ax}, -50%)`;
    };
    const c = this.radiusAt;
    const el = this.radiusLabel;
    if (el && c && this.u.radiusOn.value) {
      const r = this.u.radius.value as number;
      let dx = this.camera.position.x - c.x;
      let dz = this.camera.position.z - c.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      const x = c.x + dx * r;
      const z = c.z + dz * r;
      place(el, new THREE.Vector3(x, this.terrain?.surface(x, z) ?? c.y, z), 0);
    }
    for (const s of this.stopLabels) place(s.el, s.anchor, 0, "-13px");
    const e = this.edgeHint;
    if (e?.anchor) place(e.el, e.anchor, -18);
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
    if (this.picking && this.terrain) {
      // Street view: where on Earth the click landed, facing the way the
      // camera looks.
      const hit = this.ray.intersectObjects(this.cityGroup.children, true)[0];
      if (hit) {
        const [lat, lon] = this.terrain.frame.latlon(hit.point.x, hit.point.z);
        this.cb.onPick?.({ lat, lon, heading: this.heading() });
      }
      return;
    }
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
        const bi = this.model.buildingAt(h.faceIndex, h.object);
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
    el.removeEventListener("pointermove", this.wake);
    el.removeEventListener("wheel", this.wake);
    this.controls.removeEventListener("change", this.wake);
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

const polyLen = (q: [number, number][]) => {
  let l = 0;
  for (let i = 1; i < q.length; i++) l += Math.hypot(q[i]![0] - q[i - 1]![0], q[i]![1] - q[i - 1]![1]);
  return l;
};

/** Lite: the disc's city from two builders (heroes in full, the rest lite)
 * as one model; building indices are shared, so picking asks the right one. */
function mergeModels(rest: CityModel, hero: CityModel): CityModel {
  const group = new THREE.Group();
  group.add(rest.group, hero.group);
  return {
    group,
    buildingMesh: hero.buildingMesh,
    buildingAt: (face, mesh) => (mesh && mesh === hero.buildingMesh ? hero.buildingAt(face, mesh) : rest.buildingAt(face, mesh)),
    info: rest.info,
    poiAnchor: rest.poiAnchor,
    mainOutline: rest.mainOutline ?? hero.mainOutline,
    dispose: () => {
      rest.dispose();
      hero.dispose();
    },
  };
}

/** Lite terrain: sunlight baked into the vertex colours (unlit material). */
function bakeHillshade(group: THREE.Object3D) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const n = m.geometry.attributes.normal as THREE.BufferAttribute | undefined;
    const c = m.geometry.attributes.color as THREE.BufferAttribute | undefined;
    if (!n || !c) return;
    for (let i = 0; i < c.count; i++) {
      const lit = 0.58 + 0.5 * Math.max(0, n.getX(i) * LITE_SUN.x + n.getY(i) * LITE_SUN.y + n.getZ(i) * LITE_SUN.z);
      c.setXYZ(i, Math.min(1, c.getX(i) * lit), Math.min(1, c.getY(i) * lit), Math.min(1, c.getZ(i) * lit));
    }
    c.needsUpdate = true;
  });
}
