"use client";
// The flights, not as tickets: the world in gold dots, the great circle
// from the traveller's city to Jeddah drawn as it is flown (a plane
// travels it), and the way home from Madinah dashed beneath. The fares
// sit under the map as quiet rows, the ones a package uses first.
import { motion, useInView } from "motion/react";
import { useMemo, useRef } from "react";
import type { FlightCard, Workspace } from "@/lib/api/client";
import { rupiah } from "@/lib/format";
import { useLocale, useT } from "@/i18n";
import { say } from "@/features/lite/pack";
import { C } from "./copy";
import { airport, originCode, usedFlights, when } from "./parse";
import { DOT_ROWS, DOT_STEP, DOT_TOP } from "./worldDots";

export type LL = { lat: number; lon: number };
export const JED: LL & { code: string; city: string } = { code: "JED", city: "Jeddah", lat: 21.6796, lon: 39.1565 };
export const MED: LL & { code: string; city: string } = { code: "MED", city: "Madinah", lat: 24.5534, lon: 39.705 };

/** Points along the great circle from a to b. */
export function arc(a: LL, b: LL, n = 64): LL[] {
  const r = Math.PI / 180;
  const v = (p: LL) => [Math.cos(p.lat * r) * Math.cos(p.lon * r), Math.cos(p.lat * r) * Math.sin(p.lon * r), Math.sin(p.lat * r)];
  const [p, q] = [v(a), v(b)];
  const d = Math.acos(Math.min(1, p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!));
  if (d < 1e-6) return [a, b];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const A = Math.sin((1 - t) * d) / Math.sin(d);
    const B = Math.sin(t * d) / Math.sin(d);
    const x = A * p[0]! + B * q[0]!;
    const y = A * p[1]! + B * q[1]!;
    const z = A * p[2]! + B * q[2]!;
    return { lat: Math.atan2(z, Math.hypot(x, y)) / r, lon: Math.atan2(y, x) / r };
  });
}

/** Great-circle distance in km. */
export const km = (a: LL, b: LL) => {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)));
};

export function Flights({ ws }: { ws: Workspace }) {
  const { locale } = useLocale();
  const t = useT();
  const code = originCode(ws);
  const from = airport(code ?? undefined);
  const flights = usedFlights(ws);
  if (!from && flights.length === 0) return null;
  const fromName = from?.city ?? ws.trip.origin?.label ?? "—";

  return (
    <section className="relative overflow-hidden bg-night text-white">
      <div className="mx-auto max-w-[80rem] px-5 pb-20 pt-20 md:px-12 md:pt-28">
        <p className="font-mono text-[11px] uppercase tracking-[.24em] text-gold">{say(C.airKicker, locale)}</p>
        <h2 className="mt-3 max-w-3xl font-display text-[clamp(2.1rem,4.4vw,4rem)] leading-[1] tracking-[-0.035em]">{say(C.airTitle(fromName), locale)}</h2>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/65">{say(C.airLead, locale)}</p>

        {from && <WorldArc from={from} />}

        {flights.length > 0 && (
          <div className="mt-8 divide-y divide-white/10 border-y border-white/10">
            {flights.slice(0, 4).map((f, i) => (
              <FlightRow key={f.id} f={f} i={i} tiers={f.used_by.map((x) => t.tiers[x] ?? x).join(" · ")} />
            ))}
          </div>
        )}
        <p className="mt-4 text-[12px] text-white/40">{say(C.partnerSoon, locale)}</p>
      </div>
    </section>
  );
}

function WorldArc({ from }: { from: LL & { code: string; city: string } }) {
  const { locale } = useLocale();
  const box = useRef<SVGSVGElement>(null);
  const seen = useInView(box, { once: true, margin: "-15% 0px" });

  // The frame: both ends with room around them, 2.4 : 1.
  const view = useMemo(() => {
    const lats = [from.lat, JED.lat, MED.lat];
    const lons = [from.lon, JED.lon, MED.lon];
    let w = Math.max(48, Math.max(...lons) - Math.min(...lons) + 30);
    let h = Math.max(24, Math.max(...lats) - Math.min(...lats) + 22);
    if (w / h < 2.4) w = h * 2.4;
    else h = w / 2.4;
    const cx = (Math.max(...lons) + Math.min(...lons)) / 2;
    const cy = (Math.max(...lats) + Math.min(...lats)) / 2;
    return { x0: cx - w / 2, x1: cx + w / 2, y0: cy + h / 2, y1: cy - h / 2, w, h };
  }, [from]);

  const W = 1200;
  const H = W / 2.4;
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
  // Drawn slightly above the surface: the arc bows away from the map.
  const lift = (pts: LL[], k: number) => pts.map((p, i) => ({ lat: p.lat + Math.sin((i / (pts.length - 1)) * Math.PI) * k, lon: p.lon }));
  const dist = km(from, JED);
  const out = path(lift(arc(from, JED), Math.min(9, dist / 900)));
  const home = path(lift(arc(MED, from), -Math.min(6, dist / 1400)));
  const [ox, oy] = px(from);
  const [jx, jy] = px(JED);
  const [mx, my] = px(MED);
  const dotR = Math.max(1.1, Math.min(2.6, (W / view.w) * 0.42));

  return (
    <div className="relative mt-10">
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${from.city} → Jeddah · Madinah → ${from.city}`}>
        <defs>
          <radialGradient id="arc-glow">
            <stop offset="0" stopColor="#cfb27f" stopOpacity=".55" />
            <stop offset="1" stopColor="#cfb27f" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="arc-line" x1="0" x2="1">
            <stop offset="0" stopColor="#cfb27f" stopOpacity=".2" />
            <stop offset="1" stopColor="#fff6e4" />
          </linearGradient>
        </defs>
        <g fill="rgba(255,246,228,.16)">
          {dots.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={dotR} />
          ))}
        </g>
        {/* Home from Madinah. */}
        <motion.path d={home} fill="none" stroke="rgba(159,185,143,.7)" strokeWidth="1.6" strokeDasharray="3 7" initial={{ opacity: 0 }} animate={seen ? { opacity: 1 } : {}} transition={{ delay: 2.6, duration: 1 }} />
        {/* Out to Jeddah. */}
        <path id="arc-out" d={out} fill="none" stroke="none" />
        <motion.path d={out} fill="none" stroke="#cfb27f" strokeOpacity=".25" strokeWidth="8" strokeLinecap="round" initial={{ pathLength: 0 }} animate={seen ? { pathLength: 1 } : {}} transition={{ duration: 2.4, ease: [0.45, 0, 0.2, 1] }} style={{ filter: "blur(4px)" }} />
        <motion.path d={out} fill="none" stroke="url(#arc-line)" strokeWidth="2.2" strokeLinecap="round" initial={{ pathLength: 0 }} animate={seen ? { pathLength: 1 } : {}} transition={{ duration: 2.4, ease: [0.45, 0, 0.2, 1] }} />
        {seen && (
          <g>
            <path d="M-11,0 L7,-1.4 L11,0 L7,1.4 Z M-1,-1 L-5,-9 L-2,-9 L4,-1 Z M-1,1 L-5,9 L-2,9 L4,1 Z M-10,-0.6 L-12,-4 L-10.5,-4 L-8,-0.6 Z M-10,0.6 L-12,4 L-10.5,4 L-8,0.6 Z" fill="#fff6e4" transform="scale(1.6)">
              <animateMotion dur="2.4s" fill="freeze" rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.2 1">
                <mpath href="#arc-out" />
              </animateMotion>
            </path>
          </g>
        )}
        {/* The ends. */}
        <g>
          <circle cx={ox} cy={oy} r="18" fill="url(#arc-glow)" />
          <circle cx={ox} cy={oy} r="4.5" fill="#fff6e4" />
          <Label x={ox} y={oy} name={from.city} code={from.code} />
        </g>
        <motion.g initial={{ opacity: 0, scale: 0.6 }} animate={seen ? { opacity: 1, scale: 1 } : {}} transition={{ delay: 2.3, duration: 0.6 }} style={{ transformOrigin: `${jx}px ${jy}px` }}>
          <circle cx={jx} cy={jy} r="30" fill="url(#arc-glow)" />
          <circle cx={jx} cy={jy} r="5" fill="#cfb27f" />
          <Label x={jx} y={jy} name={locale === "id" ? "Jeddah → Makkah" : "Jeddah → Makkah"} code="JED" below />
        </motion.g>
        <motion.g initial={{ opacity: 0 }} animate={seen ? { opacity: 1 } : {}} transition={{ delay: 2.7 }}>
          <circle cx={mx} cy={my} r="4" fill="#9fb98f" />
          <Label x={mx} y={my} name="Madinah" code="MED" />
        </motion.g>
      </svg>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-mono text-[11px] uppercase tracking-[.14em] text-white/50">
        <span>
          <span className="mr-2 inline-block h-[2px] w-6 bg-gold align-middle" />
          {from.code} → JED · {new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US").format(dist)} km
        </span>
        <span>
          <span className="mr-2 inline-block w-6 border-t-2 border-dashed border-[#9fb98f] align-middle" />
          MED → {from.code}
        </span>
      </div>
    </div>
  );
}

export function Label({ x, y, name, code, below }: { x: number; y: number; name: string; code: string; below?: boolean }) {
  const dy = below ? 34 : -20;
  return (
    <g transform={`translate(${x} ${y + dy})`}>
      <text textAnchor="middle" fontSize="17" fill="#fff6e4" fontFamily="var(--font-display)" style={{ paintOrder: "stroke", stroke: "#0f0e0b", strokeWidth: 5 }}>
        {name}
      </text>
      <text y={below ? 18 : -18} textAnchor="middle" fontSize="11" letterSpacing="2" fill="#cfb27f" fontFamily="var(--font-mono)" style={{ paintOrder: "stroke", stroke: "#0f0e0b", strokeWidth: 4 }}>
        {code}
      </text>
    </g>
  );
}

export function Leg({ dep, arr, label }: { dep?: string; arr?: string; label: string }) {
  const a = when(dep);
  const b = when(arr);
  if (!a) return null;
  const next = b && a.date && b.date && b.date > a.date;
  return (
    <div className="min-w-0">
      <p className="font-mono text-[10px] uppercase tracking-[.18em] text-white/45">
        {label} · {a.date}
      </p>
      <p className="mt-1 flex items-baseline gap-2 font-display text-[24px] leading-none tnum">
        {a.time}
        <span className="font-mono text-[11px] text-gold">{a.airport}</span>
        <span className="mx-1 h-px w-8 self-center bg-white/25" />
        {b?.time}
        <span className="font-mono text-[11px] text-gold">{b?.airport}</span>
        {next && <sup className="font-mono text-[10px] text-white/50">+1</sup>}
      </p>
    </div>
  );
}

function FlightRow({ f, i, tiers }: { f: FlightCard; i: number; tiers: string }) {
  const { locale } = useLocale();
  return (
    <motion.div className="grid items-center gap-4 py-5 md:grid-cols-[14rem_1fr_1fr_auto] md:gap-8" initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.07 }}>
      <div>
        <p className="text-[16px] font-medium">{f.carriers.join(" · ") || "—"}</p>
        <p className="mt-1 text-[12.5px] text-white/55">
          {f.stops ? say(C.stops(f.stops), locale) : say(C.direct, locale)}
          {f.hours ? ` · ${say(C.hours(Math.round(f.hours)), locale)}` : ""} · {say(C.baggage(f.baggage_kg ?? 0), locale)}
        </p>
        {tiers && <p className="mt-2 inline-block rounded-full border border-gold/40 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[.12em] text-gold">{say(C.inPackage(tiers), locale)}</p>}
      </div>
      <Leg dep={f.depart} arr={f.arrive} label={say(C.outbound, locale)} />
      <Leg dep={f.return_depart} arr={f.return_arrive} label={say(C.inbound, locale)} />
      <p className="font-display text-[26px] text-gold tnum md:text-right">{rupiah(f.price_idr)}</p>
    </motion.div>
  );
}
