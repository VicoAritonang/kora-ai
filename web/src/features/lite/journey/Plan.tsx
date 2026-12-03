"use client";
// The plan, writing itself: the cities in the order chosen, the hotel in
// each, the nights. In the corner while the reel plays; full width at the
// end, where the nights can be changed and Rihla prices it.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useLocale } from "@/i18n";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { cityOf, plannerPrompt, say, stayOf, type City } from "../pack";
import { COPY } from "./copy";
import { useJourney } from "./store";

export function usePrice() {
  const { locale } = useLocale();
  const launch = useLaunchKora();
  return () => {
    const s = useJourney.getState();
    void launch(plannerPrompt(locale, { first: s.first, stays: s.stays, nights: s.nights, who: s.who }));
  };
}

export function PlanDock() {
  const { locale } = useLocale();
  const { first, stays, nights } = useJourney();
  const price = usePrice();
  const [open, setOpen] = useState(false);
  const order: City[] = first === "MAK" ? ["MAK", "MED"] : ["MED", "MAK"];
  const total = nights.MAK + nights.MED;
  const any = order.some((c) => stays[c]);
  return (
    <div className="chrome absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-20 md:bottom-12 md:right-10">
      {/* Phones: a pill that opens. */}
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full border border-gold/50 bg-night/85 py-1.5 pl-1.5 pr-4 text-[13px] md:hidden">
        <span className="grid h-7 min-w-7 place-items-center rounded-full bg-gold px-1.5 font-mono text-[11px] font-bold text-night tnum">{total}</span>
        {say(COPY.plan, locale)}
      </button>
      {/* Phones: opened from the pill. Larger screens: always there. */}
      <div className={`${open ? "absolute bottom-12 right-0 block" : "hidden"} w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-[22px] border border-white/12 bg-night/90 md:static md:block`}>
            <div className="px-4 pb-3 pt-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[.22em] text-gold">{say(COPY.plan, locale)} · {total} {say(COPY.nights, locale)}</p>
              <ul className="mt-2.5 space-y-2">
                {order.map((c) => {
                  const s = stayOf(stays[c]);
                  return (
                    <li key={c} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block text-[12px] text-white/55">{cityOf(c)}</span>
                        <AnimatePresence mode="wait">
                          <motion.button
                            key={s?.id ?? "none"}
                            onClick={() => useJourney.getState().set(s ? { sheet: s.id } : { list: c })}
                            className={`block max-w-full truncate text-left text-[14px] ${s ? "text-white hover:text-gold" : "italic text-white/40 hover:text-white/70"}`}
                            initial={{ opacity: 0, y: 6, color: "#cfb27f" }}
                            animate={{ opacity: 1, y: 0, color: s ? "#ffffff" : "rgba(255,255,255,.4)" }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.5 }}
                          >
                            {s ? s.name : say(COPY.notYet, locale)}
                          </motion.button>
                        </AnimatePresence>
                      </span>
                      <span className="shrink-0 font-mono text-[12px] text-white/70 tnum">
                        {s ? `${s.walk.min}′ · ` : ""}
                        {nights[c]} {say(COPY.nights, locale)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <button onClick={price} disabled={!any} className="block w-full border-t border-white/10 px-4 py-3 text-left text-[13.5px] font-medium text-white transition enabled:hover:bg-gold enabled:hover:text-night disabled:text-white/35">
              {say(COPY.price, locale)} →
            </button>
      </div>
    </div>
  );
}

/** Nights in a city, one tap up or down. */
export function Nights({ c }: { c: City }) {
  const { locale } = useLocale();
  const n = useJourney((s) => s.nights[c]);
  const set = (v: number) => useJourney.getState().set({ nights: { ...useJourney.getState().nights, [c]: Math.max(1, Math.min(14, v)) } });
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-night/60 p-1">
      <button onClick={() => set(n - 1)} className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10" aria-label="−">−</button>
      <span className="min-w-[4.5rem] text-center text-[14px] tnum">
        {n} {say(COPY.nights, locale)}
      </span>
      <button onClick={() => set(n + 1)} className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10" aria-label="+">+</button>
    </span>
  );
}
