// Real elevation from Terrain Tiles (terrarium PNG: h = R·256 + G + B/256 − 32768),
// decoded in the browser through a canvas. Tiles are prepared by
// scripts/explore-osm.mjs and served from /explore/terrain.

export type TerrainInfo = { z: number; x0: number; y0: number; nx: number; ny: number; url: string };

export class DEM {
  private constructor(
    private readonly info: TerrainInfo,
    private readonly data: Float32Array,
    private readonly w: number,
    private readonly h: number,
  ) {}

  static async load(info: TerrainInfo): Promise<DEM | null> {
    try {
      const w = info.nx * 256;
      const h = info.ny * 256;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      const jobs: Promise<void>[] = [];
      for (let i = 0; i < info.nx; i++) {
        for (let j = 0; j < info.ny; j++) {
          const url = info.url.replace("{z}", String(info.z)).replace("{x}", String(info.x0 + i)).replace("{y}", String(info.y0 + j));
          jobs.push(
            new Promise((done) => {
              const img = new Image();
              img.onload = () => {
                ctx.drawImage(img, i * 256, j * 256);
                done();
              };
              img.onerror = () => done();
              img.src = url;
            }),
          );
        }
      }
      await Promise.all(jobs);
      const px = ctx.getImageData(0, 0, w, h).data;
      const data = new Float32Array(w * h);
      for (let k = 0; k < w * h; k++) data[k] = px[k * 4]! * 256 + px[k * 4 + 1]! + px[k * 4 + 2]! / 256 - 32768;
      return new DEM(info, data, w, h);
    } catch {
      return null;
    }
  }

  /** Elevation in metres at a latitude/longitude (bilinear), or NaN outside. */
  at(lat: number, lon: number): number {
    const n = 2 ** this.info.z;
    const r = (lat * Math.PI) / 180;
    const gx = ((lon + 180) / 360) * n * 256 - this.info.x0 * 256;
    const gy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * 256 - this.info.y0 * 256;
    if (gx < 0 || gy < 0 || gx >= this.w - 1 || gy >= this.h - 1) return NaN;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const i = y0 * this.w + x0;
    const a = this.data[i]!;
    const b = this.data[i + 1]!;
    const c = this.data[i + this.w]!;
    const d = this.data[i + this.w + 1]!;
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
}
