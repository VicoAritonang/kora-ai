"use client";
// The city map: drag to wander, pinch or scroll to come closer, and every
// lit place is a door (its photograph in a brass ring). Hotels and places
// to eat are real (OpenStreetMap), dotted on the map, each with its walk to
// the mosque. Canvas 2D for the city, a few dozen DOM pins on top.
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExploreHotel, ExploreProfile } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { fmtDistance, metres, walkMinutes } from "@/features/story/build";
import { BANDS } from "@/features/story/draft";
import { placeStills, stillSrc } from "@/features/story/media";
import { useStory } from "@/features/story/store";
import type { HotelBand } from "@/features/story/types";
import { CityMap, type View } from "./cityMap";
import { hasRoom } from "./rooms";
import { Arch, ArchLine, Count, Rise } from "./ornament";
import { useWorld, type WorldCity } from "./store";

const cache = new Map<string, Promise<CityMap>>();
const loadMap = (c: WorldCity) => {
  const f = c === "MAK" ? "mak" : "med";
  if (!cache.has(f)) cache.set(f, CityMap.load(f));
  return cache.get(f)!;
};

const FOOD = new Set(["restaurant", "fast_food", "cafe", "food_court"]);
const RANK = ["mosque", "site", "mountain", "cemetery", "station", "miqat", "airport"];
const MIN_S = 0.06;
const MAX_S = 4;

export function bandOf(walk: number): HotelBand {
  return (Object.keys(BANDS) as HotelBand[]).find((b) => walk >= BANDS[b][0] && walk < BANDS[b][1]) ?? "value";
}

export function Atlas({ profile, onEnter, onEnterSpot }: { profile: ExploreProfile; onEnter: (place: string) => void; onEnterSpot: (id: string) => void }) {
  const t = useT();
  const { city, time, hotels, food, pick, spot } = useWorld();
  const [map, setMap] = useState<CityMap | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ cx: 0, cz: 0, s: 0.12 });
  const drawn = useRef<View>({ cx: 0, cz: 0, s: 0.12 });
  const size = useRef({ w: 1, h: 1, dpr: 1 });
  const version = useRef(0);
  const idle = useRef<number>(0);
  const [hint, setHint] = useState(true);

  useEffect(() => {
    let gone = false;
    setMap(null);
    void loadMap(city).then((m) => !gone && setMap(m));
    return () => {
      gone = true;
    };
  }, [city]);

  // Hotels and places to eat in map metres.
  const dots = useMemo(() => {
    if (!map) return { hotels: [] as { id: string; x: number; z: number }[], food: [] as { id: string; x: number; z: number }[] };
    return {
      hotels: profile.hotels.filter((h) => h.city === city).map((h) => ({ id: h.id, ...xz(map, h.lat, h.lon) })),
      food: profile.pois.filter((p) => p.city === city && FOOD.has(p.kind)).map((p) => ({ id: p.id, ...xz(map, p.lat, p.lon) })),
    };
  }, [map, profile, city]);

  const redraw = useCallback(() => {
    const c = canvas.current;
    if (!c || !map) return;
    const { w, h, dpr } = size.current;
    const ctx = c.getContext("2d")!;
    const v = view.current;
    map.draw(ctx, v, w, h, dpr, useWorld.getState().time);
    // Dots on top, in screen pixels.
    const st = useWorld.getState();
    const dot = (list: { id: string; x: number; z: number }[], fill: string, r: number, ring?: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const d of list) {
        ctx.moveTo(d.x + r / v.s, d.z);
        ctx.arc(d.x, d.z, r / v.s, 0, Math.PI * 2);
      }
      ctx.fill();
      if (ring) {
        ctx.strokeStyle = ring;
        ctx.lineWidth = 1 / v.s;
        ctx.stroke();
      }
    };
    if (st.food && v.s > 0.25) dot(dots.food, "rgba(255,138,76,.85)", v.s > 1 ? 3.2 : 2.2);
    if (st.hotels && v.s > 0.15) dot(dots.hotels, "rgba(255,214,140,.95)", v.s > 1 ? 3.6 : 2.4, "rgba(15,14,11,.7)");
    if (st.spot) {
      const d = [...dots.hotels, ...dots.food].find((x) => x.id === st.spot);
      if (d) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2 / v.s;
        ctx.beginPath();
        ctx.arc(d.x, d.z, 8 / v.s, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    drawn.current = { ...v };
    c.style.transform = "";
  }, [map, dots]);

  /** Moves the last frame to where the view is now; redraws when still. */
  const sync = useCallback(
    (redrawAfter = 110) => {
      version.current++;
      const c = canvas.current;
      if (!c) return;
      const v = view.current;
      const d = drawn.current;
      const { w, h } = size.current;
      const r = v.s / d.s;
      const tx = w / 2 + (d.cx - v.cx) * v.s - (r * w) / 2;
      const ty = h / 2 + (d.cz - v.cz) * v.s - (r * h) / 2;
      c.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${r})`;
      window.clearTimeout(idle.current);
      idle.current = window.setTimeout(redraw, redrawAfter);
    },
    [redraw],
  );

  const clamp = useCallback(() => {
    if (!map) return;
    const v = view.current;
    const b = map.bounds;
    v.s = Math.max(MIN_S, Math.min(MAX_S, v.s));
    v.cx = Math.max(b.x0, Math.min(b.x1, v.cx));
    v.cz = Math.max(b.z0, Math.min(b.z1, v.cz));
  }, [map]);

  // A flight: eased, redrawn every other frame.
  const fly = useRef<number>(0);
  const flyTo = useCallback(
    (to: View, ms = 1600) => {
      cancelAnimationFrame(fly.current);
      const from = { ...view.current };
      const t0 = performance.now();
      let n = 0;
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / ms);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        view.current = { cx: from.cx + (to.cx - from.cx) * e, cz: from.cz + (to.cz - from.cz) * e, s: Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e) };
        version.current++;
        if (n++ % 2 === 0 || k === 1) redraw();
        else sync(10000);
        if (k < 1) fly.current = requestAnimationFrame(step);
      };
      fly.current = requestAnimationFrame(step);
    },
    [redraw, sync],
  );

  // Size, first frame, and the arrival flight toward the mosque.
  useEffect(() => {
    const c = canvas.current;
    const el = host.current;
    if (!c || !el || !map) return;
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      size.current = { w, h, dpr };
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
      redraw();
    };
    const mosque = profile.places.find((p) => p.id === (city === "MAK" ? "haram" : "nabawi"))!;
    const [mx, mz] = map.proj.xz(mosque.lat, mosque.lon);
    view.current = { cx: mx, cz: mz, s: 0.07 };
    fit();
    const id = window.setTimeout(() => flyTo({ cx: mx, cz: mz + 120, s: Math.min(el.clientWidth, el.clientHeight) / 2600 }, 2600), 350);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => {
      window.clearTimeout(id);
      ro.disconnect();
      cancelAnimationFrame(fly.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  // The hour changes the ink; the layers change the dots.
  useEffect(() => redraw(), [time, hotels, food, spot, redraw]);

  // A place picked elsewhere (the journal, a card) flies there.
  useEffect(() => {
    if (!pick || !map) return;
    const p = profile.places.find((x) => x.id === pick);
    if (!p) return;
    const [x, z] = map.proj.xz(p.lat, p.lon);
    flyTo({ cx: x, cz: z + 90 / Math.max(view.current.s, 0.4), s: Math.min(1.2, Math.max(view.current.s, 0.45)) }, 1100);
  }, [pick, map, profile, flyTo]);

  // Pointer: drag to pan, two fingers to pinch, wheel to zoom at the cursor.
  useEffect(() => {
    const el = host.current;
    if (!el || !map) return;
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("[data-ui]")) return;
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      cancelAnimationFrame(fly.current);
      setHint(false);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      }
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const v = view.current;
      if (pts.size === 1) {
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        moved += Math.abs(dx) + Math.abs(dy);
        v.cx -= dx / v.s;
        v.cz -= dy / v.s;
      } else if (pts.size === 2) {
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (pinch) v.s *= d / pinch;
        pinch = d;
        moved += 10;
      }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      clamp();
      sync();
    };
    const up = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = 0;
      if (!p || moved > 6) return;
      // A tap: the nearest hotel or place to eat within reach.
      const r = el.getBoundingClientRect();
      const v = view.current;
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      const st = useWorld.getState();
      let best: { id: string; d: number } | null = null;
      const consider = (list: { id: string; x: number; z: number }[]) => {
        for (const d of list) {
          const px = size.current.w / 2 + (d.x - v.cx) * v.s;
          const pz = size.current.h / 2 + (d.z - v.cz) * v.s;
          const dist = Math.hypot(px - sx, pz - sy);
          if (dist < 16 && (!best || dist < best.d)) best = { id: d.id, d: dist };
        }
      };
      if (st.hotels && v.s > 0.15) consider(dots.hotels);
      if (st.food && v.s > 0.25) consider(dots.food);
      st.set({ spot: best ? (best as { id: string }).id : null, pick: null });
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const v = view.current;
      const sx = e.clientX - r.left - size.current.w / 2;
      const sy = e.clientY - r.top - size.current.h / 2;
      const wx = v.cx + sx / v.s;
      const wz = v.cz + sy / v.s;
      v.s *= Math.exp(-e.deltaY * 0.0016);
      clamp();
      v.cx = wx - sx / v.s;
      v.cz = wz - sy / v.s;
      clamp();
      setHint(false);
      sync(140);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [map, clamp, sync, dots]);

  useEffect(() => {
    const id = window.setTimeout(() => setHint(false), 9000);
    return () => window.clearTimeout(id);
  }, []);

  const zoom = (k: number) => {
    const v = view.current;
    flyTo({ ...v, s: Math.max(MIN_S, Math.min(MAX_S, v.s * k)) }, 450);
  };
  const centre = () => {
    if (!map) return;
    const mosque = profile.places.find((p) => p.id === (city === "MAK" ? "haram" : "nabawi"))!;
    const [mx, mz] = map.proj.xz(mosque.lat, mosque.lon);
    flyTo({ cx: mx, cz: mz, s: 0.9 }, 1200);
  };

  return (
    <div ref={host} data-cursor={t.world.cursorDrag} className="absolute inset-0 touch-none select-none overflow-hidden" style={{ background: "#0f0e0b", cursor: "grab" }}>
      <canvas ref={canvas} className="absolute left-0 top-0 origin-top-left" />
      <div className={`pointer-events-none absolute inset-0 transition-colors duration-1000 ${TINT[time]}`} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_100%_at_50%_45%,transparent_55%,rgba(0,0,0,.6))]" />
      {map && <Watermark profile={profile} map={map} view={view} version={version} size={size} city={city} />}
      {map && <Spots profile={profile} map={map} view={view} version={version} size={size} />}
      {map && <Pins profile={profile} map={map} view={view} version={version} size={size} onEnter={onEnter} />}
      {map && <Qibla profile={profile} map={map} view={view} version={version} size={size} />}
      {map && <Scale profile={profile} map={map} view={view} version={version} size={size} />}
      {!map && (
        <div className="absolute inset-0 grid place-items-center">
          <p className="font-mono text-[11px] uppercase tracking-[.2em] text-gold/80">{t.world.drawing}</p>
        </div>
      )}
      <AnimatePresence>
        {hint && map && (
          <motion.p className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 rounded-full bg-night/85 px-4 py-2 text-[12.5px] text-white/80 ring-1 ring-white/10" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {t.world.mapHint}
          </motion.p>
        )}
      </AnimatePresence>
      <div data-ui className="absolute bottom-6 right-4 z-10 flex flex-col gap-1.5 md:right-6">
        {[
          ["+", () => zoom(1.8)],
          ["−", () => zoom(1 / 1.8)],
          ["◎", centre],
        ].map(([l, f]) => (
          <button key={l as string} onClick={f as () => void} className="grid h-10 w-10 place-items-center rounded-full border border-white/12 bg-night/85 text-lg text-white/85 hover:border-gold hover:text-white" aria-label={l as string}>
            {l as string}
          </button>
        ))}
      </div>
      <PlaceCard profile={profile} onEnter={onEnter} />
      <SpotCard profile={profile} onEnter={onEnterSpot} />
      <p className="pointer-events-none absolute bottom-1 right-20 text-[10px] text-white/40">© OpenStreetMap contributors</p>
    </div>
  );
}

const TINT: Record<string, string> = {
  dawn: "bg-[linear-gradient(180deg,rgba(255,180,150,.10),transparent_60%)]",
  day: "bg-transparent",
  dusk: "bg-[linear-gradient(180deg,rgba(255,150,70,.12),transparent_60%)]",
  night: "bg-[linear-gradient(180deg,rgba(20,30,70,.25),transparent_70%)]",
};

function xz(map: CityMap, lat: number, lon: number) {
  const [x, z] = map.proj.xz(lat, lon);
  return { x, z };
}

// ----------------------------------------------------------------- pins --

/** Runs `fn` on animation frames whenever the map's view has changed. */
function useOnView(version: React.RefObject<number>, fn: () => void, deps: unknown[]) {
  useEffect(() => {
    let raf = 0;
    let seen = -1;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (seen === version.current) return;
      seen = version.current;
      fn();
    };
    tick();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

type Overlay = { profile: ExploreProfile; map: CityMap; view: React.RefObject<View>; version: React.RefObject<number>; size: React.RefObject<{ w: number; h: number }> };

function Pins({ profile, map, view, version, size, onEnter }: Overlay & { onEnter: (p: string) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const { city, pick, stamps } = useWorld();
  const mosque = city === "MAK" ? "haram" : "nabawi";
  const places = useMemo(
    () =>
      profile.places
        .filter((p) => p.city === city && p.kind !== "gate" && hasRoom(p.id))
        .map((p) => ({ p, ...xz(map, p.lat, p.lon), main: p.id === mosque }))
        // The mosque first, then the places people come for most.
        .sort((a, b) => Number(b.main) - Number(a.main) || RANK.indexOf(a.p.kind) - RANK.indexOf(b.p.kind)),
    [profile, city, map, mosque],
  );
  const els = useRef(new Map<string, HTMLButtonElement>());
  useOnView(
    version,
    () => {
      const v = view.current;
      const { w, h } = size.current;
      // A pin too close to one already shown waits until the map comes closer.
      const shown: [number, number][] = [];
      for (const it of places) {
        const el = els.current.get(it.p.id);
        if (!el) continue;
        const x = w / 2 + (it.x - v.cx) * v.s;
        const y = h / 2 + (it.z - v.cz) * v.s;
        const room = shown.every(([sx, sy]) => Math.abs(sx - x) > 110 || Math.abs(sy - y) > 96);
        const show = (it.main || v.s > 0.16 || (v.s > 0.08 && ["mountain", "mosque", "site"].includes(it.p.kind))) && room;
        const off = x < -90 || y < -90 || x > w + 90 || y > h + 90;
        if (show && !off) shown.push([x, y]);
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        el.style.opacity = show && !off ? "1" : "0";
        el.style.pointerEvents = show && !off ? "auto" : "none";
      }
    },
    [places],
  );
  return (
    <div className="pointer-events-none absolute inset-0">
      {places.map(({ p, main }) => {
        const stills = placeStills(p.id, p.city).ids;
        const visited = stamps.includes(p.id);
        const W = main ? 62 : 44;
        const picked = pick === p.id;
        return (
          <button
            key={p.id}
            data-ui
            data-cursor={t.world.cursorLook}
            ref={(el) => {
              if (el) els.current.set(p.id, el);
              else els.current.delete(p.id);
            }}
            onClick={() => useWorld.getState().set({ pick: p.id, spot: null })}
            onDoubleClick={() => onEnter(p.id)}
            className="group absolute left-0 top-0 transition-opacity duration-500"
            style={{ opacity: 0 }}
          >
            {/* The pin stands on its spot: an arch, its foot at the place. */}
            <span className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center pb-1">
              <span className="relative block transition-transform duration-500 ease-out group-hover:-translate-y-1.5" style={{ width: W, height: W * 1.32 }}>
                {/* Two more pictures fan out behind it on hover. */}
                {stills.slice(1, 3).map((s, k) => (
                  <Arch key={s} className={`absolute inset-0 opacity-0 shadow-xl transition-all duration-500 ease-out group-hover:opacity-100 ${k ? "group-hover:translate-x-[42%] group-hover:rotate-[14deg]" : "group-hover:-translate-x-[42%] group-hover:-rotate-[14deg]"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={stillSrc(s, true)} alt="" className="h-full w-full object-cover" loading="lazy" draggable={false} />
                  </Arch>
                ))}
                {!visited && (
                  <span className="world-pulse absolute inset-0 text-gold">
                    <ArchLine width={1.6} />
                  </span>
                )}
                <Arch className="absolute inset-0 bg-night shadow-[0_12px_30px_-8px_rgba(0,0,0,.95)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={stillSrc(stills[0]!, true)} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" loading="lazy" decoding="async" draggable={false} />
                </Arch>
                <span className={`absolute inset-0 ${picked ? "text-white" : "text-gold"}`}>
                  <ArchLine width={picked ? 2.4 : 1.6} />
                </span>
                {visited && <span className="absolute -right-1.5 top-1/3 grid h-5 w-5 place-items-center rounded-full bg-gold text-[10px] font-bold text-night ring-2 ring-night">✓</span>}
              </span>
              <span className="mt-1 h-2 w-px bg-gold" />
              <span className={`mt-0.5 whitespace-nowrap rounded-full bg-night/90 px-2.5 py-0.5 font-display tracking-[-0.01em] text-white ring-1 ring-gold/25 ${main ? "text-[15px]" : "text-[12.5px]"}`}>
                {locale === "id" ? p.name.id : p.name.en}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The life around the landmarks: markets, malls, museums, parks, and the
 * best hotels on the courtyard. Small brass diamonds, named, appearing as
 * the map comes closer. */
function Spots({ profile, map, view, version, size }: Overlay) {
  const { locale } = useLocale();
  const { city, spot } = useWorld();
  const items = useMemo(() => {
    const pub = profile.pois
      .filter((p) => p.city === city && ["mall", "attraction", "park"].includes(p.kind) && p.name.en)
      .map((p) => ({ id: p.id, name: p.name.en, kind: p.kind as string, ...xz(map, p.lat, p.lon), min: p.kind === "park" ? 0.7 : 0.35 }));
    const top = profile.hotels
      .filter((h) => h.city === city && h.stars >= 5 && h.walk_m <= 450)
      .map((h) => ({ id: h.id, name: h.name, kind: "hotel", ...xz(map, h.lat, h.lon), min: 0.8 }));
    return [...pub, ...top];
  }, [profile, city, map]);
  const els = useRef(new Map<string, HTMLButtonElement>());
  useOnView(
    version,
    () => {
      const v = view.current;
      const { w, h } = size.current;
      const shown: [number, number][] = [];
      for (const it of items) {
        const el = els.current.get(it.id);
        if (!el) continue;
        const x = w / 2 + (it.x - v.cx) * v.s;
        const y = h / 2 + (it.z - v.cz) * v.s;
        const room = shown.every(([sx, sy]) => Math.abs(sx - x) > 120 || Math.abs(sy - y) > 30);
        const show = v.s >= it.min && room && x > -60 && y > -60 && x < w + 60 && y < h + 60;
        if (show) shown.push([x, y]);
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        el.style.opacity = show ? "1" : "0";
        el.style.pointerEvents = show ? "auto" : "none";
      }
    },
    [items],
  );
  const GLYPH: Record<string, string> = { mall: "◇", attraction: "✦", park: "❀", hotel: "★" };
  return (
    <div className="pointer-events-none absolute inset-0">
      {items.map((it) => (
        <button
          key={it.id}
          data-ui
          data-cursor={locale === "id" ? "Lihat" : "Look"}
          ref={(el) => {
            if (el) els.current.set(it.id, el);
            else els.current.delete(it.id);
          }}
          onClick={() => useWorld.getState().set({ spot: it.id, pick: null })}
          className="group absolute left-0 top-0 transition-opacity duration-500"
          style={{ opacity: 0 }}
        >
          <span className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap">
            <span className={`grid h-5 w-5 rotate-45 place-items-center border bg-night/90 transition group-hover:scale-125 ${spot === it.id ? "border-white" : "border-gold"}`}>
              <span className="-rotate-45 text-[9px] text-gold">{GLYPH[it.kind] ?? "◇"}</span>
            </span>
            <span className="rounded-full bg-night/80 px-2 py-0.5 text-[11px] text-white/85 ring-1 ring-white/10 transition group-hover:text-white">{it.name}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------- the map's instruments --

const KAABA: [number, number] = [21.422487, 39.826206];

/** Bearing in degrees from a to b (0 = north, clockwise). */
export function bearing(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

/** A compass whose needle points to the Kaaba from wherever the map is. */
function Qibla({ map, view, version }: Overlay) {
  const t = useT();
  const { locale } = useLocale();
  const needle = useRef<SVGGElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  useOnView(
    version,
    () => {
      const v = view.current;
      const here = map.proj.ll(v.cx, v.cz);
      const deg = bearing(here, KAABA);
      const d = metres(here, KAABA);
      if (needle.current) needle.current.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      if (label.current) label.current.textContent = d < 60 ? t.world.qiblaHere : `${Math.round(deg)}° · ${fmtDistance(d, locale)}`;
    },
    [map, locale],
  );
  return (
    <div data-ui className="pointer-events-none absolute left-3 top-[132px] z-10 hidden items-center gap-3 md:left-6 md:flex">
      <svg viewBox="-50 -50 100 100" className="h-[86px] w-[86px] text-gold" aria-hidden>
        <circle r="46" fill="rgba(15,14,11,.85)" stroke="currentColor" strokeOpacity=".5" />
        <circle r="38" fill="none" stroke="currentColor" strokeOpacity=".2" />
        {Array.from({ length: 36 }, (_, i) => (
          <line key={i} x1="0" y1={i % 9 === 0 ? -46 : -43} x2="0" y2="-40" stroke="currentColor" strokeOpacity={i % 9 === 0 ? 0.9 : 0.35} transform={`rotate(${i * 10})`} />
        ))}
        <text y="-25" textAnchor="middle" fontSize="11" fill="#fff" fontFamily="var(--font-mono)">
          N
        </text>
        <g ref={needle} style={{ transition: "transform .6s cubic-bezier(.22,1,.36,1)" }}>
          <path d="M0,-34 L5,0 L0,6 L-5,0 Z" fill="currentColor" />
          <path d="M0,6 L4,0 L0,24 L-4,0 Z" fill="rgba(255,255,255,.25)" />
          <rect x="-4" y="-44" width="8" height="8" fill="#0b0a08" stroke="currentColor" strokeWidth="1" />
        </g>
        <circle r="3" fill="#0f0e0b" stroke="currentColor" />
      </svg>
      <span className="rounded-full bg-night/85 px-3 py-1.5 ring-1 ring-white/10">
        <span className="block font-mono text-[9.5px] uppercase tracking-[.18em] text-gold">{t.world.qibla}</span>
        <span ref={label} className="block text-[12.5px] text-white/85 tnum" />
      </span>
    </div>
  );
}

const NICE = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

function Scale({ view, version }: Overlay) {
  const { locale } = useLocale();
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  useOnView(
    version,
    () => {
      const s = view.current.s;
      const m = [...NICE].reverse().find((n) => n * s <= 130) ?? 10;
      if (bar.current) bar.current.style.width = `${(m * s).toFixed(0)}px`;
      if (label.current) label.current.textContent = fmtDistance(m, locale);
    },
    [locale],
  );
  return (
    <div className="pointer-events-none absolute bottom-7 left-1/2 z-10 hidden -translate-x-1/2 flex-col items-center md:flex">
      <span ref={label} className="font-mono text-[10px] text-white/60" />
      <div ref={bar} className="mt-1 h-1.5 border-x border-b border-white/60" />
    </div>
  );
}

/** The city's name in Arabic, outlined and enormous, drifting behind the
 * pins more slowly than the map (depth). */
function Watermark({ map, view, version, city }: Overlay & { city: WorldCity }) {
  const el = useRef<HTMLParagraphElement>(null);
  const anchor = useMemo(() => map.proj.xz(...(city === "MAK" ? KAABA : ([24.4684, 39.6112] as [number, number]))), [map, city]);
  useOnView(
    version,
    () => {
      const v = view.current;
      const x = (anchor[0] - v.cx) * v.s * 0.25;
      const y = (anchor[1] - v.cz) * v.s * 0.25;
      if (el.current) el.current.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0)`;
    },
    [anchor],
  );
  return (
    <p ref={el} className="font-arabic w-outline pointer-events-none absolute left-1/2 top-[46%] whitespace-nowrap text-[26vw] leading-none [--w-stroke:rgba(207,178,127,.16)]" dir="rtl" aria-hidden>
      {city === "MAK" ? "مكة المكرمة" : "المدينة المنورة"}
    </p>
  );
}

// ---------------------------------------------------------------- cards --

function PlaceCard({ profile, onEnter }: { profile: ExploreProfile; onEnter: (p: string) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const { pick, city, stamps } = useWorld();
  const draft = useStory((s) => s.draft);
  const p = pick ? profile.places.find((x) => x.id === pick) : undefined;
  const mosque = profile.places.find((x) => x.id === (city === "MAK" ? "haram" : "nabawi"));
  const L = (x: { en: string; id: string }) => (locale === "id" ? x.id : x.en);
  const stills = p ? placeStills(p.id, p.city).ids : [];
  const d = p && mosque && mosque.id !== p.id ? metres([mosque.lat, mosque.lon], [p.lat, p.lon]) : 0;
  return (
    <AnimatePresence>
      {p && (
        <motion.aside
          key={p.id}
          data-ui
          className="absolute bottom-3 left-3 right-3 z-20 md:bottom-6 md:left-6 md:right-auto md:w-[440px]"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="story-panel relative mt-24 rounded-[26px] px-5 pb-5 pt-5 md:mt-32">
            {/* The pictures stand on the card, breaking out of its top edge. */}
            <div className="absolute -top-24 left-5 flex items-end md:-top-32">
              {stills.slice(0, 3).map((s, k) => (
                <motion.div
                  key={s}
                  className={k ? "-ml-10" : ""}
                  style={{ zIndex: 3 - k }}
                  initial={{ y: 30, rotate: 0, opacity: 0 }}
                  animate={{ y: k * 10, rotate: k * 7, opacity: 1 }}
                  transition={{ delay: 0.1 + k * 0.08, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="relative" style={{ width: k ? 84 : 118, height: k ? 112 : 158 }}>
                    <Arch className="absolute inset-0 shadow-2xl">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={stillSrc(s, true)} alt="" className="h-full w-full object-cover" />
                    </Arch>
                    <span className="absolute inset-0 text-gold">
                      <ArchLine width={1.4} />
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>
            <button onClick={() => useWorld.getState().set({ pick: null })} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label={t.close}>
              ✕
            </button>
            {d > 0 && (
              <div className="absolute right-5 top-12 text-right">
                <p className="font-display text-[44px] leading-none tracking-[-0.04em] text-gold">
                  <Count value={d < 1000 ? d : d / 1000} format={(n) => (d < 1000 ? String(Math.round(n / 10) * 10) : n.toFixed(1).replace(".", locale === "id" ? "," : "."))} />
                  <span className="ml-1 text-[15px] text-white/60">{d < 1000 ? "m" : "km"}</span>
                </p>
                <p className="mt-1 max-w-[9rem] text-[10.5px] leading-tight text-white/45">{t.world.fromMosqueShort(L(mosque!.name))}</p>
              </div>
            )}
            <p className="mt-10 font-mono text-[10px] uppercase tracking-[.18em] text-gold md:mt-14">
              {t.explore.kinds[p.kind] ?? p.kind}
              {stamps.includes(p.id) ? ` · ✓ ${t.world.visited}` : ""}
            </p>
            <h3 className="mt-1 max-w-[16rem] font-display text-[clamp(1.9rem,3vw,2.5rem)] leading-[1] tracking-[-0.03em]">
              <Rise text={L(p.name)} stagger={0.05} />
            </h3>
            {p.arabic && <p className="font-arabic mt-1 text-[19px] text-white/55" dir="rtl">{p.arabic}</p>}
            <p className="mt-3 text-[14.5px] leading-relaxed text-white/80">{L(p.summary)}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button data-cursor={t.world.cursorEnter} onClick={() => onEnter(p.id)} className="group relative overflow-hidden rounded-full bg-paper px-5 py-2.5 text-[14px] font-medium text-ink">
                <span className="absolute inset-0 -translate-x-full bg-gold transition-transform duration-500 group-hover:translate-x-0" />
                <span className="relative">{t.world.stepIn} →</span>
              </button>
              <button onClick={() => useStory.getState().wish(p.id)} className={`rounded-full border px-4 py-2.5 text-[13px] transition ${draft.wishes.includes(p.id) ? "border-gold bg-gold text-night" : "border-white/20 text-white/80 hover:border-gold"}`}>
                {draft.wishes.includes(p.id) ? `♥ ${t.story.wished}` : `♡ ${t.story.wish}`}
              </button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function SpotCard({ profile, onEnter }: { profile: ExploreProfile; onEnter: (id: string) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const { spot, city } = useWorld();
  const draft = useStory((s) => s.draft);
  const hotel: ExploreHotel | undefined = spot ? profile.hotels.find((h) => h.id === spot) : undefined;
  const poi = spot && !hotel ? profile.pois.find((p) => p.id === spot) : undefined;
  if (!hotel && !poi) return null;
  const cityName = city === "MAK" ? "Makkah" : "Madinah";
  const mine = hotel && draft.hotels[city]?.name === hotel.name;
  const pics = hotel?.supplier?.mode === "live" ? (hotel.supplier.images ?? []) : [];
  return (
    <motion.aside
      key={spot}
      data-ui
      className="story-panel absolute bottom-3 left-3 right-3 z-20 rounded-[22px] p-5 md:bottom-6 md:left-6 md:right-auto md:w-[380px]"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <button onClick={() => useWorld.getState().set({ spot: null })} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label={t.close}>
        ✕
      </button>
      {hotel && (
        <>
          {pics[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pics[0]} alt="" className="mb-3 h-36 w-full rounded-2xl object-cover" />
          )}
          <p className="font-mono text-[10px] uppercase tracking-[.16em] text-gold">{t.explore.kinds.hotel}{hotel.area ? ` · ${hotel.area}` : ""}</p>
          <h3 className="mt-1 pr-8 font-display text-[24px] leading-tight tracking-[-0.02em]">{hotel.name}</h3>
          {hotel.name_ar && hotel.name_ar !== hotel.name && <p className="font-arabic text-[17px] text-white/55" dir="rtl">{hotel.name_ar}</p>}
          <div className="mt-3 flex items-end gap-4">
            <p className="font-display text-[34px] leading-none tracking-[-0.02em]">{walkMinutes(hotel.walk_m)}<span className="ml-1 text-[15px] text-white/60">{locale === "id" ? "menit" : "min"}</span></p>
            <p className="pb-1 text-[12.5px] text-white/60">
              {t.world.toTheMosque(fmtDistance(hotel.walk_m, locale))}
              {hotel.estimated ? ` · ${t.story.estimateNote}` : ""}
              <br />
              {hotel.stars ? `${t.story.starsN(hotel.stars)} · ` : ""}
              {t.story.bands[bandOf(hotel.walk_m)]}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button data-cursor={t.world.cursorEnter} onClick={() => onEnter(hotel.id)} className="group relative overflow-hidden rounded-full bg-paper px-5 py-2.5 text-[14px] font-medium text-ink">
              <span className="absolute inset-0 -translate-x-full bg-gold transition-transform duration-500 group-hover:translate-x-0" />
              <span className="relative">{t.world.stepIn} →</span>
            </button>
            <button
              onClick={() => useStory.getState().patch({ hotel: { city, band: bandOf(hotel.walk_m), name: hotel.name, walk_m: hotel.walk_m } })}
              className={`rounded-full border px-4 py-2.5 text-[13px] transition ${mine ? "border-gold bg-gold text-night" : "border-white/20 text-white/85 hover:border-gold"}`}
            >
              {mine ? `✓ ${t.world.myHotel}` : t.world.chooseHotel(cityName)}
            </button>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-white/40">{t.story.priceLater}</p>
        </>
      )}
      {poi && (
        <>
          <p className="font-mono text-[10px] uppercase tracking-[.16em] text-gold">{t.explore.kinds[poi.kind] ?? poi.kind}</p>
          <h3 className="mt-1 pr-8 font-display text-[24px] leading-tight tracking-[-0.02em]">{poi.name.en || poi.name.ar}</h3>
          {poi.food && <p className="mt-2 text-[14px] text-white/85">{locale === "id" ? poi.food.id : poi.food.en}</p>}
          {poi.price && (
            <p className="mt-2 font-display text-[22px]">
              SAR {poi.price[0]}–{poi.price[1]} <span className="text-[12px] text-white/55">{t.explore.perPerson} · {t.story.estimateNote}</span>
            </p>
          )}
          {poi.mosque_edge_m !== undefined && <p className="mt-2 text-[12.5px] text-white/60">{t.explore.edge(poi.mosque_edge_m)}</p>}
          <button data-cursor={t.world.cursorEnter} onClick={() => onEnter(poi.id)} className="group relative mt-4 overflow-hidden rounded-full bg-paper px-5 py-2.5 text-[14px] font-medium text-ink">
            <span className="absolute inset-0 -translate-x-full bg-gold transition-transform duration-500 group-hover:translate-x-0" />
            <span className="relative">{t.world.stepIn} →</span>
          </button>
          <p className="mt-3 text-[11px] text-white/40">{poi.food ? t.explore.priceNote : t.explore.osmSource}</p>
        </>
      )}
    </motion.aside>
  );
}
