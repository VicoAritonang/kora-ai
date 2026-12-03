"use client";
// Inside a place: the picture first, words last. A panorama to look around
// (drag, flick, arrow keys; it turns on its own when left alone), or a
// photograph with a slow camera; for a hotel, a place to eat or a market,
// its pictures one after another. The name and one line; the hour as a
// sun on an arc; and the way on as doors at the foot of the picture, each
// showing where it leads: the next view, the landmark nearby, the best
// hotel, a café, a market. Stepping through one walks you into it.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ExploreProfile } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { selectionOf, usePromoMedia } from "@/features/explore/usePromo";
import { walkMinutes } from "@/features/story/build";
import { FOCUS, PANOS, panoSrc, STILLS, stillSrc, type StillId } from "@/features/story/media";
import { useStory } from "@/features/story/store";
import { say, type TimeOfDay } from "@/features/story/types";
import { bandOf } from "./Atlas";
import { findView, viewsOf, type Hotspot, type Step, type View } from "./rooms";
import { useWorld } from "./store";
import { Arch, ArchLine, Count, Rise } from "./ornament";
import { doorsFrom, isSubjectToken, moodOf, subjectOf, type Door, type Subject } from "./subjects";

const small = () => typeof window !== "undefined" && window.innerWidth < 900;
// A stable default focus (a fresh array each render would re-run effects).
const CENTRE: [number, number] = [50, 50];

export function Room({ profile }: { profile: ExploreProfile }) {
  const { locale } = useLocale();
  const { view: token, city } = useWorld();
  const subject = token && isSubjectToken(token) ? subjectOf(profile, token) : null;
  const v = token && !subject ? findView(token, city) : undefined;
  const [leaving, setLeaving] = useState<{ x: number; y: number } | null>(null);
  const place = v ? profile.places.find((p) => p.id === v.place) : undefined;

  // Stepping into a landmark stamps the journal (once).
  useEffect(() => {
    if (v?.place) {
      const s = useWorld.getState();
      const id = window.setTimeout(() => s.stamp(v.place), 1400);
      return () => window.clearTimeout(id);
    }
  }, [v?.place]);

  if (!token || (!subject && (!v || !place))) return null;
  const walk = (to: string, x = 0.5, y = 0.5) => {
    setLeaving({ x, y });
    window.setTimeout(() => {
      const next = isSubjectToken(to) ? null : findView(to, city);
      // Choosing a door yourself ends the ambient tour.
      useWorld.getState().set({ view: to, tour: null, ...(next ? { time: next.time } : {}) });
      setLeaving(null);
    }, 640);
  };
  const name: string = subject ? subject.name : say(place!.name, locale);
  const arabic = subject ? subject.arabic : place!.arabic?.split(" · ")[0];
  return (
    <div className="absolute inset-0 overflow-hidden bg-night">
      <AnimatePresence initial={false}>
        <motion.div
          key={token}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.06 }}
          animate={leaving ? { opacity: 0, scale: 1.3 } : { opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          style={{ transformOrigin: leaving ? `${leaving.x * 100}% ${leaving.y * 100}%` : "50% 50%" }}
          transition={{ duration: leaving ? 0.64 : 1.1, ease: [0.4, 0, 0.2, 1] }}
        >
          {subject ? <SpotMedia subject={subject} profile={profile} /> : v!.pano ? <PanoView v={v!} onStep={walk} /> : <StillView v={v!} onStep={walk} />}
        </motion.div>
      </AnimatePresence>
      {/* Night at the foot and the head of the picture, for words and doors. */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.94),rgba(15,14,11,.55)_22%,transparent_46%),linear-gradient(180deg,rgba(15,14,11,.8),rgba(15,14,11,.3)_22%,transparent_38%)]" />
      <div className="pointer-events-none absolute left-0 top-0 h-[78vh] w-[80vw] bg-[radial-gradient(ellipse_at_12%_18%,rgba(15,14,11,.78),rgba(15,14,11,.35)_42%,transparent_68%)]" />
      <Folio name={name} arabic={arabic} k={token.split("~")[0]!} />
      {subject ? <SpotCaption s={subject} profile={profile} /> : <Caption v={v!} profile={profile} />}
      {!subject && <SunArc v={v!} onStep={walk} />}
      <Doors token={token} profile={profile} onWalk={walk} />
      {!subject && <Credit v={v!} />}
      {v?.caption && <p className="pointer-events-none absolute right-6 top-[230px] hidden max-w-xs text-right text-[12px] italic text-white/60 md:block">{say(v.caption, locale)}</p>}
    </div>
  );
}

// ------------------------------------------------------------ panorama --

function PanoView({ v, onStep }: { v: View; onStep: (to: string, x?: number, y?: number) => void }) {
  const t = useT();
  const p = PANOS[v.pano!];
  const host = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ W: 0, H: 0, vw: 1, vh: 1 });
  const [hint, setHint] = useState(true);
  useEffect(() => {
    const fit = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // Full height when the picture has the pixels; a cinema band when not.
      const H = Math.min(vh, p.h * 1.75);
      setDims({ W: H * (p.w / p.h), H, vw, vh });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [p]);
  useEffect(() => {
    const el = host.current;
    const tr = track.current;
    if (!el || !tr || !dims.W) return;
    const max = Math.max(0, dims.W - dims.vw);
    let x = Math.max(0, Math.min(max, (v.start ?? 0.5) * dims.W - dims.vw / 2));
    let vel = 0;
    let drag: { id: number; last: number; t: number } | null = null;
    let idleSince = performance.now();
    let dir = 1;
    let raf = 0;
    const apply = () => {
      tr.style.transform = `translate3d(${(-x).toFixed(1)}px, 0, 0)`;
      if (bar.current && max > 0) {
        bar.current.style.left = `${(x / dims.W) * 100}%`;
        bar.current.style.width = `${(dims.vw / dims.W) * 100}%`;
      }
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (drag) return;
      if (Math.abs(vel) > 0.05) {
        x += vel;
        vel *= 0.94;
      } else if (now - idleSince > 3500 && !document.hidden) {
        // Left alone, the view turns slowly on its own.
        x += 0.22 * dir;
        if (x <= 0 || x >= max) dir *= -1;
      } else return;
      x = Math.max(0, Math.min(max, x));
      apply();
    };
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("[data-ui]")) return;
      el.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, last: e.clientX, t: performance.now() };
      vel = 0;
      setHint(false);
    };
    const move = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.last;
      const now = performance.now();
      vel = (-dx / Math.max(1, now - drag.t)) * 16;
      drag = { ...drag, last: e.clientX, t: now };
      x = Math.max(0, Math.min(max, x - dx));
      apply();
    };
    const up = () => {
      drag = null;
      idleSince = performance.now();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") vel = -14;
      else if (e.key === "ArrowRight") vel = 14;
      else return;
      idleSince = performance.now();
      setHint(false);
    };
    apply();
    raf = requestAnimationFrame(tick);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
    };
  }, [dims, v.start]);
  const src = panoSrc(v.pano!, small());
  return (
    <div ref={host} data-cursor={t.world.cursorLookAround} className="absolute inset-0 touch-none select-none" style={{ cursor: "grab" }}>
      {/* The same picture, blurred, fills the screen behind the band. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={panoSrc(v.pano!, true)} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
      <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2" style={{ height: dims.H }}>
        <div ref={track} className="absolute left-0 top-0 h-full will-change-transform" style={{ width: dims.W }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="h-full w-full max-w-none" draggable={false} decoding="async" />
          {dims.H < dims.vh && <div className="pointer-events-none absolute inset-0 shadow-[inset_0_40px_40px_-20px_#0f0e0b,inset_0_-40px_40px_-20px_#0f0e0b]" />}
          <Marks v={v} onStep={onStep} />
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-[132px] left-1/2 h-[3px] w-40 -translate-x-1/2 rounded-full bg-white/15 md:bottom-6">
        <div ref={bar} className="absolute top-0 h-full rounded-full bg-gold" />
      </div>
      <AnimatePresence>
        {hint && (
          <motion.p className="pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-night/80 px-5 py-2.5 text-[13px] text-white/85 ring-1 ring-white/10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: 0.8 }}>
            ⟵ {t.world.lookAround} ⟶
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

// -------------------------------------------------------------- still --

function StillView({ v, onStep }: { v: View; onStep: (to: string, x?: number, y?: number) => void }) {
  const still = v.still as StillId;
  const c = STILLS[still];
  const focus = FOCUS[still] ?? CENTRE;
  const host = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, l: 0, t: 0 });
  useEffect(() => {
    const fit = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const r = c.w / c.h;
      const w = Math.max(vw, vh * r) * 1.08;
      const h = w / r;
      // Keep the focus point on screen.
      const l = Math.max(vw - w, Math.min(0, vw / 2 - (focus[0] / 100) * w));
      const top = Math.max(vh - h, Math.min(0, vh / 2 - (focus[1] / 100) * h));
      setBox({ w, h, l, t: top });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [c, focus]);
  // The pointer leans the picture a little.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        el.style.setProperty("--px", ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
        el.style.setProperty("--py", ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return (
    <div ref={host} className="absolute inset-0">
      <div className="story-lean">
        <div
          className="absolute"
          style={{ width: box.w, height: box.h, left: box.l, top: box.t, transformOrigin: `${focus[0]}% ${focus[1]}%`, animation: "story-in 30s cubic-bezier(.33,0,.3,1) both" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={stillSrc(still, small())} alt="" className="h-full w-full" decoding="async" draggable={false} />
          <Marks v={v} onStep={onStep} />
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------- points and arrows --

function Marks({ v, onStep }: { v: View; onStep: (to: string, x?: number, y?: number) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {(v.hotspots ?? []).map((h, i) => (
        <Point key={i} n={i + 1} h={h} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
      ))}
      {(v.steps ?? [])
        .filter((s) => s.x !== undefined)
        .map((s) => (
          <Arrow key={s.to} s={s} onStep={onStep} />
        ))}
    </>
  );
}

function Point({ h, open, onToggle, n }: { h: Hotspot; open: boolean; onToggle: () => void; n: number }) {
  const { locale } = useLocale();
  const right = h.x > 0.6;
  // Points high in the picture open their card downward, clear of the title.
  const down = h.y < 0.5;
  return (
    <div data-ui className="absolute" style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%`, zIndex: open ? 5 : 1 }}>
      <button onClick={onToggle} onPointerEnter={() => !open && onToggle()} data-cursor={say(h.title, locale)} className="group relative -ml-5 -mt-5 grid h-10 w-10 place-items-center" aria-label={say(h.title, locale)}>
        <span className="world-pulse absolute inset-1 rounded-full ring-2 ring-gold" />
        <span className="relative grid h-6 w-6 place-items-center rounded-full bg-gold font-mono text-[10px] font-bold text-night shadow-[0_0_22px_6px_rgba(207,178,127,.55)]">{n}</span>
      </button>
      <AnimatePresence>
        {open && (
          <>
            {/* The leader: a hairline from the point up to the card. */}
            <motion.svg className={`pointer-events-none absolute h-[86px] w-[70px] overflow-visible text-gold ${down ? "top-0 -scale-y-100" : "-top-[86px]"} ${right ? "-left-[70px]" : "left-0"}`} viewBox="0 0 70 86" initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.path d={right ? "M70 86 L70 60 L0 0" : "M0 86 L0 60 L70 0"} fill="none" stroke="currentColor" strokeWidth="1" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease: [0.65, 0, 0.35, 1] }} />
            </motion.svg>
            <motion.div
              className={`absolute w-[min(290px,70vw)] overflow-hidden rounded-2xl border border-gold/35 bg-night/95 shadow-2xl ${down ? "top-[86px]" : "-top-[86px] -translate-y-full"} ${right ? "right-[70px]" : "left-[70px]"}`}
              initial={{ opacity: 0, y: 10, clipPath: "inset(100% 0 0 0)" }}
              animate={{ opacity: 1, y: 0, clipPath: "inset(0% 0 0 0)" }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.5, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="h-px w-full bg-gradient-to-r from-gold via-gold/40 to-transparent" />
              <div className="p-4">
                <p className="font-mono text-[9.5px] uppercase tracking-[.2em] text-gold">{String(n).padStart(2, "0")}</p>
                <p className="mt-1 font-display text-[21px] leading-tight tracking-[-0.015em] text-white">{say(h.title, locale)}</p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/75">{say(h.text, locale)}</p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function Arrow({ s: step, onStep }: { s: Step; onStep: (to: string, x?: number, y?: number) => void }) {
  const t = useT();
  const { locale } = useLocale();
  return (
    <button data-ui data-cursor={t.world.walkOn} onClick={() => onStep(step.to, step.x, step.y)} className="group absolute -translate-x-1/2 -translate-y-full" style={{ left: `${step.x! * 100}%`, top: `${step.y! * 100}%` }}>
      <span className="world-bob flex flex-col items-center">
        <span className="relative block h-[58px] w-[42px] transition-transform duration-500 group-hover:scale-110">
          <Arch className="absolute inset-0 bg-night/60">
            <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-gold/50 to-transparent transition-all duration-500 group-hover:h-full" />
          </Arch>
          <span className="absolute inset-0 text-gold">
            <ArchLine width={1.6} />
          </span>
          <span className="absolute inset-x-0 bottom-2 text-center text-[15px] text-white">↑</span>
        </span>
        <svg width="2" height="26" className="text-gold" aria-hidden>
          <line x1="1" y1="0" x2="1" y2="26" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 4" style={{ animation: "w-dash 1s linear infinite" }} />
        </svg>
        <span className="mt-1 whitespace-nowrap rounded-full border border-gold/60 bg-night/85 px-3 py-1 text-[12.5px] font-medium text-white transition group-hover:bg-gold group-hover:text-night">
          {say(step.label, locale)}
        </span>
      </span>
    </button>
  );
}

// ------------------------------------------------------------ the folio --

/** The name, outlined and far larger than the screen, behind everything
 * else; the Arabic name standing along the right edge. */
function Folio({ name, arabic, k }: { name: string; arabic?: string; k: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <AnimatePresence mode="wait">
        <motion.p
          key={k}
          className="w-outline absolute -bottom-[0.2em] -left-[0.06em] whitespace-nowrap font-display text-[clamp(7rem,19vw,22rem)] leading-none tracking-[-0.05em] [--w-stroke:rgba(255,255,255,.2)]"
          initial={{ x: "8%", opacity: 0 }}
          animate={{ x: "0%", opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {name}
        </motion.p>
      </AnimatePresence>
      {arabic && (
        <motion.p key={`ar-${k}`} className="font-arabic absolute right-4 top-[30%] hidden max-h-[46vh] overflow-hidden text-[clamp(2.4rem,4.5vw,4.4rem)] leading-none text-gold/25 [writing-mode:vertical-rl] lg:block" dir="rtl" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.6, delay: 0.4 }}>
          {arabic}
        </motion.p>
      )}
    </div>
  );
}

// ------------------------------------------------------------ the words --

/** A landmark: the name, its Arabic, one line. More only when asked. */
function Caption({ v, profile }: { v: View; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const p = profile.places.find((x) => x.id === v.place)!;
  const [more, setMore] = useState(false);
  const wished = useStory((s) => s.draft.wishes.includes(p.id));
  const cityName = p.city === "MAK" ? "Makkah" : "Madinah";
  const walkVideo = p.id === "uhud" || p.id === "shuhada" ? "uhud-walk" : p.id === "nabawi" ? "nabawi-walk" : null;
  return (
    <div data-ui className="absolute left-4 top-[124px] z-10 max-w-[min(34rem,calc(100vw-2rem))] md:left-8 md:top-[136px]">
      <AnimatePresence mode="wait">
        <motion.div key={v.place} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
          <p className="font-mono text-[10.5px] uppercase tracking-[.22em] text-gold [text-shadow:0_1px_10px_rgba(0,0,0,.9)]">
            {cityName} · {t.explore.kinds[p.kind] ?? p.kind}
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.4rem,5.4vw,4.6rem)] leading-[0.98] tracking-[-0.035em] [text-shadow:0_2px_30px_rgba(0,0,0,.7)]">
            <Rise text={say(p.name, locale)} delay={0.15} stagger={0.06} />
          </h2>
          {p.arabic && <p className="font-arabic mt-1 text-[22px] text-white/70 [text-shadow:0_1px_14px_rgba(0,0,0,.9)]" dir="rtl">{p.arabic.split(" · ")[0]}</p>}
          <motion.p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/80 [text-shadow:0_1px_12px_rgba(0,0,0,.9)]" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, duration: 0.8 }}>
            {say(p.summary, locale)}
          </motion.p>
          <motion.div className="mt-3 flex items-center gap-3 text-[12.5px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
            <button onClick={() => useStory.getState().wish(p.id)} className={`grid h-9 w-9 place-items-center rounded-full border transition ${wished ? "border-gold bg-gold text-night" : "border-white/25 text-white/80 hover:border-gold"}`} aria-label={t.story.wish} title={wished ? t.story.wished : t.story.wish}>
              {wished ? "♥" : "♡"}
            </button>
            <button onClick={() => setMore(!more)} className="text-white/60 underline-offset-4 hover:text-white hover:underline">
              {more ? t.world.less : t.world.more}
            </button>
            {walkVideo && (
              <button onClick={() => useStory.getState().set({ walk: walkVideo })} className="text-white/60 underline-offset-4 hover:text-white hover:underline">
                ▶ {t.story.watchWalk}
              </button>
            )}
          </motion.div>
          <AnimatePresence>
            {more && (
              <motion.div className="mt-3 max-w-md overflow-hidden border-l border-gold/50 pl-4 text-[13.5px] leading-relaxed text-white/75" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                <p>{say(p.story, locale)}</p>
                <p className="mt-2 text-white/55">{say(p.tip, locale)}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** A hotel, a place to eat, a market: its name, its mood, its numbers. */
function SpotCaption({ s, profile }: { s: Subject; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const launch = useLaunchKora();
  const draft = useStory((x) => x.draft);
  const mosque = profile.places.find((p) => p.id === (s.city === "MAK" ? "haram" : "nabawi"))!;
  const cityName = s.city === "MAK" ? "Makkah" : "Madinah";
  const h = s.hotel;
  const p = s.poi;
  const walk = h?.walk_m ?? p?.mosque_edge_m;
  const mine = h && draft.hotels[s.city]?.name === h.name;
  const kind = h ? t.explore.kinds.hotel : t.explore.kinds[p!.kind] ?? p!.kind;
  return (
    <div data-ui className="absolute left-4 top-[124px] z-10 max-w-[min(36rem,calc(100vw-2rem))] md:left-8 md:top-[136px]">
      <motion.div key={s.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
        <p className="font-mono text-[10.5px] uppercase tracking-[.22em] text-gold [text-shadow:0_1px_10px_rgba(0,0,0,.9)]">
          {cityName} · {kind}
          {h?.area ? ` · ${h.area}` : ""}
        </p>
        <h2 className="mt-2 font-display text-[clamp(2.2rem,5vw,4.2rem)] leading-[0.98] tracking-[-0.035em] [text-shadow:0_2px_30px_rgba(0,0,0,.7)]">
          <Rise text={s.name} delay={0.15} stagger={0.05} />
        </h2>
        {s.arabic && <p className="font-arabic mt-1 text-[20px] text-white/70" dir="rtl">{s.arabic}</p>}
        <motion.p className="mt-3 max-w-md font-display text-[20px] italic leading-snug text-white/85 [text-shadow:0_1px_12px_rgba(0,0,0,.9)]" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.8 }}>
          {say(moodOf(s), locale)}
        </motion.p>
        {/* The numbers that decide a stay, large. */}
        <motion.div className="mt-5 flex flex-wrap items-end gap-x-7 gap-y-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          {walk !== undefined && (
            <div>
              <p className="font-display text-[46px] leading-none tracking-[-0.04em] text-gold">
                <Count value={walkMinutes(walk)} />
                <span className="ml-1 text-[16px] text-white/70">{locale === "id" ? "menit" : "min"}</span>
              </p>
              <p className="mt-1 text-[11.5px] text-white/55">{t.world.walkTo(say(mosque.name, locale))}{h?.estimated ? ` · ${t.story.estimateNote}` : ""}</p>
            </div>
          )}
          {h && h.stars > 0 && (
            <div>
              <p className="font-display text-[34px] leading-none tracking-[0.06em] text-white">{"★".repeat(Math.round(h.stars))}</p>
              <p className="mt-1 text-[11.5px] text-white/55">{t.story.bands[bandOf(h.walk_m)]}</p>
            </div>
          )}
          {p?.price && (
            <div>
              <p className="font-display text-[40px] leading-none tracking-[-0.03em] text-white">
                <span className="mr-1 text-[15px] text-white/60">SAR</span>
                {p.price[0]}
                <span className="mx-1 align-middle font-sans text-[0.55em] text-white/70">–</span>
                {p.price[1]}
              </p>
              <p className="mt-1 text-[11.5px] text-white/55">{t.explore.perPerson} · {t.story.estimateNote}</p>
            </div>
          )}
          {p?.opening_hours && <p className="max-w-[12rem] text-[12px] text-white/55">{p.opening_hours}</p>}
        </motion.div>
        <motion.div className="mt-5 flex flex-wrap gap-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1 }}>
          {h && (
            <>
              <button
                onClick={() => useStory.getState().patch({ hotel: { city: s.city, band: bandOf(h.walk_m), name: h.name, walk_m: h.walk_m } })}
                className={`group relative overflow-hidden rounded-full px-5 py-2.5 text-[14px] font-medium transition ${mine ? "bg-gold text-night" : "bg-paper text-ink"}`}
              >
                {!mine && <span className="absolute inset-0 -translate-x-full bg-gold transition-transform duration-500 group-hover:translate-x-0" />}
                <span className="relative">{mine ? `✓ ${t.world.myHotel}` : t.world.chooseHotel(cityName)}</span>
              </button>
              <button
                onClick={() =>
                  launch(locale === "id" ? `Saya ingin menginap di ${h.name}, ${cityName}. Tolong cek ketersediaan dan susunkan paket dengan hotel ini.` : `I'd like to stay at ${h.name} in ${cityName}. Please check availability and build packages around this hotel.`)
                }
                className="rounded-full border border-white/25 px-4 py-2.5 text-[13px] text-white/85 hover:border-gold"
              >
                {t.world.askRooms}
              </button>
            </>
          )}
        </motion.div>
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------- the hour --

const HOURS: TimeOfDay[] = ["dawn", "day", "dusk", "night"];
// Positions on the arc (x, y) in a 240 × 80 box: rising, high, setting, gone.
const ARC: Record<TimeOfDay, [number, number]> = { dawn: [24, 66], day: [140, 12], dusk: [250, 52], night: [292, 80] };

/** The hours this place can be seen at, as the sun's path across the sky. */
function SunArc({ v, onStep }: { v: View; onStep: (to: string) => void }) {
  const t = useT();
  const { city } = useWorld();
  const views = viewsOf(v.place, city);
  const have = HOURS.filter((h) => views.some((x) => x.time === h));
  if (have.length < 2) return null;
  const [cx, cy] = ARC[v.time];
  return (
    <div data-ui className="absolute left-1/2 top-[92px] z-10 hidden -translate-x-1/2 lg:block">
      <svg viewBox="0 0 310 100" className="h-[100px] w-[310px] overflow-visible text-gold" aria-label={t.world.hour}>
        <path d="M6 74 Q140 -46 274 74" fill="none" stroke="currentColor" strokeOpacity=".35" strokeDasharray="2 5" />
        <line x1="0" y1="74" x2="310" y2="74" stroke="#fff" strokeOpacity=".18" />
        {have.map((h) => {
          const [x, y] = ARC[h];
          const on = h === v.time;
          const target = views.find((w) => w.time === h)!;
          return (
            <g key={h} className="cursor-pointer" onClick={() => !on && (useWorld.getState().set({ time: h }), onStep(target.id))} data-cursor={t.world.times[h]}>
              <circle cx={x} cy={y} r="14" fill="transparent" />
              <circle cx={x} cy={y} r={on ? 0 : 3.5} fill="currentColor" fillOpacity=".8" />
              <text x={x} y={h === "day" ? y - 12 : y + 20} textAnchor="middle" fontSize="9.5" fill="#fff" fillOpacity={on ? 1 : 0.55} fontFamily="var(--font-mono)" letterSpacing="1">
                {(t.world.times[h] ?? h).toUpperCase()}
              </text>
            </g>
          );
        })}
        {/* The sun (or the moon) where the picture is. */}
        <motion.g animate={{ x: cx, y: cy }} transition={{ type: "spring", damping: 18, stiffness: 90 }} initial={false}>
          {v.time === "night" ? (
            <>
              <circle r="9" fill="#f4ecd8" />
              <circle r="8" cx="4" cy="-3" fill="#0f0e0b" />
            </>
          ) : (
            <>
              <circle r="16" fill="url(#w-sun)" />
              <circle r="6.5" fill="#ffe2a8" />
            </>
          )}
        </motion.g>
        <defs>
          <radialGradient id="w-sun">
            <stop offset="0" stopColor="#ffd890" stopOpacity=".8" />
            <stop offset="1" stopColor="#ffd890" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>
    </div>
  );
}

// ------------------------------------------------------------ the doors --

/** The way on, as doors at the foot of the picture: each shows where it
 * leads. Set in a gentle arc, a little crooked, like doorways along a
 * colonnade; the one you look at steps forward. */
function Doors({ token, profile, onWalk }: { token: string; profile: ExploreProfile; onWalk: (to: string, x?: number, y?: number) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const time = useWorld((s) => s.time);
  const doors = useMemo(() => doorsFrom(profile, token, time), [profile, token, time]);
  if (!doors.length) return null;
  const mid = (doors.length - 1) / 2;
  const KIND: Record<Door["kind"], string> = { view: t.world.doorView, landmark: t.world.doorLandmark, hotel: t.world.doorHotel, food: t.world.doorFood, place: t.world.doorPlace };
  return (
    <div data-ui className="absolute inset-x-0 bottom-0 z-10">
      <p className="mb-2 px-4 font-mono text-[10px] uppercase tracking-[.24em] text-gold/80 md:px-8 md:text-right">{t.world.whereNext}</p>
      <div className="flex snap-x gap-3 overflow-x-auto px-4 pb-5 pt-6 md:justify-end md:gap-4 md:overflow-visible md:px-8 md:pb-7 [&::-webkit-scrollbar]:hidden">
        <AnimatePresence mode="popLayout">
          {doors.map((d, i) => {
            const off = i - mid;
            return (
              <motion.button
                key={`${token}>${d.token}`}
                data-cursor={t.world.walkOn}
                onClick={(e) => {
                  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  onWalk(d.token, (r.left + r.width / 2) / window.innerWidth, (r.top + r.height / 3) / window.innerHeight);
                }}
                className="group relative shrink-0 snap-start text-left"
                initial={{ opacity: 0, y: 60, rotate: off * 3 }}
                animate={{ opacity: 1, y: Math.abs(off) * 10, rotate: off * 1.6 }}
                exit={{ opacity: 0, y: 30 }}
                whileHover={{ y: Math.abs(off) * 10 - 16, rotate: 0, scale: 1.04 }}
                transition={{ type: "spring", damping: 20, stiffness: 160, delay: 0.5 + i * 0.07 }}
              >
                <span className="relative block h-[168px] w-[120px] md:h-[236px] md:w-[168px]">
                  {/* Light spills from the door you look at. */}
                  <span className="absolute -inset-6 rounded-full bg-[radial-gradient(closest-side,rgba(207,178,127,.35),transparent)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                  <Arch className="absolute inset-0 bg-night shadow-[0_30px_50px_-20px_rgba(0,0,0,.95)]">
                    {d.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.image} alt="" className="h-full w-full object-cover transition-transform duration-[1.6s] ease-out group-hover:scale-110" loading="lazy" decoding="async" />
                    ) : (
                      <span className="absolute inset-0 bg-[#1b1812]">
                        <svg className="h-full w-full opacity-30" aria-hidden>
                          <rect width="100%" height="100%" fill="url(#w-girih)" />
                        </svg>
                      </span>
                    )}
                    <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.95),rgba(15,14,11,.2)_55%,transparent)]" />
                    <span className="absolute inset-x-3 bottom-3">
                      <span className="block font-mono text-[9px] uppercase tracking-[.18em] text-gold">{KIND[d.kind]}</span>
                      <span className="mt-0.5 line-clamp-2 block font-display text-[15px] leading-[1.08] tracking-[-0.01em] text-white md:text-[17px]">{say(d.name, locale)}</span>
                      {d.note && <span className="mt-1 block text-[10.5px] text-white/60">{say(d.note, locale)}</span>}
                    </span>
                    {d.illustration && <span className="absolute left-1/2 top-[18%] -translate-x-1/2 rounded-full bg-night/70 px-1.5 py-px font-mono text-[8px] uppercase tracking-[.1em] text-white/60">{t.world.illus}</span>}
                  </Arch>
                  <span className="absolute inset-0 text-gold/80 transition-colors group-hover:text-gold">
                    <ArchLine width={1.3} />
                  </span>
                </span>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ------------------------------------------------- a hotel, a café, a market --

/** The pictures of a hotel, a place to eat or a public place, one after
 * another with a slow camera; each says what it is (its own photo, a photo
 * taken nearby, or a labelled illustration). */
function SpotMedia({ subject, profile }: { subject: Subject; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const time = useWorld((x) => x.time);
  const sel = useMemo(() => selectionOf(subject.id, profile), [subject.id, profile]);
  const { media, loading } = usePromoMedia(sel);
  const real = media.filter((m) => m.source === "supplier" || m.source === "commons" || m.source === "nearby");
  const illus = media.filter((m) => m.source === "illustration");
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [subject.id]);
  const n = real.length || illus.length;
  useEffect(() => {
    if (n < 2) return;
    const id = window.setInterval(() => setI((x) => x + 1), 6500);
    return () => window.clearInterval(id);
  }, [n]);
  // The city around it, at this hour: the real backdrop for illustrations.
  const backdrop = stillSrc(
    subject.city === "MAK" ? (time === "night" ? "haram-night" : time === "dusk" ? "kaaba-tower" : "haram-gate") : time === "night" ? "med-night" : time === "dusk" ? "med-gate" : "med-arcade",
    small(),
  );
  const m = real.length ? real[i % real.length] : illus.length ? illus[i % illus.length] : undefined;
  const label = real.length ? (m?.source === "nearby" ? t.world.nearbyPhoto : "") : m ? (m.dish ? `${t.world.illusDish} · ${say(m.dish, locale)}` : t.story.illustration) : "";
  return (
    <div className="absolute inset-0">
      {real.length ? (
        <AnimatePresence initial={false}>
          <motion.div key={m!.src} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.6 }}>
            <div className="story-cam" style={{ ["--kb" as string]: i % 2 ? "story-left" : "story-in" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m!.src} alt="" decoding="async" />
            </div>
          </motion.div>
        </AnimatePresence>
      ) : (
        <>
          <div className="story-cam" style={{ ["--kb" as string]: "story-in", ["--kbd" as string]: "40s" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={backdrop} alt="" decoding="async" className="brightness-[.55] saturate-[.85]" />
          </div>
          {!loading && illus.length > 0 && <Gallery items={illus.map((x) => x.src)} at={i} />}
        </>
      )}
      <div className="story-grain" />
      {(label || m?.author) && (
        <p className="absolute bottom-[292px] right-4 z-10 max-w-xs text-right text-[10.5px] text-white/55 md:bottom-auto md:right-8 md:top-[132px]">
          {label && <span className="mb-1 inline-block rounded-full border border-gold/40 bg-night/60 px-2 py-px text-gold">{label}</span>}
          {m?.author && (
            <a href={m.page} target="_blank" rel="noopener noreferrer" className="hidden hover:text-white md:block">
              {t.story.photo}: {m.author}
              {m.license ? ` · ${m.license}` : ""} ↗
            </a>
          )}
        </p>
      )}
    </div>
  );
}

/** Illustrations as a fan of arches on the right, the front one changing:
 * shown as what they are, never as the place itself. */
function Gallery({ items, at }: { items: string[]; at: number }) {
  const order = items.map((_, k) => items[(at + k) % items.length]!).slice(0, 3);
  return (
    <div className="pointer-events-none absolute right-[6vw] top-1/2 hidden h-[50vh] w-[min(34vw,420px)] -translate-y-[66%] md:block" aria-hidden>
      {order
        .map((src, k) => ({ src, k }))
        .reverse()
        .map(({ src, k }) => (
          <motion.div
            key={src}
            className="absolute inset-0"
            initial={{ opacity: 0, x: 40, rotate: 10 }}
            animate={{ opacity: k === 0 ? 1 : 0.85, x: k * -54, y: k * 22, rotate: k * -7, scale: 1 - k * 0.1 }}
            transition={{ type: "spring", damping: 22, stiffness: 90 }}
            style={{ zIndex: 3 - k }}
          >
            <div className="relative mx-auto aspect-[100/140] h-full">
              <Arch className="absolute inset-0 shadow-[0_40px_80px_-30px_rgba(0,0,0,.95)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
              </Arch>
              <span className="absolute inset-0 text-gold">
                <ArchLine width={1.4} />
              </span>
            </div>
          </motion.div>
        ))}
    </div>
  );
}

function Credit({ v }: { v: View }) {
  const t = useT();
  const c = v.pano ? PANOS[v.pano] : v.still ? STILLS[v.still] : null;
  if (!c) return null;
  return (
    <a href={c.page} target="_blank" rel="noopener noreferrer" className="absolute right-4 top-[226px] z-10 hidden text-[10.5px] text-white/40 hover:text-white md:right-8 md:block">
      {t.story.photo}: {c.author} · {c.license} ↗
    </a>
  );
}

