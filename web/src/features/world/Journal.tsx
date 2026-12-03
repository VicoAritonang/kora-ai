"use client";
// The traveller's journal: a passport page on marble-white paper, the one
// light surface in a night world. Every place stepped into leaves an ink
// stamp (its name running round the rim, the Arabic in the middle, the
// date), set a little crooked and overlapping like real stamps; places
// still waiting are dotted outlines. Below, the plan and the hand-off.
import { AnimatePresence, motion } from "motion/react";
import type { ExploreProfile } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { EndCard } from "@/features/story/Story";
import { hasRoom } from "./rooms";
import { useWorld } from "./store";

/** The places a journal lists, in the order of a first Umrah. */
const ORDER = ["haram", "kaaba", "safa", "clock-tower", "jabal-nour", "arafat", "mina", "station-mak", "nabawi", "green-dome", "bab-salam", "rawdah", "baqi", "quba", "qiblatain", "uhud", "station-med"];
const INKS = ["#8a6936", "#2e6a54", "#7a2e24", "#1f3a5f"];

export function Journal({ profile, onGo }: { profile: ExploreProfile; onGo: (place: string) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const { journal, stamps } = useWorld();
  const places = ORDER.map((id) => profile.places.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p && hasRoom(p.id));
  const count = stamps.filter((s) => places.some((p) => p.id === s)).length;
  return (
    <AnimatePresence>
      {journal && (
        <motion.div className="fixed inset-0 z-40 flex justify-end bg-black/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => useWorld.getState().set({ journal: false })}>
          <motion.aside
            className="grain relative h-full w-full max-w-[500px] overflow-y-auto bg-paper px-5 pb-8 pt-[88px] text-ink shadow-[-30px_0_80px_-20px_rgba(0,0,0,.8)] md:px-8"
            initial={{ x: "100%", rotate: 2 }}
            animate={{ x: 0, rotate: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: "100% 0" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* The page's border: a girih band. */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-3 opacity-60">
              <svg className="h-full w-full" aria-hidden>
                <rect width="100%" height="100%" fill="url(#w-girih)" />
              </svg>
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[.22em] text-brass">{t.world.journal} · Niyvaru</p>
                <h2 className="mt-2 font-display text-[42px] leading-[0.95] tracking-[-0.035em]">{t.world.journalTitle}</h2>
                <p className="mt-3 flex items-center gap-3 text-[13px] text-muted">
                  <span className="relative h-1 w-28 overflow-hidden rounded-full bg-ink/10">
                    <motion.span className="absolute inset-y-0 left-0 bg-brass" initial={{ width: 0 }} animate={{ width: `${(count / places.length) * 100}%` }} transition={{ duration: 1.2, delay: 0.4 }} />
                  </span>
                  {t.world.stampsCount(count, places.length)}
                </p>
              </div>
              <button onClick={() => useWorld.getState().set({ journal: false })} className="grid h-9 w-9 place-items-center rounded-full text-ink/60 hover:bg-ink/5 hover:text-ink" aria-label={t.close}>
                ✕
              </button>
            </div>
            <div className="mt-7 grid grid-cols-3 gap-x-1 gap-y-0 sm:grid-cols-4">
              {places.map((p, i) => {
                const on = stamps.includes(p.id);
                const name = locale === "id" ? p.name.id : p.name.en;
                return (
                  <motion.button
                    key={p.id}
                    onClick={() => onGo(p.id)}
                    className="group relative -my-1 flex justify-center"
                    initial={{ opacity: 0, scale: on ? 1.5 : 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.25 + i * 0.04, type: on ? "spring" : "tween", damping: 13, stiffness: 200 }}
                    title={name}
                  >
                    <Seal on={on} ar={p.arabic?.split(" · ")[0] ?? ""} name={name} tilt={((i * 37) % 23) - 11} ink={INKS[i % INKS.length]!} size={104} />
                    {!on && <span className="absolute inset-x-0 bottom-3 text-center text-[10px] leading-tight text-ink/35 group-hover:text-ink/70">{name}</span>}
                  </motion.button>
                );
              })}
            </div>
            <div className="mt-8 rounded-[26px] bg-night p-1 text-white shadow-[0_30px_60px_-30px_rgba(22,20,15,.7)]">
              <EndCard profile={profile} />
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date()).toUpperCase();

/** An ink stamp: the place's name round the rim, its Arabic name inside,
 * the date across. Unvisited, a dotted outline. */
export function Seal({ on, ar, name = "", tilt = 0, size = 76, ink = "#8a6936" }: { on: boolean; ar: string; name?: string; tilt?: number; size?: number; ink?: string }) {
  const id = `rim-${name.replace(/[^a-z0-9]/gi, "")}-${size}`;
  return (
    <span className="relative grid place-items-center transition-transform duration-500 group-hover:rotate-0" style={{ width: size, height: size, transform: `rotate(${tilt}deg)`, color: on ? ink : "rgba(22,20,15,.22)" }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" style={{ filter: on ? "url(#w-ink)" : undefined }} aria-hidden>
        <defs>
          <path id={id} d="M50,50 m-36,0 a36,36 0 1,1 72,0 a36,36 0 1,1 -72,0" />
        </defs>
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth={on ? 2.4 : 1.2} strokeDasharray={on ? undefined : "3 4"} />
        <circle cx="50" cy="50" r="28" fill="none" stroke="currentColor" strokeWidth="1" />
        {on && (
          <>
            <text fontSize="8.2" fill="currentColor" fontFamily="var(--font-mono)" letterSpacing="1.6">
              <textPath href={`#${id}`} startOffset="0">
                {`${name.toUpperCase()} ✦ NIYVARU ✦ ${name.toUpperCase()} ✦`.slice(0, 64)}
              </textPath>
            </text>
            <rect x="18" y="45" width="64" height="11" fill="var(--color-paper, #f4f4f1)" stroke="currentColor" strokeWidth="1" />
            <text x="50" y="53.2" textAnchor="middle" fontSize="7" fill="currentColor" fontFamily="var(--font-mono)" letterSpacing="0.8">
              {DATE}
            </text>
          </>
        )}
      </svg>
      <span className="font-arabic relative -mt-7 max-w-[52%] text-center leading-tight" style={{ fontSize: size * 0.12 }} dir="rtl">
        {on ? ar : ""}
      </span>
    </span>
  );
}
