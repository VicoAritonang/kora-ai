"use client";
// The lite /explore: an Umrah lived before it is booked. One film or
// photograph fills the screen at a time, the hour on the clock and a few
// words; the reel moves on by itself, and asks only what changes the trip
// (where to stay), with Rihla's answer ready and taken if nobody chooses.
// The plan writes itself in the corner; at the end, Rihla prices it.
//
// Nothing to learn: tap right to go on, left to go back, hold to pause;
// arrows and space on a keyboard. Everything else appears when it is
// needed and fades when the hand rests.
import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { exploreHref, saveMode } from "@/features/explore/mode";
import { AMBIENCE } from "@/features/story/media";
import { chapters, cityOf, FIT_WORDS, heroOf, holdOf, journey, lineOf, media, mediaOf, say, stayOf, suggest, type City, type Fit } from "../pack";
import { COPY } from "./copy";
import { End } from "./End";
import { Gate } from "./Gate";
import { Index } from "./Index";
import { PlanDock } from "./Plan";
import { Stage, warm } from "./Stage";
import { StayChoice, StayList, StaySheet } from "./Stays";
import { useJourney } from "./store";
import { AreaView } from "./Area";
import { WalkView } from "./Walk";

export function Journey() {
  const phase = useJourney((s) => s.phase);
  const params = useSearchParams();
  useEffect(() => {
    useJourney.getState().hydrate();
    openFrom(params);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __j?: typeof useJourney }).__j = useJourney;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useAmbience();
  return (
    <div className="fixed inset-0 z-[45] overflow-hidden bg-night text-white">
      {phase === "gate" && <Gate />}
      {phase === "reel" && <Reel />}
      {phase === "end" && <End />}
      <Overlays />
    </div>
  );
}

/** Links from a journey page (/c/<id>) open the explorer at a stay:
 * ?walk=<stay>[&to=<place>] the walk, ?near=<stay> the area around it,
 * ?sim=1&mak=<stay>&med=<stay>&nm=<n>&nd=<n>&first=MAK|MED&who=<fit> the
 * whole journey with those choices; &from=<conversation> the way back. */
function openFrom(p: URLSearchParams) {
  const s = useJourney.getState();
  const from = p.get("from");
  const ok = (id: string | null) => (id && stayOf(id) ? id : null);
  const patch: Parameters<typeof s.set>[0] = {};
  if (from && /^[\w-]{8,64}$/.test(from)) patch.from = from;
  if (p.get("sim")) {
    const stays = { ...s.stays };
    const mak = ok(p.get("mak"));
    const med = ok(p.get("med"));
    if (mak) stays.MAK = mak;
    if (med) stays.MED = med;
    const n = (k: string, d: number) => Math.max(1, Math.min(14, Number(p.get(k)) || d));
    const first = p.get("first") === "MED" ? "MED" : "MAK";
    const who = p.get("who") as Fit | null;
    Object.assign(patch, { stays, planned: !!(mak || med), nights: { MAK: n("nm", s.nights.MAK), MED: n("nd", s.nights.MED) }, first, phase: "reel", at: 0, playing: true, ...(who && who in FIT_WORDS ? { who } : {}) });
  }
  const walk = ok(p.get("walk"));
  const near = ok(p.get("near"));
  if (walk) patch.walk = { stay: walk, to: p.get("to") ?? undefined };
  else if (near) patch.area = near;
  if (Object.keys(patch).length) s.set(patch);
}

function Overlays() {
  const { sheet, list, index, walk, area } = useJourney();
  return (
    <AnimatePresence>
      {list && <StayList key="list" city={list} />}
      {sheet && <StaySheet key={`sheet-${sheet}`} id={sheet} />}
      {index && <Index key="index" />}
      {area && <AreaView key={`area-${area}`} stayId={area} />}
      {walk && <WalkView key={`walk-${walk.stay}-${walk.to ?? ""}`} stayId={walk.stay} to={walk.to} />}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------- the reel --

const IDLE_MS = 3200;
const HOLD_MS = 260;

function Reel() {
  const { locale } = useLocale();
  const { first, at, playing, stays, sheet, list, index, who, walk, area, planned } = useJourney();
  const set = useJourney.getState().set;
  const moments = useMemo(() => journey(first), [first]);
  const chs = useMemo(() => chapters(first), [first]);
  const m = moments[Math.min(at, moments.length - 1)]!;
  const city = m.city === "RAIL" ? undefined : m.city;
  const stay = city ? stayOf(stays[city]) : undefined;
  const [preview, setPreview] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const [idle, setIdle] = useState(false);
  const overlay = !!(sheet || list || index || walk || area);
  const paused = !playing || held || overlay;
  const hold = holdOf(m);

  // What fills the screen: the moment's picture; while choosing a stay, the
  // stay under the pointer (or Rihla's pick).
  const choosing = m.ask === "stay" && city && !(planned && stays[city]);
  const sugg = useMemo(() => (choosing ? suggest(city!, who) : null), [choosing, city, who]);
  const shown = choosing ? media(heroOf(stayOf(preview) ?? stay ?? sugg!.pick)) : mediaOf(m, stay);
  const n = moments[at + 1];
  const nextCity = n && n.city !== "RAIL" ? n.city : undefined;
  const nextMedia = n ? (n.ask === "stay" && nextCity ? media(heroOf(stayOf(stays[nextCity]) ?? suggest(nextCity, who).pick)) : mediaOf(n, nextCity ? stayOf(stays[nextCity]) : undefined)) : undefined;

  const go = useCallback(
    (d: 1 | -1) => {
      const s = useJourney.getState();
      const i = s.at + d;
      if (i < 0) return;
      if (i >= moments.length) return s.set({ phase: "end" });
      s.set({ at: i, playing: true });
      setPreview(null);
    },
    [moments.length],
  );

  // The clock: the moment stays for its time, minus any time it was paused.
  const left = useRef(hold);
  const since = useRef(0);
  useEffect(() => {
    left.current = hold;
  }, [at, hold]);
  useEffect(() => {
    if (!hold || paused) return;
    since.current = performance.now();
    const id = window.setTimeout(() => go(1), Math.max(0, left.current));
    return () => {
      window.clearTimeout(id);
      left.current -= performance.now() - since.current;
    };
  }, [at, hold, paused, go]);

  // Warm the picture after next, too.
  useEffect(() => {
    const nn = moments[at + 2];
    if (nn) warm(mediaOf(nn, nn.city !== "RAIL" ? stayOf(stays[nn.city]) : undefined));
  }, [at, moments, stays]);

  // Rihla speaks when the train leaves: what is planned so far.
  useEffect(() => {
    if (m.id !== "rail") return;
    const s = useJourney.getState();
    const from = s.first;
    const to: City = from === "MAK" ? "MED" : "MAK";
    s.say(say(COPY.saidTrain(cityOf(from), cityOf(to), s.nights[from]), locale));
  }, [m.id, locale]);

  // The hand at rest: the chrome fades, the picture fills the screen.
  useEffect(() => {
    let id = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(id);
      id = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("keydown", wake);
    window.addEventListener("touchstart", wake, { passive: true });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("touchstart", wake);
    };
  }, []);

  // Keys: arrows, space, escape.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = useJourney.getState();
      if (s.sheet || s.list || s.index || s.walk || s.area) return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " ") {
        e.preventDefault();
        s.set({ playing: !s.playing });
      } else return;
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go]);

  // Taps, holds and swipes on the picture itself.
  const press = useRef<{ x: number; y: number; t: number; timer: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    const timer = window.setTimeout(() => setHeld(true), HOLD_MS);
    press.current = { x: e.clientX, y: e.clientY, t: performance.now(), timer };
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    window.clearTimeout(p.timer);
    if (held) return setHeld(false);
    const dx = e.clientX - p.x;
    if (Math.abs(dx) > 50) return go(dx < 0 ? 1 : -1);
    if (choosing) return;
    go(e.clientX < window.innerWidth * 0.3 ? -1 : 1);
  };

  const ch = chs.find((c) => at >= c.from && at < c.to)!;
  const line = lineOf(m, locale, { stay, next: m.id === "rail" ? (first === "MAK" ? "MED" : "MAK") : undefined });

  return (
    <div className="absolute inset-0" data-idle={idle && !choosing ? "" : undefined}>
      <Stage cur={shown} next={nextMedia} move={m.move} paused={paused} />
      <div className={`story-grade ${m.hour}`} />
      {/* Night at the foot and the head of the picture, and a pool of it
          behind the words; the rest of the picture stays bright. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_0%_100%,rgba(15,14,11,.7),transparent_70%),linear-gradient(0deg,rgba(15,14,11,.85),rgba(15,14,11,.3)_32%,transparent_55%),linear-gradient(180deg,rgba(15,14,11,.65),transparent_22%)]" />
      {choosing && <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(15,14,11,.75),rgba(15,14,11,.2)_40%,rgba(15,14,11,.55))]" />}
      <div className="story-grain" />

      {/* The picture is the control. */}
      <div
        className="absolute inset-0 touch-pan-y select-none"
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={() => {
          if (press.current) window.clearTimeout(press.current.timer);
          press.current = null;
          setHeld(false);
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      <Top moments={moments.length} chs={chs} hold={hold} paused={paused} />

      {/* The hour and the words. */}
      <div
        className={`pointer-events-none absolute left-0 z-10 w-full px-5 md:px-12 ${choosing ? "top-[176px] md:top-[164px] md:max-w-[56rem] [&_h1]:!text-[clamp(2.2rem,4.6vw,4rem)]" : "bottom-0 pb-[max(4.75rem,env(safe-area-inset-bottom))] md:max-w-[52rem] md:pb-12"}`}
      >
        <AnimatePresence mode="wait">
          <motion.div key={m.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <p className="font-mono text-[11px] uppercase tracking-[.24em] text-gold [text-shadow:0_1px_10px_rgba(0,0,0,.9)]">
              <span className="tnum text-[13px] text-white">{m.clock}</span> · {say(COPY.hours[m.hour], locale)} · {say(ch.title, locale)}
            </p>
            <h1 className="mt-2 font-display text-[clamp(2.5rem,6.4vw,5.6rem)] leading-[0.98] tracking-[-0.035em] [text-shadow:0_2px_30px_rgba(0,0,0,.6)]">{say(m.title, locale)}</h1>
            <p className="mt-3 max-w-[38rem] text-[16px] leading-relaxed text-white/85 [text-shadow:0_1px_14px_rgba(0,0,0,.9)] md:text-[18px]">{line}</p>
            {stay && !choosing && /\{stay\}|\{min\}/.test(m.line.en) && (
              <button
                onClick={() => set({ sheet: stay.id })}
                className="pointer-events-auto mt-4 inline-flex items-center gap-2 rounded-full border border-gold/50 bg-night/70 py-1.5 pl-1.5 pr-4 text-[13px] text-white/90 transition hover:border-gold hover:bg-night"
              >
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-gold px-1.5 font-mono text-[11px] font-bold text-night tnum">{stay.walk.min}′</span>
                {stay.name}
              </button>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {choosing && sugg && <StayChoice key={m.id} city={city!} sugg={sugg} onPreview={setPreview} onDone={() => go(1)} paused={overlay} />}

      <Rihla />
      {!choosing && <PlanDock />}
      <Hint />
      <AnimatePresence>
        {held && (
          <motion.p className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-night/80 px-5 py-2 font-mono text-[11px] uppercase tracking-[.22em] text-white/80" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            ❚❚ {say(COPY.paused, locale)}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

// -------------------------------------------------------------- the top --

function Top({ moments, chs, hold, paused }: { moments: number; chs: ReturnType<typeof chapters>; hold: number; paused: boolean }) {
  const { locale } = useLocale();
  const router = useRouter();
  const { at, sound, playing } = useJourney();
  const set = useJourney.getState().set;
  const [more, setMore] = useState(false);
  const full = () => {
    saveMode("full");
    router.push(exploreHref("full"));
  };
  const btn = "inline-flex h-10 min-w-10 items-center justify-center whitespace-nowrap rounded-full border border-white/15 bg-night/60 px-3 text-[13px] text-white/85 transition hover:border-gold hover:text-white";
  return (
    <div className="chrome absolute inset-x-0 top-0 z-20 px-4 pt-[max(.75rem,env(safe-area-inset-top))] md:px-10 md:pt-6">
      {/* One thin line per moment, gathered by chapter. */}
      <div className="flex gap-3">
        {chs.map((c) => (
          <div key={c.id} className="flex gap-[3px]" style={{ flex: c.to - c.from }}>
            {Array.from({ length: c.to - c.from }, (_, k) => {
              const i = c.from + k;
              return (
                <button key={i} onClick={() => set({ at: i, playing: true })} className="group relative h-4 flex-1" aria-label={`${i + 1} / ${moments}`}>
                  <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 overflow-hidden rounded-full bg-white/22 transition-[height] group-hover:h-[4px]">
                    {i < at && <span className="absolute inset-0 bg-gold" />}
                    {i === at && hold > 0 && (
                      <span key={`${at}`} className="absolute inset-0 origin-left bg-gold" style={{ animation: `world-train ${hold}ms linear both`, animationPlayState: paused ? "paused" : "running" }} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <a href="/" className="font-display text-[22px] tracking-[-0.02em] text-white/90 [text-shadow:0_1px_12px_rgba(0,0,0,.6)] hover:text-white">
          Niyvaru
        </a>
        <div className="flex items-center gap-2">
          <button onClick={() => set({ playing: !playing })} className={btn} aria-label={playing ? "Pause" : "Play"}>
            {playing ? "❚❚" : "▶"}
          </button>
          <button onClick={() => set({ sound: !sound })} className={`${btn} ${sound ? "border-gold/70 text-white" : ""}`} aria-pressed={sound}>
            {sound ? "♪" : "♪̸"} <span className="ml-1.5 hidden sm:inline">{say(COPY.sound, locale)}</span>
          </button>
          <button onClick={() => set({ index: true })} className={btn}>
            <span aria-hidden>▦</span> <span className="ml-1.5 hidden sm:inline">{say(COPY.all, locale)}</span>
          </button>
          <div className="relative">
            <button onClick={() => setMore(!more)} className={btn} aria-label={say(COPY.more, locale)} aria-expanded={more}>
              ⋯
            </button>
            {more && (
              <div className="absolute right-0 top-12 flex w-60 flex-col overflow-hidden rounded-2xl border border-white/12 bg-night text-[14px] shadow-2xl">
                <button onClick={full} className="px-4 py-3 text-left hover:bg-white/5">{say(COPY.full3d, locale)}</button>
                <button onClick={() => router.push(exploreHref("lite", { v: "world" }))} className="px-4 py-3 text-left text-white/75 hover:bg-white/5">{say(COPY.older, locale)}</button>
                <button onClick={() => router.push("/")} className="border-t border-white/10 px-4 py-3 text-left text-white/75 hover:bg-white/5">{say(COPY.leave, locale)}</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ Rihla --

/** Rihla's one line: it speaks when something happens and falls silent. */
function Rihla() {
  const r = useJourney((s) => s.rihla);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!r) return;
    setOn(true);
    if (r.hold) return;
    const id = window.setTimeout(() => setOn(false), 5200);
    return () => window.clearTimeout(id);
  }, [r]);
  return (
    <AnimatePresence>
      {on && r && (
        <motion.div
          key={r.key}
          className="pointer-events-none absolute left-1/2 top-[88px] z-30 flex w-max max-w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-[22px] bg-night/85 py-1.5 pl-1.5 pr-5 ring-1 ring-gold/30 md:top-[104px]"
          initial={{ opacity: 0, y: -10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ type: "spring", damping: 22, stiffness: 240 }}
          role="status"
        >
          <span className="shrink-0">
            <Orb mode="acting" size={30} />
          </span>
          <span className="text-[13.5px] leading-snug text-white/90">{r.text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The only lesson, once: how the screen answers a hand. */
function Hint() {
  const { locale } = useLocale();
  const seen = useJourney((s) => s.seen);
  const at = useJourney((s) => s.at);
  useEffect(() => {
    if (seen || at < 1) return;
    useJourney.getState().set({ seen: true });
  }, [seen, at]);
  return (
    <AnimatePresence>
      {!seen && at === 0 && (
        <motion.div className="pointer-events-none absolute inset-0 z-10" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 1.6, duration: 0.8 } }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
          <div className="absolute inset-y-0 left-0 w-[30%] bg-[linear-gradient(90deg,rgba(255,255,255,.06),transparent)]" />
          <div className="absolute inset-y-0 right-0 w-[70%] bg-[linear-gradient(270deg,rgba(207,178,127,.08),transparent)]" />
          <p className="absolute left-1/2 top-[44%] -translate-x-1/2 w-max max-w-[88vw] rounded-full bg-night/80 px-5 text-center py-2.5 text-[13px] text-white/85 ring-1 ring-white/10">
            ‹ &nbsp; {say(COPY.tapHint, locale)} &nbsp; ›
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------- sound --

/** The place's sound, under everything: the Haram's adhan in Makkah, the
 * Prophet's Mosque in Madinah. Only after the traveller turned it on. */
function useAmbience() {
  const { sound, phase, first, at } = useJourney();
  const els = useRef(new Map<string, HTMLAudioElement>());
  const city = phase === "reel" ? journey(first)[at]?.city : phase === "end" ? undefined : undefined;
  const id = city === "MAK" ? "MAK" : city === "MED" ? "MED" : undefined;
  useEffect(() => {
    if (sound && id && !els.current.has(id)) {
      const a = new Audio(AMBIENCE[id].src);
      a.loop = true;
      a.volume = 0;
      els.current.set(id, a);
    }
    const timers: number[] = [];
    for (const [key, a] of els.current) {
      const target = sound && key === id && !document.hidden ? AMBIENCE[key as "MAK" | "MED"].volume : 0;
      if (target > 0 && a.paused) void a.play().catch(() => undefined);
      const from = a.volume;
      let i = 0;
      const tick = window.setInterval(() => {
        i++;
        a.volume = Math.max(0, Math.min(1, from + ((target - from) * i) / 20));
        if (i >= 20) {
          window.clearInterval(tick);
          if (target === 0) a.pause();
        }
      }, 60);
      timers.push(tick);
    }
    return () => timers.forEach((x) => window.clearInterval(x));
  }, [sound, id]);
  useEffect(() => {
    const m = els.current;
    const hide = () => {
      for (const a of m.values()) if (document.hidden) a.pause();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      for (const a of m.values()) a.pause();
      m.clear();
    };
  }, []);
}
