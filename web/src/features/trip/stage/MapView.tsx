"use client";
// The city under the scenes: the engraved night map (Canvas 2D) with a
// camera that flies. A scene names where the camera should be (`target`);
// the camera eases there (zooming in log space, so a fall from the whole
// region onto one street reads as one move), redrawing the canvas on each
// frame of the flight and never while it rests. Everything a scene draws on
// the map (routes, hotels, places) is an SVG layer given in screen pixels
// through `screen`, re-rendered as the camera moves.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CityMap, View } from "@/features/world/cityMap";
import type { RoadNet } from "@/features/explore/engine/roadnet";
import { cityMap } from "@/features/lite/journey/maps";
import type { City } from "@/features/lite/pack";

export type Pt = [number, number];
export type { View };

export type MapCtx = {
  map: CityMap;
  net: RoadNet | null;
  view: View;
  w: number;
  h: number;
  /** lat/lon → screen pixels. */
  at: (geo: [number, number]) => Pt;
  /** Local metres → screen pixels. */
  screen: (p: Pt) => Pt;
};

/** Free space for the map between the panels, in pixels. */
export type Box = { l: number; r: number; t: number; b: number };

/** A camera that shows the given local points inside the free box. */
export function fit(points: Pt[], w: number, h: number, box: Box, opts: { min?: number; max?: number; pad?: number } = {}): View {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const aw = Math.max(120, w - box.l - box.r);
  const ah = Math.max(120, h - box.t - box.b);
  const pad = opts.pad ?? 0.72;
  const span = Math.max(opts.min ?? 160, 1);
  const s = Math.min(opts.max ?? 4, Math.min(aw / Math.max(x1 - x0, span), ah / Math.max(z1 - z0, span)) * pad);
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  return { cx: mx - (box.l + aw / 2 - w / 2) / s, cz: mz - (box.t + ah / 2 - h / 2) / s, s };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function useScreen() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

export function MapView({
  city,
  target,
  intro,
  ms = 1600,
  onLoad,
  children,
}: {
  city: City;
  /** Where the camera should be, given the loaded map and the screen. */
  target: (m: { map: CityMap; w: number; h: number }) => View | null;
  /** Where the camera starts (a fall from above); omit to start at target. */
  intro?: (m: { map: CityMap; w: number; h: number }) => View;
  ms?: number;
  onLoad?: (l: { map: CityMap; net: RoadNet | null }) => void;
  children?: (m: MapCtx) => ReactNode;
}) {
  const { w, h } = useScreen();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState<{ map: CityMap; net: RoadNet | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const viewRef = useRef<View | null>(null);

  useEffect(() => {
    let live = true;
    cityMap(city)
      .then((l) => {
        if (!live) return;
        setLoaded(l);
        onLoad?.(l);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  const goal = loaded && w ? target({ map: loaded.map, w, h }) : null;
  const goalKey = goal ? `${goal.cx.toFixed(1)},${goal.cz.toFixed(1)},${goal.s.toFixed(4)}` : "";

  // Fly to the goal.
  useEffect(() => {
    if (!goal || !loaded) return;
    const from = viewRef.current ?? (intro ? intro({ map: loaded.map, w, h }) : goal);
    if (!viewRef.current && !intro) {
      viewRef.current = goal;
      setView(goal);
      return;
    }
    const start = performance.now();
    const far = Math.abs(Math.log(goal.s / from.s));
    const dur = Math.max(600, Math.min(3200, ms * (0.6 + far * 0.25)));
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const k = ease(t);
      // Zoom in log space; the centre follows the zoom so the goal stays put.
      const s = Math.exp(Math.log(from.s) + (Math.log(goal.s) - Math.log(from.s)) * k);
      const v = { cx: from.cx + (goal.cx - from.cx) * k, cz: from.cz + (goal.cz - from.cz) * k, s };
      viewRef.current = v;
      setView(v);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalKey, loaded]);

  // Draw.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !loaded || !view || !w) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const ctx = c.getContext("2d");
    if (ctx) loaded.map.draw(ctx, view, w, h, dpr, "night");
  }, [loaded, view, w, h]);

  const ctx = useMemo<MapCtx | null>(() => {
    if (!loaded || !view) return null;
    const screen = (p: Pt): Pt => [(p[0] - view.cx) * view.s + w / 2, (p[1] - view.cz) * view.s + h / 2];
    return { ...loaded, view, w, h, screen, at: (g) => screen(loaded.map.proj.xz(g[0], g[1])) };
  }, [loaded, view, w, h]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0c0c0e]">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      {failed && <p className="absolute inset-0 grid place-items-center text-[14px] text-white/50">—</p>}
      {ctx && children && (
        <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${w} ${h}`}>
          {children(ctx)}
        </svg>
      )}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_80%_at_50%_50%,transparent_55%,rgba(12,12,14,.75))]" />
    </div>
  );
}

/** An SVG path through screen points. */
export const pathOf = (pts: Pt[]) => (pts.length ? `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}` : "");

/** A drive drawn as a gentle bow between two screen points. */
export function bow(a: Pt, b: Pt, k = 0.18): string {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  return `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${(mx - dy * k).toFixed(1)},${(my + dx * k).toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`;
}
