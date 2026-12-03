"use client";
// The way in: the Kaaba at night, already moving, the greeting, and two
// doors (Makkah first, or Madinah first). Pointing at a door fills the
// screen with that city. Nobody has to decide: Rihla starts the journey by
// itself after a few seconds. A returning traveller continues where they
// left off.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n";
import { FIT_WORDS, media, say, stayOf, type City, type Fit } from "../pack";
import { COPY } from "./copy";
import { Stage } from "./Stage";
import { useJourney } from "./store";

const WAIT = 12;
const BACK: Record<City | "ALL", string> = { ALL: "v-kaaba-first", MAK: "v-arrive-night", MED: "med-piazza" };
const DOOR: Record<City, { img: string; ar: string; line: { en: string; id: string } }> = {
  MAK: { img: "/lite/v/v-arrive-night.webp", ar: "مكة المكرمة", line: { en: "Tawaf at midnight, Fajr from your window.", id: "Tawaf tengah malam, Subuh dari jendela kamar." } },
  MED: { img: "/story/med-piazza-sm.webp", ar: "المدينة المنورة", line: { en: "The umbrellas, the Green Dome, a quieter city.", id: "Payung pelataran, Kubah Hijau, kota yang lebih tenang." } },
};
const WHO: Fit[] = ["couple", "family", "elders", "group"];

export function Gate() {
  const { locale } = useLocale();
  const { first, stays, who } = useJourney();
  const set = useJourney.getState().set;
  const [hover, setHover] = useState<City | null>(null);
  const [left, setLeft] = useState(WAIT);
  const back = media(BACK[hover ?? "ALL"]);
  const returning = Object.keys(stays).length > 0;
  // Nothing starts by itself while a stay, a walk or the area is open.
  const busy = useJourney((s) => !!(s.walk || s.area || s.sheet || s.list || s.index));

  const start = (c: City, sound: boolean, resume = false) =>
    set({ first: c, phase: "reel", at: resume ? useJourney.getState().at : 0, playing: true, sound: sound || useJourney.getState().sound });

  useEffect(() => {
    if (hover || busy) return;
    if (left <= 0) return start(first, false);
    const id = window.setTimeout(() => setLeft((x) => x - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, hover, busy]);

  return (
    <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
      <Stage cur={back} paused={false} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_45%_at_50%_28%,rgba(15,14,11,.72),rgba(15,14,11,.35)_70%,transparent),linear-gradient(0deg,rgba(15,14,11,.95),rgba(15,14,11,.35)_55%,rgba(15,14,11,.5))]" />
      <div className="story-grain" />

      <div className="relative z-10 flex h-full flex-col items-center justify-between px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[12vh] text-center md:pb-12">
        <div>
          <motion.p className="font-arabic text-[clamp(2rem,4.6vw,3.4rem)] leading-none text-gold" dir="rtl" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 1.2 }}>
            السلام عليكم
          </motion.p>
          <motion.h1 className="mt-5 font-display text-[clamp(2.6rem,7vw,6.2rem)] leading-[0.95] tracking-[-0.04em]" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 1.1 }}>
            {say(COPY.welcome, locale)}
          </motion.h1>
          <motion.p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-white/75 md:text-[18px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5, duration: 1 }}>
            {say(COPY.promise, locale)}
          </motion.p>
          {/* Who is coming: one tap, optional; Rihla's suggestions follow it. */}
          <motion.div className="mt-6 flex flex-wrap items-center justify-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }}>
            <span className="mr-1 font-mono text-[10.5px] uppercase tracking-[.2em] text-white/50">{say(COPY.who, locale)}</span>
            {WHO.map((f) => (
              <button
                key={f}
                onClick={() => (set({ who: who === f ? undefined : f }), setLeft(WAIT))}
                className={`rounded-full border px-3.5 py-1.5 text-[13px] transition ${who === f ? "border-gold bg-gold text-night" : "border-white/20 bg-night/50 text-white/80 hover:border-gold"}`}
              >
                {say(FIT_WORDS[f], locale)}
              </button>
            ))}
          </motion.div>
        </div>

        <div className="w-full max-w-4xl">
          {returning && (
            <motion.button
              onClick={() => start(first, true, true)}
              className="mx-auto mb-4 flex items-center gap-3 rounded-full border border-gold/60 bg-night/70 py-2 pl-2 pr-5 text-[14px] text-white hover:border-gold"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 2.2 }}
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gold text-night">▶</span>
              {say(COPY.resume, locale)}
              <span className="text-white/50">· {(["MAK", "MED"] as City[]).map((c) => stayOf(stays[c])?.name).filter(Boolean).join(" · ")}</span>
            </motion.button>
          )}
          <p className="mb-3 font-mono text-[10.5px] uppercase tracking-[.24em] text-white/55">{say(COPY.startIn, locale)}</p>
          <div className="grid grid-cols-2 gap-3 md:gap-5">
            {(["MAK", "MED"] as City[]).map((c, i) => {
              const d = DOOR[c];
              const on = c === first;
              return (
                <motion.button
                  key={c}
                  onClick={() => start(c, true)}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setHover(c)}
                  onPointerLeave={() => setHover(null)}
                  className={`group relative h-[30vh] min-h-[180px] overflow-hidden rounded-[28px] text-left ring-1 transition md:h-[34vh] ${on ? "ring-gold/80" : "ring-white/20 hover:ring-gold/70"}`}
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1.8 + i * 0.12, type: "spring", damping: 20, stiffness: 120 }}
                  whileHover={{ y: -8 }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.img} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.6s] group-hover:scale-110" />
                  <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.95),rgba(15,14,11,.2)_65%)]" />
                  <span className="font-arabic absolute right-4 top-3 text-[26px] text-gold/80 md:text-[32px]" dir="rtl">{d.ar}</span>
                  <span className="absolute inset-x-4 bottom-4 md:inset-x-6 md:bottom-6">
                    <span className="block font-display text-[clamp(1.9rem,4vw,3.4rem)] leading-none tracking-[-0.03em]">{c === "MAK" ? "Makkah" : "Madinah"}</span>
                    <span className="mt-2 hidden text-[14px] text-white/70 sm:block">{say(d.line, locale)}</span>
                  </span>
                  <AnimatePresence>
                    {on && !hover && left > 0 && (
                      <motion.span className="absolute left-4 top-4 rounded-full bg-gold px-3 py-1 text-[11.5px] font-semibold text-night tnum" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        {say(COPY.autoStart(left), locale)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
