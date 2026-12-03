// The city as an engraved night map, drawn with Canvas 2D from the same
// OpenStreetMap extract the 3D explorer uses (web/public/explore/osm): the
// relief shaded from the elevation tiles, parks, roads by class, real
// building footprints (blocks the map only infers are barely there), and
// the two mosques in marble. Paths are built once; a frame is a handful of
// fills and strokes under one transform, and while the map is dragged the
// last frame is simply moved (CSS), then redrawn when the hand stops.
import type { TimeOfDay } from "@/features/story/types";

type Osm = {
  origin: [number, number];
  kinds: string[];
  buildings: { k: number; h: number; p: number[]; g?: number }[];
  roads: { t: string; w: number; p: number[] }[];
  areas: { t: string; p: number[] }[];
  terrain: { z: number; x0: number; y0: number; nx: number; ny: number; url: string };
};

export type View = { cx: number; cz: number; s: number };

/** Metres east (x) and south (z) of the city origin, as the OSM file. */
export function projector(origin: [number, number]) {
  const [lat0, lon0] = origin;
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const kz = 110574;
  return {
    xz: (lat: number, lon: number): [number, number] => [(lon - lon0) * kx, -(lat - lat0) * kz],
    ll: (x: number, z: number): [number, number] => [lat0 - z / kz, lon0 + x / kx],
  };
}

const MAJOR = new Set(["motorway", "trunk", "primary", "secondary"]);
const MINOR = new Set(["tertiary", "residential", "unclassified", "living_street"]);

const tile2lon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const tile2lat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

export type Palette = { bg: string; relief: number; major: string; minor: string; path: string; inferred: string; real: string; hotel: string; park: string; water: string; plaza: string; marble: string; glow: string };

export const PALETTES: Record<TimeOfDay, Palette> = {
  dawn: { bg: "#17130f", relief: 0.75, major: "rgba(236,196,160,.55)", minor: "rgba(255,226,205,.15)", path: "rgba(255,226,205,.1)", inferred: "rgba(255,236,220,.045)", real: "rgba(244,224,206,.17)", hotel: "rgba(236,196,160,.3)", park: "#1e271b", water: "#172a33", plaza: "#2b2621", marble: "#f3ece2", glow: "rgba(255,200,170,.55)" },
  day: { bg: "#16140f", relief: 0.8, major: "rgba(207,178,127,.55)", minor: "rgba(255,244,220,.15)", path: "rgba(255,244,220,.09)", inferred: "rgba(255,245,225,.045)", real: "rgba(240,230,210,.17)", hotel: "rgba(207,178,127,.3)", park: "#1f2a1c", water: "#18303a", plaza: "#2a2720", marble: "#efeadf", glow: "rgba(255,236,190,.45)" },
  dusk: { bg: "#17120c", relief: 0.75, major: "rgba(240,170,90,.6)", minor: "rgba(255,210,160,.16)", path: "rgba(255,210,160,.1)", inferred: "rgba(255,225,190,.045)", real: "rgba(245,215,175,.17)", hotel: "rgba(240,170,90,.32)", park: "#1f251a", water: "#1a2a30", plaza: "#2c241b", marble: "#f4e6d0", glow: "rgba(255,180,100,.6)" },
  night: { bg: "#0c0c0e", relief: 0.55, major: "rgba(255,196,110,.75)", minor: "rgba(255,210,150,.22)", path: "rgba(255,210,150,.12)", inferred: "rgba(255,230,190,.04)", real: "rgba(230,220,200,.12)", hotel: "rgba(255,196,110,.4)", park: "#141b14", water: "#0f1c24", plaza: "#1d1b18", marble: "#fff6e4", glow: "rgba(255,214,140,.8)" },
};

export class CityMap {
  readonly proj: ReturnType<typeof projector>;
  /** The area the map covers (the elevation tiles), in local metres. */
  readonly bounds: { x0: number; z0: number; x1: number; z1: number };
  private paths: Record<string, Path2D> = {};
  private relief: { img: CanvasImageSource; x: number; z: number; w: number; h: number } | null = null;

  private constructor(readonly osm: Osm) {
    this.proj = projector(osm.origin);
    const t = osm.terrain;
    const nw = this.proj.xz(tile2lat(t.y0, t.z), tile2lon(t.x0, t.z));
    const se = this.proj.xz(tile2lat(t.y0 + t.ny, t.z), tile2lon(t.x0 + t.nx, t.z));
    this.bounds = { x0: nw[0], z0: nw[1], x1: se[0], z1: se[1] };
    this.build();
  }

  static async load(file: "mak" | "med", signal?: AbortSignal): Promise<CityMap> {
    const osm = (await (await fetch(`/explore/osm/${file}.json`, { signal })).json()) as Osm;
    const m = new CityMap(osm);
    await m.shade(signal).catch(() => undefined);
    return m;
  }

  private build() {
    const poly = (p: number[], into: Path2D) => {
      into.moveTo(p[0]! / 10, p[1]! / 10);
      for (let i = 2; i < p.length; i += 2) into.lineTo(p[i]! / 10, p[i + 1]! / 10);
      into.closePath();
    };
    const line = (p: number[], into: Path2D) => {
      into.moveTo(p[0]! / 10, p[1]! / 10);
      for (let i = 2; i < p.length; i += 2) into.lineTo(p[i]! / 10, p[i + 1]! / 10);
    };
    const P = (k: string) => (this.paths[k] ??= new Path2D());
    const kinds = this.osm.kinds;
    for (const b of this.osm.buildings) {
      const kind = kinds[b.k] ?? "block";
      if (kind === "mosque_main" || kind === "kaaba") poly(b.p, P(kind));
      else if (b.g) poly(b.p, P("inferred"));
      else if (kind.startsWith("hotel")) poly(b.p, P("hotel"));
      else poly(b.p, P("real"));
    }
    for (const a of this.osm.areas) poly(a.p, P(a.t === "water" ? "water" : a.t === "plaza" ? "plaza" : "park"));
    for (const r of this.osm.roads) line(r.p, P(MAJOR.has(r.t) ? "major" : MINOR.has(r.t) ? "minor" : "path"));
  }

  /** Relief from the elevation tiles (terrarium PNG), lit from the north-west. */
  private async shade(signal?: AbortSignal) {
    const t = this.osm.terrain;
    const N = 256;
    const W = t.nx * N;
    const H = t.ny * N;
    const elev = new Float32Array(W * H);
    const can = document.createElement("canvas");
    can.width = N;
    can.height = N;
    const ctx = can.getContext("2d", { willReadFrequently: true })!;
    await Promise.all(
      Array.from({ length: t.nx * t.ny }, async (_, i) => {
        const tx = i % t.nx;
        const ty = Math.floor(i / t.nx);
        const url = t.url.replace("{z}", String(t.z)).replace("{x}", String(t.x0 + tx)).replace("{y}", String(t.y0 + ty));
        const blob = await (await fetch(url, { signal })).blob();
        const bmp = await createImageBitmap(blob);
        // One tile at a time through the small canvas.
        ctx.drawImage(bmp, 0, 0);
        const d = ctx.getImageData(0, 0, N, N).data;
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const o = (y * N + x) * 4;
            elev[(ty * N + y) * W + tx * N + x] = d[o]! * 256 + d[o + 1]! + d[o + 2]! / 256 - 32768;
          }
      }),
    );
    const cell = (this.bounds.x1 - this.bounds.x0) / W;
    const out = new ImageData(W, H);
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const dzdx = (elev[y * W + x + 1]! - elev[y * W + x - 1]!) / (2 * cell);
        const dzdy = (elev[(y + 1) * W + x]! - elev[(y - 1) * W + x]!) / (2 * cell);
        // Light from the north-west, 45° high; exaggerated a little.
        const nx = -dzdx * 1.8;
        const ny = -dzdy * 1.8;
        const len = Math.hypot(nx, ny, 1);
        const lit = (nx * -0.5 + ny * -0.5 + 0.707) / len;
        // Only slopes are drawn: flat ground stays clear. Lit faces warm,
        // shaded faces deep.
        const diff = lit - 0.707;
        const o = (y * W + x) * 4;
        const light = diff > 0;
        out.data[o] = light ? 214 : 8;
        out.data[o + 1] = light ? 176 : 6;
        out.data[o + 2] = light ? 128 : 4;
        out.data[o + 3] = Math.round(Math.min(1, Math.abs(diff) * (light ? 3.2 : 4.5)) * (light ? 120 : 190));
      }
    const big = document.createElement("canvas");
    big.width = W;
    big.height = H;
    big.getContext("2d")!.putImageData(out, 0, 0);
    this.relief = { img: big, x: this.bounds.x0, z: this.bounds.z0, w: this.bounds.x1 - this.bounds.x0, h: this.bounds.z1 - this.bounds.z0 };
  }

  /** One frame: the view's centre (metres) and scale (pixels per metre). */
  draw(ctx: CanvasRenderingContext2D, v: View, w: number, h: number, dpr: number, time: TimeOfDay) {
    const pal = PALETTES[time];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w * dpr, h * dpr);
    const k = v.s * dpr;
    ctx.setTransform(k, 0, 0, k, (w / 2 - v.cx * v.s) * dpr, (h / 2 - v.cz * v.s) * dpr);
    if (this.relief) {
      // Relief reads from afar; close in, the streets take over.
      ctx.globalAlpha = pal.relief * Math.max(0.12, Math.min(1, 1.1 - v.s * 2));
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.relief.img, this.relief.x, this.relief.z, this.relief.w, this.relief.h);
      ctx.globalAlpha = 1;
    }
    const p = this.paths;
    const fill = (key: string, style: string) => {
      if (!p[key]) return;
      ctx.fillStyle = style;
      ctx.fill(p[key]!);
    };
    const stroke = (key: string, style: string, px: number) => {
      if (!p[key]) return;
      ctx.strokeStyle = style;
      ctx.lineWidth = px / v.s;
      ctx.stroke(p[key]!);
    };
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    fill("park", pal.park);
    fill("water", pal.water);
    fill("plaza", pal.plaza);
    // Unmapped blocks only as a texture, and only when close.
    if (v.s > 0.35) fill("inferred", pal.inferred);
    stroke("path", pal.path, v.s > 0.8 ? 1 : 0.6);
    stroke("minor", pal.minor, Math.min(2.4, Math.max(0.5, v.s * 1.6)));
    stroke("major", pal.major, Math.min(5, Math.max(1, v.s * 3.2)));
    fill("real", pal.real);
    fill("hotel", pal.hotel);
    if (v.s > 1.2) stroke("real", "rgba(255,240,215,.12)", 0.7);
    // The two mosques: marble that glows.
    // From afar a lit jewel; close in, marble you can see the courts of.
    const near = Math.min(1, Math.max(0, (v.s - 0.6) / 1.2));
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = (1 - near) * 26 * dpr;
    ctx.globalAlpha = 1 - near * 0.55;
    fill("mosque_main", pal.marble);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (near > 0) stroke("mosque_main", pal.glow, 1.4);
    fill("kaaba", "#0b0a08");
    if (v.s > 1.5) stroke("kaaba", "rgba(207,178,127,.9)", 1.2);
  }
}
