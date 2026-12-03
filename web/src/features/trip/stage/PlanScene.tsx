"use client";
// Scene 3, the days, on the map rather than in words. Each day is drawn
// where it happens: the hotel of the chosen package, then each place of the
// day as a numbered pin, joined by the walk (along the streets) or the drive
// (a bow across the city). The days play one after another like a reel;
// the strip below jumps to any day; a day in the other city crosses over.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import type { ItineraryDay, Workspace } from "@/lib/api/client";
import { useLocale } from "@/i18n";
import { metres, say, still, type City } from "@/features/lite/pack";
import type { Loaded } from "@/features/lite/journey/maps";
import { picOf } from "../Plan";
import { S } from "./copy";
import { bow, fit, MapView, type Pt } from "./MapView";
import { HotelPin, Pin, WalkLine } from "./marks";
import { tierHotels } from "./model";
import { cityOfDay, isMove, stopsOf } from "./places";
import { picOfHotel, useBox } from "./StaysScene";
import { useStage } from "./store";

const DAY_MS = 7500;

export function PlanScene({ ws, caption }: { ws: Workspace | null; caption?: string }) {
  const { locale } = useLocale();
  const { day, set, tier: chosen, take } = useStage();
  const box = useBox();
  const days = useMemo(() => [...(ws?.itinerary ?? [])].sort((a, b) => a.day_index - b.day_index), [ws]);
  const i = Math.min(day, Math.max(0, days.length - 1));
  const d = days[i];
  const city: City = d ? cityOfDay(d) : "MAK";
  const tier = chosen ?? ws?.recommendation?.tier ?? ws?.packages[0]?.tier ?? "";
  const hotel = ws ? tierHotels(ws, tier)[city] : undefined;
  const stay = hotel?.stay;
  const stops = useMemo(() => (d ? stopsOf(d) : []), [d]);
  const [playing, setPlaying] = useState(true);
  const [loaded, setLoaded] = useState<(Loaded & { city: City }) | null>(null);

  // The reel: one day after another.
  useEffect(() => {
    if (!playing || days.length < 2) return;
    const h = setTimeout(() => {
      if (i >= days.length - 1) setPlaying(false);
      else set({ day: i + 1 });
    }, DAY_MS);
    return () => clearTimeout(h);
  }, [playing, i, days.length, set]);

  // Each leg in local metres: a walk along the streets when it is near, a
  // drive otherwise.
  const legs = useMemo(() => {
    if (!loaded || !d || loaded.city !== city) return [];
    const xz = (g: [number, number]) => loaded.map.proj.xz(g[0], g[1]);
    const out: { pts: Pt[]; walk: boolean; key: string }[] = [];
    let from = stay?.geo;
    for (const s of stops) {
      if (from) {
        const near = metres(from, s.place.geo) < 1600;
        const pts = near ? (loaded.net?.route(xz(from), xz(s.place.geo), "walk", 420) ?? [xz(from), xz(s.place.geo)]) : [xz(from), xz(s.place.geo)];
        out.push({ pts, walk: near, key: `${s.place.id}-${s.n}` });
      }
      from = s.place.geo;
    }
    return out;
  }, [loaded, d, stops, stay, city]);

  if (!d) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-[#0c0c0e] text-white/60">
        <p className="text-[15px]">{say(S.noDays, locale)}</p>
      </div>
    );
  }
  const moved = isMove(d, days[i - 1]);

  return (
    <div className="absolute inset-0 overflow-hidden text-white">
      <MapView
        key={city}
        city={city}
        onLoad={(l) => setLoaded({ ...l, city })}
        intro={({ map, w, h }) => {
          const g = stay?.geo ?? stops[0]!.place.geo;
          const m = map.proj.xz(g[0], g[1]);
          return { cx: m[0], cz: m[1], s: Math.min(w, h) / 30000 };
        }}
        target={({ map, w, h }) => {
          const pts: Pt[] = stops.map((s) => map.proj.xz(s.place.geo[0], s.place.geo[1]));
          if (stay) pts.push(map.proj.xz(stay.geo[0], stay.geo[1]));
          return fit(pts, w, h, box, { min: 700, max: 2.4, pad: 0.7 });
        }}
      >
        {(m) => (
          <g>
            {legs.map((l, k) =>
              l.walk ? (
                <WalkLine key={`${i}-${l.key}-${take}`} pts={l.pts.map(m.screen)} run={`${i}-${l.key}-${take}`} ms={2600} />
              ) : (
                <g key={`${i}-${l.key}`}>
                  <path d={bow(m.screen(l.pts[0]!), m.screen(l.pts[l.pts.length - 1]!))} fill="none" stroke="#cfb27f" strokeOpacity=".3" strokeWidth="10" style={{ filter: "blur(5px)" }} />
                  <motion.path
                    d={bow(m.screen(l.pts[0]!), m.screen(l.pts[l.pts.length - 1]!))}
                    fill="none"
                    stroke="#fff6e4"
                    strokeWidth="2.4"
                    strokeDasharray="6 7"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ delay: 0.8 + k * 0.9, duration: 1.6, ease: "easeInOut" }}
                  />
                </g>
              ),
            )}
            {stops.map((s, k) => (
              <Pin key={s.place.id} at={m.at(s.place.geo)} n={s.n} big label={say(s.place.name, locale)} color={k === 0 ? "#cfb27f" : "#e3c48f"} side={stay && m.at(s.place.geo)[0] < m.at(stay.geo)[0] ? "left" : "right"} />
            ))}
            {stay && hotel && <HotelPin id={`plan-${stay.id}`} at={m.at(stay.geo)} img={picOfHotel(hotel)} label={hotel.name} />}
          </g>
        )}
      </MapView>

      {/* The day. */}
      <AnimatePresence mode="wait">
        <motion.aside
          key={i}
          className="absolute left-5 top-[7.5rem] z-10 w-[min(25rem,calc(100vw-2.5rem))] overflow-hidden rounded-[26px] border border-white/10 bg-night/88 shadow-[0_40px_80px_-30px_rgba(0,0,0,.9)] backdrop-blur-xl md:left-12"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="relative h-36 overflow-hidden max-lg:h-24">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={still(picOf(d, i))} alt="" className="h-full w-full object-cover" style={{ animation: "niy-breathe 9s ease-in-out infinite alternate" }} />
            <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.95),rgba(15,14,11,.1)_60%,rgba(15,14,11,.75))]" />
            <p className="absolute left-5 top-4 font-mono text-[11px] uppercase tracking-[.22em] text-gold">
              {say(S.dayN(d.day_index + 1), locale)}
              {d.date ? ` · ${d.date}` : ""}
            </p>
            <p className="absolute inset-x-5 bottom-3 font-display text-[22px] leading-[1.1] tracking-[-0.01em]">{d.title}</p>
          </div>
          {moved && (
            <p className="flex items-center gap-2 border-b border-white/10 bg-gold/10 px-5 py-2.5 text-[12.5px] text-gold">
              <span aria-hidden>⟶</span> {say(S.move, locale)}
            </p>
          )}
          <ol className="space-y-2.5 p-5 max-lg:hidden">
            {stops.map((s, k) => (
              <motion.li key={s.place.id} className="flex gap-3" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + k * 0.25 }}>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-gold font-mono text-[11px] text-gold">{s.n}</span>
                <span className="min-w-0">
                  <span className="block text-[14px] text-white">{say(s.place.name, locale)}</span>
                  <span className="line-clamp-2 block text-[12px] leading-snug text-white/50">{s.act}</span>
                </span>
              </motion.li>
            ))}
          </ol>
          {caption && i === 0 && <p className="border-t border-white/10 px-5 py-3 text-[12.5px] italic leading-snug text-white/60 max-lg:hidden">{caption}</p>}
          {/* The reel's own clock. */}
          {playing && (
            <span className="absolute inset-x-0 bottom-0 block h-[2px] bg-white/10">
              <motion.span key={`clock-${i}`} className="block h-full bg-gold" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: DAY_MS / 1000, ease: "linear" }} />
            </span>
          )}
        </motion.aside>
      </AnimatePresence>

      {/* The days. */}
      <div className="absolute inset-x-0 bottom-28 z-10 flex justify-center px-3">
        <div className="flex max-w-full items-center gap-2 overflow-x-auto rounded-[22px] border border-white/10 bg-night/85 p-2 backdrop-blur-xl [scrollbar-width:none]">
          <button onClick={() => setPlaying(!playing)} className="grid h-14 w-14 shrink-0 place-items-center rounded-[14px] bg-gold text-[18px] text-night" aria-label={say(playing ? S.pause : S.play, locale)}>
            {playing ? "❚❚" : "▶"}
          </button>
          {days.map((x, k) => (
            <DayChip key={x.day_index} d={x} k={k} on={k === i} onClick={() => (setPlaying(false), set({ day: k, held: true }))} />
          ))}
        </div>
      </div>
    </div>
  );
}

function DayChip({ d, k, on, onClick }: { d: ItineraryDay; k: number; on: boolean; onClick: () => void }) {
  const { locale } = useLocale();
  return (
    <button onClick={onClick} className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-[14px] border-2 transition ${on ? "border-gold" : "border-transparent opacity-70 hover:opacity-100"}`} title={d.title}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={still(picOf(d, k))} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.85),transparent)]" />
      <span className="absolute bottom-1 left-2 font-mono text-[10px] uppercase tracking-[.1em] text-white">
        {say(S.dayN(d.day_index + 1), locale)}
      </span>
      <span className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${cityOfDay(d) === "MED" ? "bg-[#9fb98f]" : "bg-gold"}`} />
    </button>
  );
}
