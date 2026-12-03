"use client";
// The walkable 3D zone (Mount Uhud) over the map: the traveller steps along
// the real recording's path while Rihla names what comes into view. The
// reconstruction's limits and the CC BY credit are always one tap away.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ExploreWalk } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import type { WalkFrame, WalkHandle } from "./walk/uhudWalk";
import { useExplore } from "./store";
import { speak, stopSpeaking } from "./voice";

function fmt(t: number) {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function WalkView({ walk, onClose }: { walk: ExploreWalk; onClose: () => void }) {
  const t = useT();
  const { locale } = useLocale();
  const L = (x: { en: string; id: string }) => (locale === "id" ? x.id : x.en);
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<WalkHandle | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [frame, setFrame] = useState<WalkFrame | null>(null);
  const [failed, setFailed] = useState(false);
  const [sound, setSound] = useState(true);
  const [about, setAbout] = useState(false);
  const [line, setLine] = useState<{ title: string; text: string; draft: boolean } | null>(null);
  const told = useRef(new Set<string>());

  useEffect(() => {
    let h: WalkHandle | null = null;
    let gone = false;
    void import("./walk/uhudWalk")
      .then((m) => m.createWalk(host.current!, walk, setFrame))
      .then((x) => {
        if (gone) x.dispose();
        else {
          h = x;
          handle.current = x;
        }
      })
      .catch((e) => {
        console.error(e);
        setFailed(true);
      });
    setLine({ title: L(walk.title), text: L(walk.honesty), draft: false });
    return () => {
      gone = true;
      h?.dispose();
      audio.current?.pause();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk]);

  const startAudio = () => {
    if (!sound) return;
    if (!audio.current) {
      audio.current = new Audio(walk.audio);
      audio.current.loop = true;
      audio.current.volume = 0.6;
    }
    void audio.current.play().catch(() => undefined);
  };
  useEffect(() => {
    if (!sound) audio.current?.pause();
  }, [sound]);

  // Rihla names each place the first time it comes into view.
  const spots = frame?.spots ?? [];
  useEffect(() => {
    for (const s of spots) {
      const h = walk.hotspots.find((x) => x.id === s.id);
      if (!h) continue;
      const key = L(h.title);
      if (told.current.has(key)) continue;
      told.current.add(key);
      setLine({ title: key, text: L(h.text), draft: !h.reviewed });
      if (useExplore.getState().voice) void speak(L(h.text), locale);
      break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots.map((s) => s.id).join(",")]);

  const hold = (dir: number) => ({
    onPointerDown: () => {
      handle.current?.setInput(dir);
      startAudio();
    },
    onPointerUp: () => handle.current?.setInput(0),
    onPointerLeave: () => handle.current?.setInput(0),
  });
  const status = failed ? "error" : frame?.status ?? "loading";
  const btn = "rounded-full border border-white/20 bg-black/40 px-4 py-2 text-sm font-medium text-white backdrop-blur transition hover:bg-white/15";

  // On <body>, above the app's top bar: the walk takes the whole screen.
  return createPortal(
    <motion.div className="fixed inset-0 z-[60] bg-black text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onKeyDown={startAudio}>
      <div ref={host} className="absolute inset-0" onPointerDown={startAudio} />

      {spots.map((s) => {
        const h = walk.hotspots.find((x) => x.id === s.id)!;
        return (
          <button
            key={s.id}
            onClick={() => setLine({ title: L(h.title), text: L(h.text), draft: !h.reviewed })}
            className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border border-gold/60 bg-black/55 py-1 pl-1.5 pr-3 text-xs font-medium backdrop-blur"
            style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
          >
            <span className="h-3 w-3 rounded-full bg-gold shadow-[0_0_12px_#ffd27a]" />
            {L(h.title)}
          </button>
        );
      })}

      <div className="absolute left-4 top-4 z-20 max-w-md">
        <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.kicker}</p>
        <h2 className="font-display text-[26px] font-normal tracking-[-0.02em] md:text-3xl">{L(walk.title)}</h2>
        <p className="text-sm text-white/70">{L(walk.subtitle)}</p>
      </div>
      <div className="absolute right-4 top-4 z-20 flex gap-2">
        <button className={btn} onClick={() => setAbout(true)}>{t.explore.walk.honesty}</button>
        <button className={`${btn} border-gold/70 bg-gold text-night hover:bg-gold/90`} onClick={onClose}>← {t.explore.walk.back}</button>
      </div>

      {(status === "loading" || status === "error") && (
        <div className="absolute inset-0 z-10 grid place-items-center">
          <div className="flex max-w-sm flex-col items-center gap-3 text-center">
            <Orb mode={status === "loading" ? "thinking" : "idle"} size={64} />
            <p className="text-sm text-white/75">{status === "loading" ? t.explore.walk.loading : t.explore.walk.error}</p>
            {status === "error" && <button className={btn} onClick={onClose}>{t.explore.walk.back}</button>}
          </div>
        </div>
      )}

      <AnimatePresence>
        {line && status === "ready" && (
          <motion.div key={line.title + line.text.slice(0, 12)} className="absolute bottom-28 left-4 z-20 flex max-w-sm items-start gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Orb size={44} />
            <div className="rounded-[20px] rounded-tl-md border border-white/15 bg-black/60 p-4 backdrop-blur-md">
              <p className="text-sm font-medium text-gold">{line.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-white/90">{line.text}</p>
              {line.draft && <p className="mt-2 text-[11px] font-medium uppercase tracking-wider text-white/50">{t.explore.walk.draft}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {status === "ready" && frame && (
        <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 to-transparent px-4 pb-4 pt-10">
          <div className="mx-auto max-w-3xl">
            <div className="h-1 overflow-hidden rounded-full bg-white/15">
              <div className="h-full bg-gold" style={{ width: `${((frame.time - frame.start) / Math.max(1, frame.end - frame.start)) * 100}%` }} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className={btn} {...hold(-1)}>◀ {t.explore.walk.backward}</button>
              <button className={`${btn} ${frame.auto ? "border-gold bg-gold/25" : ""}`} onClick={() => { handle.current?.toggleAuto(); startAudio(); }}>
                {frame.auto ? `❚❚ ${t.explore.walk.pause}` : `▶ ${t.explore.walk.auto}`}
              </button>
              <button className={btn} {...hold(1)}>{t.explore.walk.forward} ▶</button>
              <button className={btn} onClick={() => setSound((s) => !s)}>{t.explore.sound}: {sound ? "✓" : "—"}</button>
              <span className="ml-auto text-xs text-white/55">{fmt(frame.time)} / {fmt(frame.end)} · {t.explore.walk.backend(frame.backend)}</span>
            </div>
            <p className="mt-2 text-xs text-white/50">{frame.ended ? t.explore.walk.end : t.explore.walk.help}</p>
          </div>
        </div>
      )}

      <AnimatePresence>
        {about && (
          <motion.div className="absolute inset-0 z-30 grid place-items-center bg-black/70 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAbout(false)}>
            <div className="max-w-lg rounded-[20px] border border-white/15 bg-night p-6 text-sm leading-relaxed text-white/80" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-display text-[26px] font-normal tracking-[-0.02em] text-white">{t.explore.walk.honesty}</h3>
              <p className="mt-3">{L(walk.honesty)}</p>
              <p className="mt-3 text-white/60">{L(walk.credits)} <a className="text-gold underline" href={walk.source} target="_blank" rel="noopener noreferrer">YouTube ↗</a></p>
              <button onClick={() => setAbout(false)} className="mt-5 rounded-full bg-white/10 px-4 py-2 font-medium text-white hover:bg-white/20">{t.close}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>,
    document.body,
  );
}
