"use client";
// The walk from a stay, lived on the city map. The engraved night map of
// the city (Canvas 2D, drawn once) holds still; on it the way from the
// hotel's door to the mosque's gate (or to any place nearby) is marked in
// gold along the real streets, and a light walks it. Beside the map, cards
// follow the walk: on the left what it is (minutes, the gate, the steps,
// Rihla's tip), on the right what you see (the street, the places you pass
// on your left and right). Nothing to learn: it plays by itself.
//
// Cost: one canvas draw when the size changes; the walk itself moves an SVG
// stroke and one dot (compositor work). No WebGL.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import type { CityMap } from "@/features/world/cityMap";
import { cityMap } from "./maps";
import { alongside, gateFor, GROUPS, heroOf, media, placeOf, say, stayOf, still, type Near, type Spot, type Stay } from "../pack";
import { COPY } from "./copy";
import { useJourney } from "./store";
import { WALK } from "./walkCopy";

type Pt = [number, number];

const TRUTH = { own: null, building: COPY.building, nearby: COPY.nearby, illustration: COPY.illustration } as const;

export function WalkView({ stayId, to }: { stayId: string; to?: string }) {
  const s = stayOf(stayId);
  if (!s) return null;
  return <Walk key={`${stayId}-${to ?? "gate"}`} s={s} to={to} />;
}

function Walk({ s, to }: { s: Stay; to?: string }) {
  const { locale } = useLocale();
  const set = useJourney.getState().set;
  const from = useJourney((x) => x.from);
  const gate = useMemo(() => gateFor(s), [s]);
  const target: Near = useMemo(() => placeOf(to, s.geo) ?? placeOf(gate.id, s.geo)!, [to, s, gate]);
  const toGate = !to || to === gate.id;
  // The headline numbers: the stay's own (as everywhere else in Niyvaru)
  // for the mosque; the street estimate for any other place.
  const min = toGate ? s.walk.min : target.min;
  const metres = toGate ? s.walk.m : target.m;

  const canvas = useRef<HTMLCanvasElement>(null);
  const [geo, setGeo] = useState<{ map: CityMap; route: Pt[]; passing: ReturnType<typeof alongside> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // The map and the route.
  useEffect(() => {
    let live = true;
    cityMap(s.city)
      .then(({ map, net }) => {
        if (!live) return;
        const a = map.proj.xz(s.geo[0], s.geo[1]);
        const b = map.proj.xz(target.geo[0], target.geo[1]);
        const route = net?.route(a, b, "walk", 420) ?? [a, b];
        setGeo({ map, route, passing: alongside(route, map.proj.xz, s.city, 55).filter((p) => p.spot.id !== target.id) });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [s, target]);

  useEffect(() => {
    const fit = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // The view: the route fills the space the cards leave free.
  const small = size.w < 1024;
  const view = useMemo(() => {
    if (!geo || !size.w) return null;
    const xs = geo.route.map((p) => p[0]);
    const zs = geo.route.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const box = small ? { l: 16, r: 16, t: 150, b: Math.round(size.h * 0.42) } : { l: 400, r: 400, t: 120, b: 130 };
    const aw = Math.max(120, size.w - box.l - box.r);
    const ah = Math.max(120, size.h - box.t - box.b);
    const span = Math.max(x1 - x0, z1 - z0, 140);
    const sc = Math.min(5, Math.max(0.5, Math.min(aw / Math.max(x1 - x0, span * 0.55), ah / Math.max(z1 - z0, span * 0.55)) * 0.8));
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    // Centre the route in the free space, not in the screen.
    const cx = mx - (box.l + aw / 2 - size.w / 2) / sc;
    const cz = mz - (box.t + ah / 2 - size.h / 2) / sc;
    return { cx, cz, s: sc };
  }, [geo, size, small]);

  // Draw the map once per view.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !geo || !view) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const ctx = c.getContext("2d");
    if (ctx) geo.map.draw(ctx, view, size.w, size.h, dpr, "night");
  }, [geo, view, size]);

  const screen = (p: Pt): Pt => (view ? [(p[0] - view.cx) * view.s + size.w / 2, (p[1] - view.cz) * view.s + size.h / 2] : [0, 0]);
  const pts = geo && view ? geo.route.map(screen) : [];
  const d = pts.length ? `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}` : "";

  // The walk: progress 0..1 over a few seconds, at 1× or 2×.
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const tRef = useRef(0);
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGGElement>(null);
  const lit = useRef<SVGPathElement>(null);
  const duration = Math.min(16000, Math.max(7000, min * 1600));
  useEffect(() => {
    if (!d || !playing) return;
    let raf = 0;
    let last = performance.now();
    let shown = -1;
    const el = path.current;
    const len = el?.getTotalLength() ?? 0;
    const step = (now: number) => {
      tRef.current = Math.min(1, tRef.current + ((now - last) / duration) * speed);
      last = now;
      const p = tRef.current;
      if (el && dot.current && lit.current) {
        const q = el.getPointAtLength(p * len);
        lit.current.style.strokeDasharray = `${len} ${len}`;
        dot.current.setAttribute("transform", `translate(${q.x},${q.y})`);
        lit.current.style.strokeDashoffset = String(len * (1 - p));
      }
      const r = Math.round(p * 100);
      if (r !== shown) {
        shown = r;
        setT(p);
      }
      if (p < 1) raf = requestAnimationFrame(step);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [d, playing, speed, duration]);
  const replay = () => {
    tRef.current = 0;
    setT(0);
    setPlaying(true);
  };

  // Rihla speaks at the start and at the end.
  const done = t >= 1;
  const said = done ? (toGate ? (target.tip ? say(target.tip, locale) : say(WALK.arrived(say(target.name, locale)), locale)) : say(WALK.arrivedAt(say(target.name, locale)), locale)) : say(WALK.saidStart(s.name, min, say(target.name, locale)), locale);

  // Keys: escape closes, space pauses.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") set({ walk: null });
      else if (e.key === " ") {
        e.preventDefault();
        if (tRef.current >= 1) replay();
        else setPlaying((x) => !x);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set]);

  const len = path.current?.getTotalLength() ?? 0;
  const ticks = useMemo(() => {
    const el = path.current;
    if (!el || !d || min < 2) return [];
    const L = el.getTotalLength();
    return Array.from({ length: min - 1 }, (_, i) => {
      const q = el.getPointAtLength(((i + 1) / min) * L);
      return { x: q.x, y: q.y, n: i + 1 };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, min, len]);

  const passed = (geo?.passing ?? []).filter((p) => p.t <= t + 0.001);
  const start = pts[0];
  const end = pts[pts.length - 1];

  return (
    <motion.div className="absolute inset-0 z-50 overflow-hidden bg-night" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
      {/* The map, still. */}
      <motion.canvas ref={canvas} className="absolute inset-0 h-full w-full" style={{ width: size.w, height: size.h }} initial={{ opacity: 0, scale: 1.12 }} animate={geo && view ? { opacity: 1, scale: 1 } : { opacity: 0 }} transition={{ duration: 1.8, ease: [0.22, 1, 0.36, 1] }} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_60%_at_50%_50%,transparent,rgba(15,14,11,.55)_70%,rgba(15,14,11,.92))]" />

      {/* The way, in gold. */}
      {d && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" width={size.w} height={size.h}>
          <defs>
            <filter id="walk-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
            <radialGradient id="walk-dot">
              <stop offset="0" stopColor="#fff6e4" />
              <stop offset=".45" stopColor="#cfb27f" stopOpacity=".9" />
              <stop offset="1" stopColor="#cfb27f" stopOpacity="0" />
            </radialGradient>
          </defs>
          <motion.path d={d} fill="none" stroke="#cfb27f" strokeOpacity=".28" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" filter="url(#walk-glow)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8, duration: 1.2 }} />
          <path ref={path} d={d} fill="none" stroke="rgba(255,246,228,.35)" strokeWidth="1.6" strokeDasharray="2 7" strokeLinecap="round" />
          <path ref={lit} d={d} fill="none" stroke="#e9d6ad" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" style={{ strokeDasharray: "0 100000" }} />
          {/* The places passed, lit as the walk reaches them. */}
          {geo?.passing.map((p) => {
            const [x, y] = screen(geo.map.proj.xz(p.spot.geo[0], p.spot.geo[1]));
            const on = p.t <= t;
            return <circle key={p.spot.id} cx={x} cy={y} r={on ? 4.5 : 3} fill={on ? "#cfb27f" : "rgba(255,246,228,.35)"} style={{ transition: "all .6s ease" }} />;
          })}
          {ticks.map((k) => (
            <g key={k.n} transform={`translate(${k.x},${k.y})`} opacity={t * min >= k.n ? 1 : 0.35} style={{ transition: "opacity .5s" }}>
              <circle r="9" fill="#0f0e0b" stroke="#cfb27f" strokeWidth="1" />
              <text textAnchor="middle" dominantBaseline="central" fontSize="9" fontFamily="var(--font-mono)" fill="#e9d6ad">
                {k.n}′
              </text>
            </g>
          ))}
          {start && (
            <g transform={`translate(${start[0]},${start[1]})`}>
              <circle r="15" fill="#0f0e0b" stroke="#cfb27f" strokeWidth="1.5" />
              <text textAnchor="middle" dominantBaseline="central" fontSize="12" fontFamily="var(--font-display)" fill="#cfb27f">
                H
              </text>
            </g>
          )}
          {end && (
            <g transform={`translate(${end[0]},${end[1]})`}>
              <circle r="22" fill="none" stroke="#fff6e4" strokeOpacity=".5" className="world-pulse" />
              <rect x="-8" y="-8" width="16" height="16" transform="rotate(45)" fill="#fff6e4" stroke="#cfb27f" strokeWidth="1.5" />
            </g>
          )}
          <g ref={dot} transform={start ? `translate(${start[0]},${start[1]})` : undefined}>
            <circle r="18" fill="url(#walk-dot)" />
            <circle r="4.5" fill="#fff6e4" />
          </g>
        </svg>
      )}

      {/* Labels at both ends. */}
      {start && end && (
        <>
          <MapLabel x={start[0]} y={start[1]} side={start[1] > end[1] ? "below" : "above"} kicker={say(WALK.from, locale)} text={s.name} />
          <MapLabel x={end[0]} y={end[1]} side={start[1] > end[1] ? "above" : "below"} kicker={say(toGate ? WALK.gate : GROUPS.find((g) => g.key === target.group)!.one, locale)} text={say(target.name, locale)} gold />
        </>
      )}

      {!geo && !failed && (
        <div className="absolute inset-0 grid place-items-center">
          <span className="flex items-center gap-3 text-[13px] text-white/60">
            <Orb mode="thinking" size={28} /> {say(WALK.loading, locale)}
          </span>
        </div>
      )}
      {failed && <p className="absolute inset-x-0 top-1/2 text-center text-[14px] text-white/60">{say(WALK.failed, locale)}</p>}

      {/* The top: back, Rihla, the area. */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 px-4 pt-[max(.9rem,env(safe-area-inset-top))] md:px-8 md:pt-6">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => set({ walk: null })} className="rounded-full border border-white/20 bg-night/70 px-4 py-2 text-[13px] text-white/85 hover:border-gold hover:text-white">
            ← {say(COPY.backShort, locale)}
          </button>
          {from && (
            <a href={`/c/${from}`} className="rounded-full border border-gold/50 bg-night/70 px-4 py-2 text-[13px] text-gold hover:bg-gold hover:text-night">
              {say(COPY.backToPlan, locale)}
            </a>
          )}
        </div>
        <button onClick={() => set({ walk: null, area: s.id })} className="rounded-full border border-white/20 bg-night/70 px-4 py-2 text-[13px] text-white/85 hover:border-gold hover:text-white">
          ◎ {say(WALK.around, locale)}
        </button>
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={done ? "end" : "start"}
          className="pointer-events-none absolute left-1/2 top-[64px] z-20 flex w-max max-w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-[22px] bg-night/85 py-1.5 pl-1.5 pr-5 ring-1 ring-gold/30 md:top-[76px]"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ delay: 0.6 }}
        >
          <span className="shrink-0">
            <Orb mode={done ? "done" : "acting"} size={28} />
          </span>
          <span className="text-[13px] leading-snug text-white/90">{said}</span>
        </motion.div>
      </AnimatePresence>

      {/* Left: what the walk is. Right: what you see. On phones, both sit
          below the map. */}
      <div className={small ? "absolute inset-x-0 bottom-0 z-10 max-h-[42vh] overflow-y-auto px-4 pb-24 pt-2 [&::-webkit-scrollbar]:hidden" : "contents"}>
        <InfoColumn s={s} target={target} toGate={toGate} min={min} metres={metres} t={t} passing={geo?.passing ?? []} small={small} />
        <SightColumn s={s} target={target} t={t} passed={passed} small={small} />
      </div>

      {/* The controls. */}
      <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-night/85 p-1">
        <button onClick={() => (done ? replay() : setPlaying(!playing))} className="grid h-10 min-w-10 place-items-center rounded-full px-3 text-[13px] text-white hover:bg-white/10">
          {done ? `↺ ${say(WALK.again, locale)}` : playing ? "❚❚" : "▶"}
        </button>
        <button onClick={() => setSpeed(speed === 1 ? 2 : 1)} className="grid h-10 min-w-10 place-items-center rounded-full px-3 font-mono text-[12px] text-white/80 hover:bg-white/10">
          {speed}×
        </button>
        <span className="relative mx-2 block h-1 w-28 overflow-hidden rounded-full bg-white/15 md:w-44">
          <span className="absolute inset-y-0 left-0 bg-gold" style={{ width: `${t * 100}%` }} />
        </span>
        <span className="pr-3 font-mono text-[12px] text-white/70 tnum">
          {Math.min(min, Math.ceil(t * min))}/{min}′
        </span>
      </div>
    </motion.div>
  );
}

function MapLabel({ x, y, side, kicker, text, gold }: { x: number; y: number; side: "above" | "below"; kicker: string; text: string; gold?: boolean }) {
  return (
    <motion.div
      className="pointer-events-none absolute z-10 whitespace-nowrap text-center"
      style={{ left: x, top: side === "above" ? y - 30 : y + 30, transform: `translate(-50%, ${side === "above" ? "-100%" : "0"})` }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 1.2, duration: 0.8 }}
    >
      <span className="block font-mono text-[9.5px] uppercase tracking-[.22em] text-white/55">{kicker}</span>
      <span className={`mt-0.5 block font-display text-[17px] leading-tight [text-shadow:0_1px_12px_rgba(0,0,0,.9)] ${gold ? "text-gold" : "text-white"}`}>{text}</span>
    </motion.div>
  );
}

// ---------------------------------------------------------- the left --

function InfoColumn({ s, target, toGate, min, metres, t, passing, small }: { s: Stay; target: Near; toGate: boolean; min: number; metres: number; t: number; passing: ReturnType<typeof alongside>; small: boolean }) {
  const { locale } = useLocale();
  const shown = Math.min(min, Math.max(0, Math.round(t * min * 10) / 10));
  // The steps of the walk, lit as it reaches them.
  const first = passing[0];
  const steps: { at: number; title: string; line?: string }[] = [
    { at: 0, title: say(WALK.stepLobby(s.name), locale), line: s.complex ? say(s.complex, locale) : say(s.walk.side, locale) },
    ...(first ? [{ at: first.t, title: say(WALK.stepPass(spotName(first.spot, locale)), locale), line: say(first.side === "left" ? WALK.onLeft : WALK.onRight, locale) }] : []),
    ...(toGate ? [{ at: 0.82, title: say(WALK.stepPlaza, locale), line: say(WALK.stepPlazaLine, locale) }] : []),
    { at: 1, title: say(target.name, locale), line: target.line ? say(target.line, locale) : undefined },
  ];
  return (
    <div className={small ? "space-y-3" : "absolute bottom-28 left-6 top-28 z-10 flex w-[360px] flex-col gap-4 overflow-y-auto pr-1 [&::-webkit-scrollbar]:hidden xl:left-10"}>
      <Card delay={0.3}>
        <p className="font-mono text-[10px] uppercase tracking-[.22em] text-gold">{say(toGate ? WALK.kickerMosque : WALK.kickerPlace, locale)}</p>
        <div className="mt-3 flex items-end justify-between gap-4">
          <p className="font-display text-[64px] leading-[.85] tracking-[-0.05em] text-gold tnum">
            {small ? min : shown.toFixed(shown >= min ? 0 : 1).replace(".0", "")}
            <span className="ml-1 font-sans text-[15px] tracking-normal text-white/65">{say(COPY.minWalk, locale)}</span>
          </p>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-white/65">
          {metres} m · {toGate ? say(COPY.toMosque(say(s.walk.side, locale)), locale) : say(WALK.streetEstimate, locale)}
          {toGate && !s.walk.listed ? ` · ${say(COPY.estimate, locale)}` : ""}
        </p>
        <div className="mt-4 h-[3px] overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-gold" style={{ width: `${t * 100}%` }} />
        </div>
      </Card>
      {!small && (
        <Card delay={0.5}>
          <p className="font-mono text-[10px] uppercase tracking-[.22em] text-white/50">{say(WALK.steps, locale)}</p>
          <ol className="relative mt-4 space-y-4 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-white/12">
            {steps.map((x, i) => {
              const on = t >= x.at - 0.001;
              return (
                <li key={i} className="relative flex gap-3.5">
                  <span className={`relative z-10 mt-1 h-[15px] w-[15px] shrink-0 rotate-45 border transition-colors duration-500 ${on ? "border-gold bg-gold" : "border-white/30 bg-night"}`} />
                  <span className={`transition-opacity duration-500 ${on ? "opacity-100" : "opacity-45"}`}>
                    <span className="block text-[14.5px] leading-snug text-white">{x.title}</span>
                    {x.line && <span className="mt-0.5 block text-[12.5px] leading-snug text-white/55">{x.line}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
      {!small && toGate && (
        <Card delay={0.7}>
          <p className="font-mono text-[10px] uppercase tracking-[.22em] text-white/50">{say(WALK.forElders, locale)}</p>
          <ul className="mt-3 space-y-2.5 text-[13.5px] leading-snug text-white/80">
            {WALK.elderTips.map((x, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-1.5 h-1 w-1 shrink-0 rotate-45 bg-gold" />
                {say(x, locale)}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

// --------------------------------------------------------- the right --

function SightColumn({ s, target, t, passed, small }: { s: Stay; target: Near; t: number; passed: ReturnType<typeof alongside>; small: boolean }) {
  const { locale } = useLocale();
  // The street as the walk goes: the hotel, its surroundings, the place
  // itself at the end.
  const scenes = useMemo(() => {
    const own = s.media.filter((m) => m.truth !== "illustration");
    const list: { id: string; truth: keyof typeof TRUTH; caption: string }[] = [{ id: heroOf(s), truth: own[0]?.truth ?? "building", caption: s.name }];
    const near = own.find((m) => m.id !== list[0]!.id);
    if (near) list.push({ id: near.id, truth: near.truth, caption: say(WALK.onTheWay, locale) });
    if (target.pic) list.push({ id: target.pic.id, truth: target.pic.truth, caption: say(target.name, locale) });
    return list;
  }, [s, target, locale]);
  // t is the walk's progress (0–1); before the route is measured it may
  // not be a number yet.
  const at = Math.max(0, Math.min(scenes.length - 1, Math.floor((Number.isFinite(t) ? t : 0) * scenes.length * 0.999)));
  const sc = scenes[at]!;
  const label = TRUTH[sc.truth];
  const recent = passed.slice(-5).reverse();
  return (
    <div className={small ? "mt-3 space-y-3" : "absolute bottom-28 right-6 top-28 z-10 flex w-[360px] flex-col gap-4 xl:right-10"}>
      <Card delay={0.4} pad={false}>
        <div className={`relative overflow-hidden rounded-[20px] ${small ? "h-44" : "h-60"}`}>
          <AnimatePresence initial={false}>
            <motion.img
              key={sc.id}
              src={still(sc.id)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              initial={{ opacity: 0, scale: 1.08 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
            />
          </AnimatePresence>
          <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.92),transparent_55%)]" />
          {label && <span className="absolute right-3 top-3 rounded-full border border-gold/50 bg-night/70 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[.16em] text-gold">{say(label, locale)}</span>}
          <span className="absolute bottom-3 left-4 right-4">
            <span className="block font-mono text-[9.5px] uppercase tracking-[.22em] text-white/55">{say(WALK.view, locale)}</span>
            <span className="mt-0.5 block font-display text-[21px] leading-tight text-white">{sc.caption}</span>
          </span>
        </div>
      </Card>
      <Card delay={0.6} grow={!small}>
        <p className="font-mono text-[10px] uppercase tracking-[.22em] text-white/50">{say(WALK.passing, locale)}</p>
        {recent.length === 0 ? (
          <p className="mt-3 text-[13px] text-white/45">{say(t > 0.2 ? WALK.passingNone : WALK.passingSoon, locale)}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            <AnimatePresence initial={false}>
              {recent.map((p) => (
                <motion.li key={p.spot.id} layout className="flex items-center gap-3 rounded-[14px] border border-white/8 bg-white/[.03] px-3 py-2.5" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ type: "spring", damping: 24, stiffness: 220 }}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-mono text-[10px] ${p.side === "left" ? "bg-white/10 text-white/80" : "bg-gold/20 text-gold"}`}>{p.side === "left" ? "◀" : "▶"}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] text-white">{spotName(p.spot, locale)}</span>
                    <span className="block truncate text-[11.5px] text-white/50">
                      {say(p.side === "left" ? WALK.onLeft : WALK.onRight, locale)}
                      {p.spot.food ? ` · ${say(p.spot.food, locale)}` : ""}
                    </span>
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>
    </div>
  );
}

function spotName(sp: Spot, locale: string) {
  if (sp.name) return sp.name;
  const g = GROUPS.find((x) => x.key === (sp.kind === "quick" ? "food" : sp.kind === "mall" ? "shop" : sp.kind))!;
  return say(g.one, locale) + (sp.ar ? ` · ${sp.ar}` : "");
}

function Card({ children, delay, pad = true, grow }: { children: React.ReactNode; delay: number; pad?: boolean; grow?: boolean }) {
  return (
    <motion.div
      className={`rounded-[22px] border border-white/10 bg-night/80 shadow-[0_30px_60px_-30px_rgba(0,0,0,.9)] ${pad ? "p-5" : "p-1"} ${grow ? "min-h-0 flex-1 overflow-hidden" : ""}`}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

