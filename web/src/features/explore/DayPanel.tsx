"use client";
// A trip told day by day on the map: the days as chips, the day's story,
// its stops numbered as they are on the map (tap one to fly there), what
// the map cannot show yet, and play / pause / previous / next.
import { motion } from "motion/react";
import { useLocale, useT } from "@/i18n";
import type { ExploreProfile } from "@/lib/api/client";
import type { Director } from "./director";
import { useExplore } from "./store";

const CTRL = "grid h-9 min-w-9 place-items-center rounded-full border border-white/20 px-3 text-xs font-medium text-white transition hover:border-gold hover:bg-gold hover:text-night disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-white";

export function DayPanel({ director, profile }: { director: Director; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const day = useExplore((s) => s.day);
  if (!day) return null;
  const d = day.plan.days[day.index]!;
  const r = day.routes[day.index]!;
  const city = profile.cities.find((c) => c.id === r.city);
  const nameOf = (id: string) => {
    const p = profile.places.find((x) => x.id === id);
    if (p) return locale === "id" ? p.name.id : p.name.en;
    const q = profile.pois.find((x) => x.id === id);
    return q?.name.en || q?.name.ar || id;
  };
  const last = day.plan.days.length - 1;
  return (
    <motion.aside
      className="absolute right-3 top-[124px] z-20 flex max-h-[calc(100vh-240px)] w-[min(350px,calc(100vw-24px))] flex-col overflow-hidden rounded-[20px] border border-white/12 bg-night/80 shadow-2xl backdrop-blur-md"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.day.kicker}</p>
          <p className="mt-1 truncate text-xs text-white/55">{day.plan.title}</p>
        </div>
        <button onClick={() => director.closePlan()} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label={t.explore.day.close}>
          ✕
        </button>
      </div>

      <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1" role="tablist">
        {day.plan.days.map((x, i) => (
          <button
            key={`${x.label}-${i}`}
            role="tab"
            aria-selected={i === day.index}
            onClick={() => void director.showDay(i)}
            className={`shrink-0 rounded-full px-3 py-1 font-mono text-[10.5px] uppercase tracking-[.1em] transition ${i === day.index ? "bg-gold text-night" : "border border-white/15 text-white/70 hover:text-white"}`}
          >
            {x.label || String(i + 1)}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {city && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">{locale === "id" ? city.name.id : city.name.en}</span>}
          {r.transfer && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[11px] text-gold">{t.explore.day.train}</span>}
        </div>
        <h2 className="mt-2 font-display text-[24px] font-normal leading-tight tracking-[-0.02em]">{d.title}</h2>
        {d.body && <p className="mt-2 text-[13.5px] leading-relaxed text-white/70">{d.body}</p>}
        {r.stops.length === 0 && <p className="mt-3 text-sm text-white/60">{t.explore.day.empty}</p>}
        <ol className="mt-3 space-y-1">
          {r.stops.map((s, k) => (
            <li key={s.id}>
              <button
                onClick={() => void director.playFrom(k, false)}
                className={`flex w-full items-start gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/10 ${k === day.stop ? "bg-white/10" : ""}`}
              >
                <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[11px] font-bold ${k === day.stop ? "bg-white text-night" : "bg-gold text-night"}`}>{k + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{nameOf(s.id)}</span>
                  <span className="block truncate text-xs text-white/55">{s.act}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {r.unmatched.length > 0 && (
          <div className="mt-3 rounded-2xl bg-white/5 px-3 py-2">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/45">{t.explore.day.offMap}</p>
            <ul className="mt-1 space-y-0.5 text-xs text-white/60">
              {r.unmatched.map((a) => (
                <li key={a}>· {a}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-5 py-3">
        <button className={CTRL} disabled={day.index === 0} onClick={() => void director.showDay(day.index - 1)} aria-label={t.explore.day.prev}>
          ←
        </button>
        <button
          className={`${CTRL} flex-1 border-gold/60 bg-gold/20`}
          disabled={r.stops.length === 0}
          onClick={() => {
            if (day.playing) director.stopTour();
            else void director.playFrom(day.stop >= 0 && day.stop < r.stops.length - 1 ? day.stop + 1 : 0);
          }}
        >
          {day.playing ? `❚❚ ${t.explore.day.pause}` : `▶ ${t.explore.day.play}`}
        </button>
        <button className={CTRL} disabled={day.index === last} onClick={() => void director.showDay(day.index + 1)} aria-label={t.explore.day.next}>
          →
        </button>
      </div>
    </motion.aside>
  );
}
