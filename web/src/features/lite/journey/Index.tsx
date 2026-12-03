"use client";
// Every moment at a glance, by chapter: a wall of pictures to jump into,
// for the traveller who would rather wander than watch.
import { motion } from "motion/react";
import { useEffect, useMemo } from "react";
import { useLocale } from "@/i18n";
import { chapters, journey, media, mediaOf, say, stayOf } from "../pack";
import { COPY } from "./copy";
import { warm } from "./Stage";
import { useJourney } from "./store";

export function Index() {
  const { locale } = useLocale();
  const { first, at, stays, phase } = useJourney();
  const set = useJourney.getState().set;
  const list = useMemo(() => journey(first), [first]);
  const chs = useMemo(() => chapters(first), [first]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && set({ index: false });
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [set]);
  return (
    <motion.div className="absolute inset-0 z-40 overflow-y-auto bg-night/[.97]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="mx-auto max-w-[96rem] px-5 pb-16 pt-8 md:px-10">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-none tracking-[-0.03em]">{say(COPY.all, locale)}</h2>
          <button onClick={() => set({ index: false })} className="rounded-full border border-white/20 px-4 py-2 text-[13px] text-white/80 hover:border-gold hover:text-white">✕ {say(COPY.back, locale)}</button>
        </div>
        {chs.map((c) => (
          <section key={c.id} className="mt-9">
            <p className="font-mono text-[11px] uppercase tracking-[.24em] text-gold">{say(c.title, locale)}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {list.slice(c.from, c.to).map((m, k) => {
                const i = c.from + k;
                const st = m.city !== "RAIL" ? stayOf(stays[m.city]) : undefined;
                const pic = mediaOf(m, st);
                const thumb = pic.kind === "video" ? pic.poster! : pic.sm;
                return (
                  <motion.button
                    key={m.id}
                    onClick={() => set({ at: i, index: false, phase: "reel", playing: true })}
                    onPointerEnter={() => warm(media(pic.id))}
                    className={`group relative aspect-[4/5] overflow-hidden rounded-[20px] text-left ring-1 ${i === at && phase === "reel" ? "ring-2 ring-gold" : "ring-white/10 hover:ring-gold/60"}`}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(0.6, i * 0.02) }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumb} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] group-hover:scale-110" />
                    <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.92),transparent_60%)]" />
                    {pic.kind === "video" && <span className="absolute right-3 top-3 rounded-full bg-night/70 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[.14em] text-white/80">▶ film</span>}
                    <span className="absolute inset-x-3 bottom-3">
                      <span className="block font-mono text-[10px] text-gold tnum">{m.clock}</span>
                      <span className="mt-0.5 block font-display text-[19px] leading-[1.05] tracking-[-0.01em]">{say(m.title, locale)}</span>
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </motion.div>
  );
}
