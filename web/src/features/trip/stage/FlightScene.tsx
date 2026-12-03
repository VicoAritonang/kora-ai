"use client";
// Scene 1, the flight. The world in gold dots fills the screen; the great
// circle from the traveller's city to Jeddah is drawn as it is flown. While
// Rihla searches, the plane keeps flying the arc (the search is the
// journey's first leg); when fares arrive they slide in as tickets on the
// right. "Land in Makkah" dives into Jeddah before the doors close.
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import type { FlightCard, Workspace } from "@/lib/api/client";
import { rupiah } from "@/lib/format";
import { useLocale, useT } from "@/i18n";
import { say } from "@/features/lite/pack";
import { C } from "../copy";
import { JED, Label, Leg, MED, arc, km, type LL } from "../Flights";
import { airport, originCode, usedFlights } from "../parse";
import { DOT_ROWS, DOT_STEP, DOT_TOP } from "../worldDots";
import { S } from "./copy";

type End = LL & { code: string; city: string };

export function FlightScene({ ws, searching, diving }: { ws: Workspace | null; searching: boolean; diving: boolean }) {
  const { locale } = useLocale();
  const t = useT();
  const from = airport(originCode(ws) ?? undefined);
  const flights = ws ? usedFlights(ws) : [];
  const cityName = from?.city ?? ws?.trip.origin?.label ?? "";
  const looking = searching && flights.length === 0;

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0c0c0e] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_35%_55%,rgba(207,178,127,.08),transparent_70%)]" />
      {/* The world. */}
      <div className="absolute inset-x-0 bottom-[19rem] top-48 flex items-center lg:bottom-36 lg:right-[27rem] lg:top-64">
        <World from={from} looking={looking} diving={diving} />
      </div>

      {/* The words. */}
      <motion.div className="absolute left-5 right-5 top-[7.5rem] max-w-xl md:left-12 lg:top-32" initial={{ opacity: 0, y: 14 }} animate={{ opacity: diving ? 0 : 1, y: 0 }} transition={{ delay: 0.4, duration: 0.8 }}>
        <p className="font-mono text-[11px] uppercase tracking-[.26em] text-gold">{say(S.flyKicker, locale)}</p>
        <h2 className="mt-2 font-display text-[clamp(1.6rem,3.6vw,3.4rem)] leading-[1] tracking-[-0.03em] lg:mt-3">{cityName ? say(S.flyTitle(cityName), locale) : say(S.scene.flights, locale)}</h2>
        <AnimatePresence>
          {looking && (
            <motion.p className="mt-4 flex items-center gap-3 text-[14.5px] text-gold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <span className="relative block h-px w-24 overflow-hidden bg-white/15">
                <span className="absolute inset-y-0 block w-1/3 bg-gold" style={{ animation: "niy-slide 1.6s ease-in-out infinite" }} />
              </span>
              {cityName ? say(S.searching(cityName), locale) : say(S.searchingAny, locale)}
            </motion.p>
          )}
        </AnimatePresence>
      </motion.div>

      {/* The tickets. */}
      <motion.aside
        className="absolute bottom-24 left-3 right-3 z-10 flex h-[16rem] flex-col lg:bottom-40 lg:left-auto lg:right-6 lg:top-[7.5rem] lg:h-auto lg:w-[26rem]"
        initial={{ opacity: 0, x: 40 }}
        animate={{ opacity: diving ? 0 : 1, x: diving ? 40 : 0 }}
        transition={{ delay: diving ? 0 : 0.6, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-baseline justify-between px-1">
          <p className="font-mono text-[11px] uppercase tracking-[.22em] text-gold">{say(S.tickets, locale)}</p>
          {flights.length > 0 && <p className="text-[12px] text-white/45">{say(S.ticketsLead, locale)}</p>}
        </div>
        <div className="mt-3 flex min-h-0 flex-1 gap-3 overflow-x-auto pr-1 [scrollbar-width:thin] max-lg:[&>*]:w-[19rem] max-lg:[&>*]:shrink-0 lg:block lg:space-y-3 lg:overflow-y-auto lg:overflow-x-visible">
          {flights.length === 0 && looking && [0, 1, 2].map((i) => <Skeleton key={i} i={i} />)}
          {flights.length === 0 && !looking && <p className="rounded-[20px] border border-white/10 bg-white/[.03] p-5 text-[14px] text-white/60">{say(S.noFlights, locale)}</p>}
          {flights.slice(0, 8).map((f, i) => (
            <Ticket key={f.id} f={f} i={i} tiers={f.used_by.map((x) => t.tiers[x] ?? x).join(" · ")} />
          ))}
          {flights.length > 0 && <p className="px-1 pt-1 text-[11.5px] text-white/35">{say(C.partnerSoon, locale)}</p>}
        </div>
      </motion.aside>
    </div>
  );
}

function World({ from, looking, diving }: { from: End | null; looking: boolean; diving: boolean }) {
  const { locale } = useLocale();
  const origin: End = from ?? { code: "", city: "", lat: 6, lon: 100 };
  const view = useMemo(() => {
    const lats = [origin.lat, JED.lat, MED.lat];
    const lons = [origin.lon, JED.lon, MED.lon];
    let w = Math.max(60, Math.max(...lons) - Math.min(...lons) + 34);
    let h = Math.max(30, Math.max(...lats) - Math.min(...lats) + 26);
    if (w / h < 1.9) w = h * 1.9;
    else h = w / 1.9;
    const cx = (Math.max(...lons) + Math.min(...lons)) / 2;
    const cy = (Math.max(...lats) + Math.min(...lats)) / 2;
    return { x0: cx - w / 2, x1: cx + w / 2, y0: cy + h / 2, y1: cy - h / 2, w, h };
  }, [origin.lat, origin.lon]);
  const W = 1200;
  const H = W / 1.9;
  const px = (p: LL) => [((p.lon - view.x0) / view.w) * W, ((view.y0 - p.lat) / view.h) * H] as const;
  const dots = useMemo(() => {
    const out: [number, number][] = [];
    DOT_ROWS.forEach((row, r) => {
      const lat = DOT_TOP - r * DOT_STEP;
      if (lat > view.y0 + 2 || lat < view.y1 - 2) return;
      for (const run of row.split(",")) {
        const [s, n] = run.split(":").map(Number) as [number, number];
        for (let c = s; c < s + n; c++) {
          const lon = -180 + c * DOT_STEP;
          if (lon < view.x0 - 2 || lon > view.x1 + 2) continue;
          out.push([((lon - view.x0) / view.w) * W, ((view.y0 - lat) / view.h) * H]);
        }
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  const path = (pts: LL[]) => pts.map((p, i) => `${i ? "L" : "M"}${px(p)[0].toFixed(1)},${px(p)[1].toFixed(1)}`).join(" ");
  const lift = (pts: LL[], k: number) => pts.map((p, i) => ({ lat: p.lat + Math.sin((i / (pts.length - 1)) * Math.PI) * k, lon: p.lon }));
  const dist = from ? km(from, JED) : 0;
  const out = from ? path(lift(arc(from, JED), Math.min(9, dist / 900))) : "";
  const home = from ? path(lift(arc(MED, from), -Math.min(6, dist / 1400))) : "";
  const [ox, oy] = px(origin);
  const [jx, jy] = px(JED);
  const [mx, my] = px(MED);
  const dotR = Math.max(1.1, Math.min(2.6, (W / view.w) * 0.42));

  return (
    <motion.div
      className="w-full"
      style={{ transformOrigin: `${(jx / W) * 100}% ${(jy / H) * 100}%` }}
      initial={{ scale: 1.08, opacity: 0 }}
      animate={diving ? { scale: 9, opacity: 0.4 } : { scale: 1, opacity: 1 }}
      transition={diving ? { duration: 1.4, ease: [0.55, 0, 0.75, 0.2] } : { duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={from ? `${from.city} → Jeddah` : "Jeddah"}>
        <defs>
          <radialGradient id="fs-glow">
            <stop offset="0" stopColor="#cfb27f" stopOpacity=".55" />
            <stop offset="1" stopColor="#cfb27f" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="fs-line" x1="0" x2="1">
            <stop offset="0" stopColor="#cfb27f" stopOpacity=".2" />
            <stop offset="1" stopColor="#fff6e4" />
          </linearGradient>
        </defs>
        <g fill="rgba(255,246,228,.16)">
          {dots.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={dotR} />
          ))}
        </g>
        {from && (
          <>
            <motion.path d={home} fill="none" stroke="rgba(159,185,143,.7)" strokeWidth="1.6" strokeDasharray="3 7" initial={{ opacity: 0 }} animate={{ opacity: looking ? 0 : 1 }} transition={{ delay: 2.6, duration: 1 }} />
            <path id="fs-arc" d={out} fill="none" stroke="none" />
            <motion.path d={out} fill="none" stroke="#cfb27f" strokeOpacity=".25" strokeWidth="8" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.4, delay: 0.5, ease: [0.45, 0, 0.2, 1] }} style={{ filter: "blur(4px)" }} />
            <motion.path d={out} fill="none" stroke="url(#fs-line)" strokeWidth="2.2" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.4, delay: 0.5, ease: [0.45, 0, 0.2, 1] }} />
            {/* The plane: round and round while Rihla searches, then home to Jeddah. */}
            <path key={looking ? "loop" : "land"} d="M-11,0 L7,-1.4 L11,0 L7,1.4 Z M-1,-1 L-5,-9 L-2,-9 L4,-1 Z M-1,1 L-5,9 L-2,9 L4,1 Z M-10,-0.6 L-12,-4 L-10.5,-4 L-8,-0.6 Z M-10,0.6 L-12,4 L-10.5,4 L-8,0.6 Z" fill="#fff6e4" transform="scale(1.7)">
              {looking ? (
                <animateMotion dur="4.2s" repeatCount="indefinite" rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.55 1">
                  <mpath href="#fs-arc" />
                </animateMotion>
              ) : (
                <animateMotion dur="2.9s" begin="0.5s" fill="freeze" rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.2 1">
                  <mpath href="#fs-arc" />
                </animateMotion>
              )}
            </path>
            <g>
              <circle cx={ox} cy={oy} r="18" fill="url(#fs-glow)" />
              <circle cx={ox} cy={oy} r="4.5" fill="#fff6e4" />
              <Label x={ox} y={oy} name={from.city} code={from.code} />
            </g>
          </>
        )}
        <g>
          <circle cx={jx} cy={jy} r="30" fill="url(#fs-glow)">
            <animate attributeName="r" values="22;34;22" dur="3s" repeatCount="indefinite" />
          </circle>
          <circle cx={jx} cy={jy} r="5" fill="#cfb27f" />
          <Label x={jx} y={jy} name={locale === "id" ? "Jeddah → Makkah" : "Jeddah → Makkah"} code="JED" below />
        </g>
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: looking ? 0.4 : 1 }} transition={{ delay: 2.7 }}>
          <circle cx={mx} cy={my} r="4" fill="#9fb98f" />
          <Label x={mx} y={my} name="Madinah" code="MED" />
        </motion.g>
      </svg>
      {from && (
        <p className="mt-2 px-6 font-mono text-[11px] uppercase tracking-[.14em] text-white/45 md:px-12">
          <span className="mr-2 inline-block h-[2px] w-6 bg-gold align-middle" />
          {from.code} → JED · {new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US").format(dist)} km
          <span className="ml-6 mr-2 inline-block w-6 border-t-2 border-dashed border-[#9fb98f] align-middle" />
          MED → {from.code}
        </p>
      )}
    </motion.div>
  );
}

function Skeleton({ i }: { i: number }) {
  return (
    <motion.div className="relative h-[8.5rem] overflow-hidden rounded-[22px] border border-white/10 bg-white/[.03]" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 + i * 0.15 }}>
      <span className="absolute inset-0 bg-[linear-gradient(100deg,transparent_30%,rgba(255,246,228,.06)_50%,transparent_70%)] bg-[length:200%_100%]" style={{ animation: "niy-shimmer 1.8s linear infinite" }} />
      <span className="absolute left-5 top-5 h-3 w-28 rounded-full bg-white/10" />
      <span className="absolute left-5 top-12 h-6 w-48 rounded-full bg-white/[.07]" />
      <span className="absolute bottom-5 left-5 h-3 w-20 rounded-full bg-white/10" />
      <span className="absolute bottom-5 right-5 h-5 w-24 rounded-full bg-gold/20" />
    </motion.div>
  );
}

function Ticket({ f, i, tiers }: { f: FlightCard; i: number; tiers: string }) {
  const { locale } = useLocale();
  return (
    <motion.article
      className={`relative overflow-hidden rounded-[22px] border p-5 ${tiers ? "border-gold/45 bg-[linear-gradient(160deg,rgba(207,178,127,.14),rgba(255,255,255,.02))]" : "border-white/10 bg-white/[.03]"}`}
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.15 + i * 0.09, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* The ticket's notches. */}
      <span className="absolute -left-2 top-[58%] h-4 w-4 rounded-full bg-[#0c0c0e]" />
      <span className="absolute -right-2 top-[58%] h-4 w-4 rounded-full bg-[#0c0c0e]" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[15.5px] font-medium">{f.carriers.join(" · ") || "—"}</p>
          <p className="mt-0.5 text-[12px] text-white/55">
            {f.stops ? say(C.stops(f.stops), locale) : say(C.direct, locale)}
            {f.hours ? ` · ${say(C.hours(Math.round(f.hours)), locale)}` : ""} · {say(C.baggage(f.baggage_kg ?? 0), locale)}
          </p>
        </div>
        <p className="shrink-0 font-display text-[22px] leading-none text-gold tnum">{rupiah(f.price_idr)}</p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-dashed border-white/15 pt-3 [&_p.font-display]:text-[16px] lg:[&_p.font-display]:text-[19px]">
        <Leg dep={f.depart} arr={f.arrive} label={say(C.outbound, locale)} />
        <Leg dep={f.return_depart} arr={f.return_arrive} label={say(C.inbound, locale)} />
      </div>
      {(tiers || f.kind === "estimate") && (
        <p className="mt-3 flex flex-wrap gap-2">
          {tiers && <span className="rounded-full border border-gold/40 px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[.12em] text-gold">{say(C.inPackage(tiers), locale)}</span>}
          {f.kind === "estimate" && <span className="rounded-full border border-white/20 px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[.12em] text-white/60">{say(S.estimate, locale)}</span>}
        </p>
      )}
    </motion.article>
  );
}
