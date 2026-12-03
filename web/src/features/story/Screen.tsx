"use client";
// What fills the screen: one shot at a time (a photograph with a slow
// camera, or footage), cross-faded into the next, leaned by the pointer or
// the phone's tilt, lit for the hour, with a few particles of atmosphere.
// Only the shot on screen and the one fading out are in the page; the next
// scene's first picture is fetched ahead, at low priority.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FOCUS, FOOTAGE, isStill, stillSrc, STILLS } from "./media";
import type { Atmosphere, Shot, TimeOfDay } from "./types";

const small = () => typeof window !== "undefined" && (window.innerWidth < 900 || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true);

export function shotKey(s: Shot): string {
  return "still" in s ? s.still : "footage" in s ? `f:${s.footage}` : `i:${s.image}`;
}

/** The picture behind a shot (for preloading and posters). */
export function shotImage(s: Shot): string | null {
  if ("still" in s) return stillSrc(s.still, small());
  if ("image" in s) return s.image;
  return FOOTAGE[s.footage].poster;
}

export function preload(s: Shot | undefined) {
  const src = s && shotImage(s);
  if (!src || typeof Image === "undefined") return;
  const img = new Image();
  img.decoding = "async";
  (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = "low";
  img.src = src;
}

export function Screen({ shot, time, atmosphere, sound, onFootage }: { shot: Shot; time: TimeOfDay; atmosphere?: Atmosphere[]; sound: boolean; onFootage?: (playing: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  // Lean: pointer position (or device tilt) as -1..1, eased by CSS.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      raf = 0;
      el.style.setProperty("--px", x.toFixed(3));
      el.style.setProperty("--py", y.toFixed(3));
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = (e.clientX / window.innerWidth) * 2 - 1;
      y = (e.clientY / window.innerHeight) * 2 - 1;
      queue();
    };
    const tilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      x = Math.max(-1, Math.min(1, e.gamma / 25));
      y = Math.max(-1, Math.min(1, (e.beta - 45) / 25));
      queue();
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("deviceorientation", tilt, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("deviceorientation", tilt);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={host} className="absolute inset-0 overflow-hidden bg-night">
      <AnimatePresence initial={false}>
        <motion.div key={shotKey(shot)} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.4, ease: "easeInOut" }}>
          <div className="story-lean">
            <ShotView shot={shot} sound={sound} onFootage={onFootage} />
          </div>
        </motion.div>
      </AnimatePresence>
      <div className={`story-grade ${time}`} />
      <Atmos kinds={atmosphere ?? []} time={time} />
      <div className="story-veil" />
      <div className="story-grain" />
    </div>
  );
}

function ShotView({ shot, sound, onFootage }: { shot: Shot; sound: boolean; onFootage?: (playing: boolean) => void }) {
  if ("footage" in shot) return <FootageView id={shot.footage} sound={sound} onPlaying={onFootage} />;
  const src = shotImage(shot)!;
  const move = shot.move ?? "in";
  const focus = "still" in shot ? FOCUS[shot.still] : undefined;
  const dims = "still" in shot && isStill(shot.still) ? STILLS[shot.still] : undefined;
  return (
    <div className="story-cam" style={{ ["--kb" as string]: `story-${move}`, ["--fx" as string]: `${focus?.[0] ?? 50}%`, ["--fy" as string]: `${focus?.[1] ?? 50}%` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" decoding="async" fetchPriority="high" width={dims?.w} height={dims?.h} draggable={false} />
    </div>
  );
}

/** Footage: muted and looping until the traveller turns the sound on.
 * Paused when the tab is hidden. If it cannot play, the poster stays. */
function FootageView({ id, sound, onPlaying }: { id: keyof typeof FOOTAGE; sound: boolean; onPlaying?: (p: boolean) => void }) {
  const f = FOOTAGE[id];
  const v = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.muted = !sound;
    if (sound) el.volume = 0.8;
  }, [sound]);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const vis = () => (document.hidden ? el.pause() : void el.play().catch(() => undefined));
    document.addEventListener("visibilitychange", vis);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      onPlaying?.(false);
    };
  }, [onPlaying]);
  if (f.kind === "youtube" || failed) {
    return (
      <div className="story-cam" style={{ ["--kb" as string]: "story-in" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={f.poster} alt="" decoding="async" />
      </div>
    );
  }
  return (
    <div className="story-cam" style={{ ["--kb" as string]: "story-still" }}>
      <video
        ref={v}
        poster={f.poster}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        onPlaying={() => onPlaying?.(true)}
        onPause={() => onPlaying?.(false)}
        onError={() => setFailed(true)}
      >
        {f.webm && <source src={f.webm} type="video/webm" />}
        {"mp4" in f && f.mp4 && <source src={f.mp4} type="video/mp4" />}
      </video>
    </div>
  );
}

// ------------------------------------------------------------ atmosphere --

function Atmos({ kinds, time }: { kinds: Atmosphere[]; time: TimeOfDay }) {
  // Fixed per mount (no reshuffling on re-render).
  const motes = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ left: `${(i * 37 + 11) % 100}%`, t: `${16 + ((i * 7) % 10)}s`, d: `${-((i * 13) % 18)}s`, dx: `${((i * 29) % 80) - 40}px` })), []);
  if (!kinds.length) return null;
  return (
    <div className="story-fx" aria-hidden>
      {kinds.includes("dust") && motes.map((m, i) => <i key={i} className="mote" style={{ left: m.left, ["--t" as string]: m.t, ["--d" as string]: m.d, ["--dx" as string]: m.dx }} />)}
      {kinds.includes("birds") &&
        [0, 1, 2, 3].map((i) => (
          <span key={i} className="bird" style={{ ["--y" as string]: `${12 + i * 6}%`, ["--t" as string]: `${20 + i * 3}s`, ["--d" as string]: `${-i * 5.5}s`, color: time === "night" ? "rgb(240 235 220 / .6)" : undefined }}>
            <svg viewBox="0 0 22 10">
              <path d="M1 6 Q6 0 11 6 Q16 0 21 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
        ))}
      {kinds.includes("lamps") &&
        [
          [18, 58],
          [34, 52],
          [63, 55],
          [81, 60],
          [50, 48],
        ].map(([x, y], i) => <i key={i} className="lamp" style={{ left: `${x}%`, top: `${y}%`, ["--t" as string]: `${3.5 + i}s`, ["--d" as string]: `${-i * 1.3}s` }} />)}
      {kinds.includes("heat") && <i className="heat" />}
      {kinds.includes("haze") && [0, 1].map((i) => <i key={i} className="haze" style={{ top: `${30 + i * 25}%`, left: `${i * 30}%`, ["--t" as string]: `${28 + i * 9}s`, ["--d" as string]: `${-i * 7}s` }} />)}
    </div>
  );
}
