"use client";
// The end of the reel: the trip in one view (the cities in order, the hotel
// and the nights in each), changeable in one tap, and Rihla ready to price
// it. Behind it, the two cities keep moving.
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { useOrb } from "@/features/orb/store";
import { cityOf, FIT_WORDS, heroOf, media, pick, say, stayOf, suggest, type City } from "../pack";
import { COPY } from "./copy";
import { Nights, usePrice } from "./Plan";
import { Stage } from "./Stage";
import { useJourney } from "./store";

const BACKS = ["v-haram-aerial", "med-night-piazza", "v-mataf-above", "med-dusk"];

export function End() {
  const { locale } = useLocale();
  const { first, stays, nights, who, from } = useJourney();
  const set = useJourney.getState().set;
  const price = usePrice();
  const launching = useOrb((s) => s.launching);
  const [b, setB] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setB((x) => x + 1), 7000);
    return () => window.clearInterval(id);
  }, []);
  // Cities without a hotel get Rihla's pick, so the plan is never empty.
  useEffect(() => {
    const s = useJourney.getState();
    for (const c of ["MAK", "MED"] as City[]) if (!s.stays[c]) s.choose(c, suggest(c, s.who).pick.id);
  }, []);
  const order: City[] = first === "MAK" ? ["MAK", "MED"] : ["MED", "MAK"];
  const total = nights.MAK + nights.MED;
  return (
    <motion.div className="absolute inset-0 overflow-y-auto" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }}>
      <div className="fixed inset-0">
        <Stage cur={media(BACKS[b % BACKS.length]!)} next={media(BACKS[(b + 1) % BACKS.length]!)} paused={false} />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.96),rgba(15,14,11,.7)_55%,rgba(15,14,11,.5))]" />
      </div>
      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col justify-center px-5 py-16 md:px-10">
        <p className="font-mono text-[11px] uppercase tracking-[.24em] text-gold">{say(COPY.plan, locale)} · {total} {say(COPY.nights, locale)}</p>
        <h1 className="mt-3 font-display text-[clamp(2.8rem,7vw,6rem)] leading-[0.95] tracking-[-0.04em]">{say(COPY.endTitle, locale)}</h1>
        <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-white/75">{say(COPY.endLead, locale)}</p>

        <div className="mt-9 grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
          {order.map((c, i) => {
            const s = stayOf(stays[c]);
            return (
              <div key={c} className="contents">
                {i === 1 && (
                  <div className="flex items-center justify-center text-center md:flex-col">
                    <span className="font-mono text-[10px] uppercase tracking-[.2em] text-white/50">Haramain</span>
                    <span className="mx-3 h-px w-10 bg-gold/60 md:mx-0 md:my-2 md:h-10 md:w-px" />
                    <span className="text-[12px] text-white/60">{locale === "id" ? "2 j 15 m" : "2 h 15 m"}</span>
                  </div>
                )}
                <motion.div className="overflow-hidden rounded-[26px] border border-white/12 bg-night/80" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.15 }}>
                  {s && (
                    <button onClick={() => set({ sheet: s.id })} className="group relative block h-40 w-full overflow-hidden text-left">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={pick(media(heroOf(s)), true)} alt="" className="h-full w-full object-cover transition-transform duration-[1.4s] group-hover:scale-110" />
                      <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.9),transparent_60%)]" />
                      <span className="absolute bottom-3 left-4 font-mono text-[10.5px] uppercase tracking-[.2em] text-gold">{i + 1} · {cityOf(c)}</span>
                    </button>
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-display text-[24px] leading-tight tracking-[-0.02em]">{s?.name ?? say(COPY.notYet, locale)}</p>
                        {s && <p className="mt-0.5 text-[13px] text-white/60">{s.walk.min} {say(COPY.minWalk, locale)} · {say(s.walk.side, locale)}</p>}
                      </div>
                      <button onClick={() => set({ list: c })} className="shrink-0 rounded-full border border-white/20 px-3 py-1 text-[12px] text-white/75 hover:border-gold hover:text-white">
                        {say(COPY.change, locale)}
                      </button>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Nights c={c} />
                      {s && (
                        <>
                          <button onClick={() => set({ walk: { stay: s.id } })} className="rounded-full border border-white/20 px-3 py-1.5 text-[12px] text-white/80 hover:border-gold hover:text-white">
                            {s.walk.min}′ · {say(COPY.walkTo, locale)}
                          </button>
                          <button onClick={() => set({ area: s.id })} className="rounded-full border border-white/20 px-3 py-1.5 text-[12px] text-white/80 hover:border-gold hover:text-white">
                            ◎ {say(COPY.around, locale)}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>

        <div className="mt-9 flex flex-wrap items-center gap-3">
          {from && (
            <a href={`/c/${from}`} className="flex items-center gap-3 rounded-full bg-paper py-3 pl-6 pr-7 text-[16px] font-semibold text-ink transition hover:bg-white">
              ← {say(COPY.backToPlan, locale)}
            </a>
          )}
          <button onClick={price} disabled={launching} className="group flex items-center gap-3 rounded-full bg-gold py-2 pl-2 pr-7 text-[16px] font-semibold text-night transition hover:bg-[#dcc394] disabled:opacity-70">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-night">
              <Orb mode={launching ? "thinking" : "idle"} size={34} />
            </span>
            {say(COPY.price, locale)} →
          </button>
          <button onClick={() => set({ phase: "reel", at: 0, playing: true })} className="rounded-full border border-white/25 px-5 py-3 text-[14px] text-white/85 hover:border-gold hover:text-white">
            ↺ {say(COPY.watchAgain, locale)}
          </button>
          <button onClick={() => set({ index: true })} className="rounded-full border border-white/25 px-5 py-3 text-[14px] text-white/85 hover:border-gold hover:text-white">
            ▦ {say(COPY.all, locale)}
          </button>
        </div>
        {who && <p className="mt-4 text-[13px] text-white/50">{locale === "id" ? "Disesuaikan untuk" : "Suited to"}: {say(FIT_WORDS[who], locale)}</p>}
      </div>
    </motion.div>
  );
}
