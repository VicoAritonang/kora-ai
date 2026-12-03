"use client";
// Scene 2, the hotels, lived on the city map. The camera falls from the
// whole valley onto the chosen hotel; its walk to the mosque draws itself
// along the real streets while a light walks it; everything within 1 km
// lights up around it (restaurants first, as a guest asks first). On the
// left, the hotel and the places near it as cards; on the right, the other
// hotels Rihla considered. Choosing one flies there; "Choose this hotel"
// asks Rihla to rebuild the packages around it.
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import type { Workspace } from "@/lib/api/client";
import { rupiah } from "@/lib/format";
import { useLocale, useT } from "@/i18n";
import { around, gateFor, GROUPS, heroOf, placeOf, say, STAYS, still, type City, type Group, type Near } from "@/features/lite/pack";
import { GROUP_COLOR } from "@/features/lite/journey/Area";
import type { Loaded } from "@/features/lite/journey/maps";
import { useConversation } from "@/features/workspace/ConversationContext";
import { C } from "../copy";
import { S } from "./copy";
import { fit, MapView, useScreen, type Box, type Pt } from "./MapView";
import { HotelPin, Pin, Ring, WalkLine } from "./marks";
import { hotelsOf, type Hotel } from "./model";
import { useStage } from "./store";

const CITY_NAME: Record<City, string> = { MAK: "Makkah", MED: "Madinah" };
const MOSQUE: Record<City, [number, number]> = { MAK: [21.4225, 39.8262], MED: [24.4684, 39.6112] };
const AROUND_PIC: Record<City, string[]> = { MAK: ["clock", "clock-marwa", "mak-night", "haram-minarets", "kaaba-tower", "haram-gate"], MED: ["med-umbrellas", "med-piazza", "med-dusk", "med-arcade"] };
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const picOfHotel = (h: Hotel) => still(h.stay ? heroOf(h.stay) : AROUND_PIC[h.city][hash(h.name) % AROUND_PIC[h.city].length]!);

export function useBox(): Box {
  const { w } = useScreen();
  return w >= 1024 ? { l: 440, r: 440, t: 120, b: 130 } : { l: 16, r: 16, t: 150, b: 300 };
}

export function StaysScene({ ws, searching }: { ws: Workspace | null; searching: boolean }) {
  const { locale } = useLocale();
  const { city, stay: picked, focus, set, take } = useStage();
  const box = useBox();
  const hotels = useMemo(() => (ws ? hotelsOf(ws, city) : []), [ws, city]);
  const sel = hotels.find((h) => h.key === picked) ?? hotels[0] ?? null;
  const s = sel?.stay;
  const [place, setPlace] = useState<string | null>(null);
  const group: Group = focus && focus !== "walk" ? focus : "food";
  const near = useMemo(() => (s ? around(s) : []), [s]);
  const gate = useMemo(() => (s ? gateFor(s) : null), [s]);
  const target: Near | undefined = useMemo(() => (s ? (placeOf(place ?? undefined, s.geo) ?? (gate ? placeOf(gate.id, s.geo) : undefined)) : undefined), [s, place, gate]);
  const shown = near.find((g) => g.group.key === group)?.items ?? [];
  const [loaded, setLoaded] = useState<(Loaded & { city: City }) | null>(null);
  // The walk, in local metres: computed once per hotel and target, not per frame.
  const route = useMemo<Pt[]>(() => {
    if (!loaded || !s || !target || s.city !== city || loaded.city !== city) return [];
    const xz = (g: [number, number]) => loaded.map.proj.xz(g[0], g[1]);
    return loaded.net?.route(xz(s.geo), xz(target.geo), "walk", 420) ?? [xz(s.geo), xz(target.geo)];
  }, [loaded, s, target, city]);

  const pick = (h: Hotel) => {
    setPlace(null);
    set({ stay: h.key, held: true });
  };

  return (
    <div className="absolute inset-0 overflow-hidden text-white">
      <MapView
        key={city}
        city={city}
        intro={({ map, w, h }) => {
          const m = map.proj.xz(MOSQUE[city][0], MOSQUE[city][1]);
          return { cx: m[0], cz: m[1], s: Math.min(w, h) / 26000 };
        }}
        ms={2200}
        onLoad={(l) => setLoaded({ ...l, city })}
        target={({ map, w, h }) => {
          const xz = (g: [number, number]) => map.proj.xz(g[0], g[1]);
          if (s) {
            const pts: Pt[] = [xz(s.geo)];
            if (target) pts.push(xz(target.geo));
            return fit(pts, w, h, box, { min: 900, max: 2.2, pad: 0.7 });
          }
          const geos = hotels.filter((x) => x.stay).map((x) => xz(x.stay!.geo));
          return fit(geos.length ? geos : [xz(MOSQUE[city])], w, h, box, { min: 1800, pad: 0.8 });
        }}
      >
        {(m) => {
          return (
            <g>
              {/* While Rihla chooses: every partner hotel, waiting. */}
              {!s &&
                STAYS.filter((x) => x.city === city).map((x, i) => {
                  const p = m.at(x.geo);
                  return (
                    <circle key={x.id} cx={p[0]} cy={p[1]} r="4" fill="#cfb27f" fillOpacity=".7">
                      {searching && <animate attributeName="opacity" values=".2;1;.2" dur="1.8s" begin={`${(i % 7) * 0.25}s`} repeatCount="indefinite" />}
                    </circle>
                  );
                })}
              {s && <Ring at={m.at(s.geo)} r={1000 * m.view.s} label="1 KM" />}
              {/* Everything within 1 km: the chosen kind bright. */}
              {near.flatMap((g) =>
                g.items.map((n) => {
                  const p = m.at(n.geo);
                  const on = g.group.key === group;
                  return <circle key={`${g.group.key}-${n.id}`} cx={p[0]} cy={p[1]} r={on ? 4.6 : 2.4} fill={GROUP_COLOR[g.group.key]} fillOpacity={on ? 0.95 : 0.35} stroke={on ? "#0c0c0e" : "none"} strokeWidth="1.2" onClick={() => setPlace(n.id)} style={{ cursor: "pointer" }} />;
                }),
              )}
              {/* The other hotels of the list. */}
              {hotels
                .filter((h) => h.stay && h.key !== sel?.key)
                .map((h) => (
                  <g key={h.key}>
                    <title>{h.name}</title>
                    <Pin at={m.at(h.stay!.geo)} onClick={() => pick(h)} />
                  </g>
                ))}
              {s && route.length > 1 && <WalkLine key={`${s.id}-${target?.id}-${take}`} pts={route.map(m.screen)} run={`${s.id}-${target?.id}-${take}`} ms={Math.min(7000, Math.max(3200, (target?.min ?? 5) * 700))} />}
              {target && <Pin at={m.at(target.geo)} label={say(target.name, locale)} sub={`${target.min} MIN · ${target.m} M`} color={target.group === "landmark" ? "#fff6e4" : GROUP_COLOR[target.group]} big side={m.at(target.geo)[0] < m.at(s!.geo)[0] ? "left" : "right"} />}
              {/* Labels of the nearest places of the chosen kind. */}
              {m.view.s > 0.9 &&
                shown.slice(0, 6).map((n) => {
                  const p = m.at(n.geo);
                  return (
                    <text key={`l-${n.id}`} x={p[0] + 8} y={p[1] + 4} fontSize="11" fill={GROUP_COLOR[group]} fontFamily="var(--font-sans)" style={{ paintOrder: "stroke", stroke: "#0c0c0e", strokeWidth: 3.5 }}>
                      {say(n.name, locale).slice(0, 26)}
                    </text>
                  );
                })}
              {s && sel && <HotelPin id={s.id} at={m.at(s.geo)} img={picOfHotel(sel)} label={sel.name} sub={`${s.walk.min} MIN ${locale === "id" ? "KE MASJID" : "TO THE MOSQUE"}`} />}
            </g>
          );
        }}
      </MapView>

      {/* The city. */}
      <div className="absolute left-5 top-[7.5rem] z-10 flex gap-1 rounded-full border border-white/12 bg-night/80 p-1 backdrop-blur md:left-12">
        {(["MAK", "MED"] as City[]).map((c) => (
          <button key={c} onClick={() => (setPlace(null), set({ city: c, stay: null, held: true }))} className={`rounded-full px-4 py-1.5 text-[13px] transition ${c === city ? "bg-gold font-semibold text-night" : "text-white/75 hover:text-white"}`}>
            {CITY_NAME[c]}
          </button>
        ))}
      </div>

      {searching && hotels.length === 0 && (
        <motion.p className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 rounded-full border border-gold/30 bg-night/85 px-5 py-2.5 text-[14px] text-gold backdrop-blur" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {say(S.searchingStays, locale)}
        </motion.p>
      )}

      {/* Left: the hotel and what is near it. */}
      <AnimatePresence mode="wait">
        {sel && (
          <motion.aside
            key={sel.key}
            className="absolute bottom-40 left-5 top-[11rem] z-10 hidden w-[25rem] flex-col overflow-hidden rounded-[26px] border border-white/10 bg-night/88 shadow-[0_40px_80px_-30px_rgba(0,0,0,.9)] backdrop-blur-xl lg:flex md:left-12"
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          >
            <HotelHead h={sel} gateName={gate ? say(gate.name, locale) : ""} />
            {s ? (
              <>
                <div className="flex flex-wrap gap-1.5 px-5 pt-4">
                  {place && (
                    <button onClick={() => setPlace(null)} className="rounded-full border border-gold/50 px-3 py-1 text-[12px] text-gold">
                      ← {say(S.backToGate, locale)}
                    </button>
                  )}
                  {near.map((g) => (
                    <button
                      key={g.group.key}
                      onClick={() => set({ focus: g.group.key, held: true })}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] transition ${g.group.key === group ? "border-transparent bg-white/12 text-white" : "border-white/12 text-white/60 hover:text-white"}`}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: GROUP_COLOR[g.group.key] }} />
                      {say(g.group.one, locale)} · {g.items.length}
                    </button>
                  ))}
                </div>
                <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto px-5 pb-5 [scrollbar-width:thin]">
                  {shown.slice(0, 24).map((n, i) => (
                    <PlaceRow key={n.id} n={n} i={i} on={place === n.id} onClick={() => setPlace(n.id)} />
                  ))}
                </div>
              </>
            ) : (
              <p className="p-5 text-[13.5px] leading-relaxed text-white/60">{say(S.notPartner, locale)}</p>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Right: the hotels Rihla considered. */}
      <motion.aside
        className="absolute bottom-40 right-3 z-10 flex w-[min(25rem,calc(100vw-1.5rem))] flex-col max-lg:top-auto max-lg:h-[11.5rem] lg:right-6 lg:top-[7.5rem]"
        initial={{ opacity: 0, x: 30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.5, duration: 0.6 }}
      >
        <p className="px-1 font-mono text-[11px] uppercase tracking-[.22em] text-gold">{say(S.stayKicker(CITY_NAME[city]), locale)}</p>
        <div className="mt-3 flex min-h-0 flex-1 gap-3 overflow-auto pb-1 pr-1 [scrollbar-width:thin] lg:flex-col">
          {hotels.map((h, i) => (
            <HotelCard key={h.key} h={h} i={i} on={h.key === sel?.key} onClick={() => pick(h)} />
          ))}
        </div>
      </motion.aside>
    </div>
  );
}

function HotelHead({ h, gateName }: { h: Hotel; gateName: string }) {
  const { locale } = useLocale();
  const t = useT();
  const { sendText, busy } = useConversation();
  const rec = useStage((x) => x.tier);
  const inPlan = h.tiers.length > 0;
  return (
    <div className="relative">
      <div className="relative h-40 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picOfHotel(h)} alt="" className="h-full w-full object-cover" />
        <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.96),rgba(15,14,11,.2)_70%)]" />
        <div className="absolute inset-x-5 bottom-3">
          <p className="font-display text-[25px] leading-[1.05] tracking-[-0.02em]">{h.name}</p>
          <p className="mt-1 text-[12px] text-white/60">
            {h.stay ? `${"★".repeat(h.stay.stars)} · ${say(h.stay.line, locale)}` : h.card.area}
          </p>
        </div>
      </div>
      <div className="flex items-end justify-between gap-4 px-5 pt-4">
        {h.stay ? (
          <div>
            <p className="font-display text-[44px] leading-none text-gold tnum">
              {h.stay.walk.min}
              <span className="ml-1.5 font-sans text-[13px] text-white/55">{say(S.minWalk, locale)}</span>
            </p>
            <p className="mt-1 text-[12.5px] text-white/55">{say(S.walkTo(gateName), locale)} · {h.stay.walk.m} m</p>
          </div>
        ) : (
          <div />
        )}
        <div className="text-right">
          <p className="font-mono text-[10px] uppercase tracking-[.14em] text-white/40">{say(S.nights(h.nights), locale)}</p>
          {inPlan ? (
            <p className="mt-1 rounded-full border border-gold/40 px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[.12em] text-gold">{h.tiers.map((x) => t.tiers[x] ?? x).join(" · ")}</p>
          ) : (
            <button disabled={busy} onClick={() => sendText(say(C.preferMsg(h.name), locale))} className="mt-1 rounded-full bg-gold px-3.5 py-1.5 text-[12.5px] font-semibold text-night hover:bg-[#dcc394] disabled:opacity-50">
              {say(S.choose, locale)}
            </button>
          )}
        </div>
      </div>
      {rec && !h.tiers.includes(rec) && inPlan && <span className="sr-only">{rec}</span>}
    </div>
  );
}

function PlaceRow({ n, i, on, onClick }: { n: Near; i: number; on: boolean; onClick: () => void }) {
  const { locale } = useLocale();
  return (
    <motion.button
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-[16px] border p-2 text-left transition ${on ? "border-gold/60 bg-gold/10" : "border-white/8 bg-white/[.025] hover:border-white/25"}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 + Math.min(i, 10) * 0.04 }}
    >
      <span className="relative grid h-14 w-16 shrink-0 place-items-center overflow-hidden rounded-[11px] bg-white/[.04]">
        {n.pic ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={still(n.pic.id)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="max-w-full truncate px-1 font-arabic text-[15px] text-gold/90" dir="rtl">
            {n.ar ?? GROUPS.find((g) => g.key === n.group)?.glyph}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] text-white">{say(n.name, locale)}</span>
        {n.line && <span className="block truncate text-[11.5px] text-white/50">{say(n.line, locale)}</span>}
        <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[.12em] text-white/40">
          {n.m} m{n.sar ? ` · ${n.sar[0]}–${n.sar[1]} SAR` : ""}
        </span>
      </span>
      <span className="shrink-0 pr-1 text-center">
        <span className="block font-display text-[24px] leading-none text-gold tnum">{n.min}</span>
        <span className="block font-mono text-[9px] uppercase tracking-[.1em] text-white/45">{locale === "id" ? "mnt" : "min"}</span>
      </span>
    </motion.button>
  );
}

function HotelCard({ h, i, on, onClick }: { h: Hotel; i: number; on: boolean; onClick: () => void }) {
  const { locale } = useLocale();
  const t = useT();
  return (
    <motion.button
      onClick={onClick}
      className={`group relative flex w-[17rem] shrink-0 overflow-hidden rounded-[20px] border text-left transition lg:w-full ${on ? "border-gold bg-gold/[.08]" : "border-white/10 bg-night/80 hover:border-white/30"} backdrop-blur`}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.6 + Math.min(i, 8) * 0.07 }}
    >
      <span className="relative h-auto w-24 shrink-0 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picOfHotel(h)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />
      </span>
      <span className="min-w-0 flex-1 p-3.5">
        <span className="block truncate text-[14.5px] font-medium text-white">{h.name}</span>
        <span className="mt-0.5 block text-[11.5px] text-white/50">
          {h.stay ? `${h.stay.walk.min} ${say(S.minWalk, locale)} · ${h.stay.walk.m} m` : (h.card.area ?? "")}
        </span>
        <span className="mt-2 flex items-center justify-between gap-2">
          {h.tiers.length > 0 ? (
            <span className="truncate rounded-full border border-gold/40 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[.1em] text-gold">{h.tiers.map((x) => t.tiers[x] ?? x).join(" · ")}</span>
          ) : (
            <span className="font-mono text-[9.5px] uppercase tracking-[.1em] text-white/35">{say(S.fromPrice, locale)}</span>
          )}
          <span className="shrink-0 font-display text-[15px] text-gold tnum">{rupiah(h.from)}</span>
        </span>
      </span>
    </motion.button>
  );
}
