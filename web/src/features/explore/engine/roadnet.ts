// The city's street network as a graph, for drawing routes along the real
// streets instead of a straight line. OSM ways share their junction nodes,
// so the network connects where the streets meet. The route is only the
// drawing: distances and minutes on the card stay the API's numbers.
import type { CityGeo } from "./city";

export type NetMode = "walk" | "car";

// Cost per metre by street type (Infinity: not used in that mode). Walking
// prefers walkways and avoids fast roads; driving prefers main roads.
const WALK: Record<string, number> = {
  motorway: Infinity, trunk: 1.6, primary: 1.15, secondary: 1.05, tertiary: 1, residential: 1, unclassified: 1, living_street: 0.95,
  service: 1, pedestrian: 0.85, footway: 0.85, steps: 1.1,
};
const CAR: Record<string, number> = {
  motorway: 0.7, trunk: 0.72, primary: 0.8, secondary: 0.85, tertiary: 0.9, residential: 1.15, unclassified: 1.15, living_street: 1.4,
  service: 1.4, pedestrian: Infinity, footway: Infinity, steps: Infinity,
};

class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(node: number, key: number) {
    const k = this.k;
    const v = this.v;
    let i = k.length;
    k.push(key);
    v.push(node);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= key) break;
      k[i] = k[p]!;
      v[i] = v[p]!;
      i = p;
    }
    k[i] = key;
    v[i] = node;
  }
  pop(): number {
    const k = this.k;
    const v = this.v;
    const top = v[0]!;
    const lk = k.pop()!;
    const lv = v.pop()!;
    const n = k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1]! < k[c]!) c++;
        if (k[c]! >= lk) break;
        k[i] = k[c]!;
        v[i] = v[c]!;
        i = c;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return top;
  }
}

export class RoadNet {
  private readonly x: Float64Array;
  private readonly z: Float64Array;
  private readonly start: Int32Array;
  private readonly to: Int32Array;
  private readonly len: Float32Array;
  private readonly kind: Uint8Array;
  private readonly kinds: string[];
  private readonly cells = new Map<string, number[]>();
  private readonly comp: Record<NetMode, Int32Array>;
  private static readonly CELL = 80;

  private constructor(nodes: [number, number][], edges: [number, number, number, number][], kinds: string[]) {
    const n = nodes.length;
    this.x = Float64Array.from(nodes, (p) => p[0]);
    this.z = Float64Array.from(nodes, (p) => p[1]);
    this.kinds = kinds;
    const deg = new Int32Array(n + 1);
    for (const [a, b] of edges) {
      deg[a]!++;
      deg[b]!++;
    }
    this.start = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) this.start[i + 1] = this.start[i]! + deg[i]!;
    const fill = this.start.slice(0, n);
    const m = this.start[n]!;
    this.to = new Int32Array(m);
    this.len = new Float32Array(m);
    this.kind = new Uint8Array(m);
    for (const [a, b, l, k] of edges) {
      for (const [p, q] of [[a, b], [b, a]] as const) {
        const e = fill[p]!++;
        this.to[e] = q;
        this.len[e] = l;
        this.kind[e] = k;
      }
    }
    for (let i = 0; i < n; i++) {
      const key = this.cellKey(this.x[i]!, this.z[i]!);
      const list = this.cells.get(key);
      if (list) list.push(i);
      else this.cells.set(key, [i]);
    }
    this.comp = { walk: this.components("walk"), car: this.components("car") };
  }

  /** The graph of a city's streets (coordinates are the scene's metres). */
  static build(geo: CityGeo): RoadNet | null {
    const ids = new Map<number, number>();
    const nodes: [number, number][] = [];
    const edges: [number, number, number, number][] = [];
    const kinds: string[] = [];
    const kindIx = new Map<string, number>();
    for (const r of geo.roads) {
      let k = kindIx.get(r.t);
      if (k === undefined) {
        k = kinds.length;
        kinds.push(r.t);
        kindIx.set(r.t, k);
      }
      let prev = -1;
      for (let i = 0; i < r.p.length; i += 2) {
        // Coordinates are integers (decimetres): one key per shared node.
        const key = r.p[i]! * 1e6 + r.p[i + 1]!;
        let id = ids.get(key);
        if (id === undefined) {
          id = nodes.length;
          ids.set(key, id);
          nodes.push([r.p[i]! / 10, r.p[i + 1]! / 10]);
        }
        if (prev >= 0 && prev !== id) {
          const [ax, az] = nodes[prev]!;
          const [bx, bz] = nodes[id]!;
          edges.push([prev, id, Math.hypot(bx - ax, bz - az), k]);
        }
        prev = id;
      }
    }
    return nodes.length > 1 ? new RoadNet(nodes, edges, kinds) : null;
  }

  private cellKey(x: number, z: number) {
    return `${Math.floor(x / RoadNet.CELL)},${Math.floor(z / RoadNet.CELL)}`;
  }

  private cost(e: number, mode: NetMode) {
    const f = (mode === "walk" ? WALK : CAR)[this.kinds[this.kind[e]!]!] ?? 1.2;
    return this.len[e]! * f;
  }

  private components(mode: NetMode): Int32Array {
    const n = this.x.length;
    const c = new Int32Array(n).fill(-1);
    let id = 0;
    const stack: number[] = [];
    for (let s = 0; s < n; s++) {
      if (c[s] !== -1) continue;
      c[s] = id;
      stack.push(s);
      while (stack.length) {
        const v = stack.pop()!;
        for (let e = this.start[v]!; e < this.start[v + 1]!; e++) {
          if (!Number.isFinite(this.cost(e, mode))) continue;
          const w = this.to[e]!;
          if (c[w] === -1) {
            c[w] = id;
            stack.push(w);
          }
        }
      }
      id++;
    }
    return c;
  }

  /** Nodes within `reach` metres of a point, nearest first, that the mode
   * can use. */
  private near(x: number, z: number, reach: number, mode: NetMode): number[] {
    const r = Math.ceil(reach / RoadNet.CELL);
    const cx = Math.floor(x / RoadNet.CELL);
    const cz = Math.floor(z / RoadNet.CELL);
    const out: [number, number][] = [];
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        for (const v of this.cells.get(`${cx + i},${cz + j}`) ?? []) {
          const d = Math.hypot(this.x[v]! - x, this.z[v]! - z);
          if (d > reach) continue;
          let usable = false;
          for (let e = this.start[v]!; e < this.start[v + 1]! && !usable; e++) usable = Number.isFinite(this.cost(e, mode));
          if (usable) out.push([d, v]);
        }
      }
    }
    return out.sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  }

  /** The street route between two points, or null when either end is too
   * far from the network (then the caller keeps its own line). */
  route(from: [number, number], to: [number, number], mode: NetMode, reach = 350): [number, number][] | null {
    const A = this.near(from[0], from[1], reach, mode).slice(0, 12);
    const B = this.near(to[0], to[1], reach, mode).slice(0, 12);
    const comp = this.comp[mode];
    let s = -1;
    let t = -1;
    // The nearest pair of snaps that lie on the same connected network.
    outer: for (const a of A) {
      for (const b of B) {
        if (comp[a] === comp[b]) {
          s = a;
          t = b;
          break outer;
        }
      }
    }
    if (s < 0 || t < 0) return null;
    const path = this.astar(s, t, mode);
    if (!path) return null;
    const pts: [number, number][] = [from];
    for (const v of path) pts.push([this.x[v]!, this.z[v]!]);
    pts.push(to);
    return pts;
  }

  private astar(s: number, t: number, mode: NetMode): number[] | null {
    const n = this.x.length;
    const g = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n);
    const minF = mode === "walk" ? 0.85 : 0.7;
    const tx = this.x[t]!;
    const tz = this.z[t]!;
    const h = (v: number) => Math.hypot(this.x[v]! - tx, this.z[v]! - tz) * minF;
    const open = new Heap();
    g[s] = 0;
    open.push(s, h(s));
    while (open.size) {
      const v = open.pop();
      if (done[v]) continue;
      if (v === t) break;
      done[v] = 1;
      for (let e = this.start[v]!; e < this.start[v + 1]!; e++) {
        const c = this.cost(e, mode);
        if (!Number.isFinite(c)) continue;
        const w = this.to[e]!;
        const ng = g[v]! + c;
        if (ng < g[w]!) {
          g[w] = ng;
          prev[w] = v;
          open.push(w, ng + h(w));
        }
      }
    }
    if (!Number.isFinite(g[t]!)) return null;
    const out: number[] = [];
    for (let v = t; v !== -1; v = prev[v]!) out.push(v);
    return out.reverse();
  }
}
