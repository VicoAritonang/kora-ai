"use client";
// Scene 4, the packages. The cards stand on the right, like the tickets;
// the one in hand is played on the map at once: its Makkah hotel and the
// walk to the Haram, then (the doors of a train ride later) its Madinah
// hotel and the walk to the Prophet's Mosque, again and again, so two
// packages are compared by what they are like to live, not by their lines.
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Workspace, WorkspacePackage } from "@/lib/api/client";
import { money } from "@/lib/format";
import { useLocale, useT } from "@/i18n";
import { gateFor, placeOf, say, type City } from "@/features/lite/pack";
import type { Loaded } from "@/features/lite/journey/maps";
import { Orb } from "@/features/orb/Orb";
import { PackageSheet } from "@/features/packages/PackageCards";
import { useConversation } from "@/features/workspace/ConversationContext";
import { simHref } from "../parse";
import { S } from "./copy";
import { fit, MapView, type Pt } from "./MapView";
import { HotelPin, Pin, Ring, WalkLine } from "./marks";
import { tierHotels } from "./model";
import { picOfHotel, useBox } from "./StaysScene";
import { useStage } from "./store";

const ORDER = ["hemat", "seimbang", "nyaman"];
const CITY_MS = 7000;
const CITY_NAME: Record<City, string> = { MAK: "Makkah", MED: "Madinah" };

export function PackagesScene({ ws }: { ws: Workspace | null }) {
  const { locale } = useLocale();
  const { conversationId } = useConversation();
  const { tier: chosen, set, take } = useStage();
  const box = useBox();
  const pkgs = useMemo(() => [...(ws?.packages ?? [])].sort((a, b) => ORDER.indexOf(a.tier) - ORDER.indexOf(b.tier)), [ws]);
  const p = pkgs.find((x) => x.tier === chosen) ?? pkgs.find((x) => x.recommended) ?? pkgs[0];
  const hotels = useMemo(() => (ws && p ? tierHotels(ws, p.tier) : {}), [ws, p]);
  const cities = (["MAK", "MED"] as City[]).filter((c) => hotels[c]?.stay);
  const [ci, setCi] = useState(0);
  const city: City = cities[ci % Math.max(1, cities.length)] ?? "MAK";
  const h = hotels[city];
  const stay = h?.stay;
  const gate = useMemo(() => (stay ? placeOf(gateFor(stay).id, stay.geo) : undefined), [stay]);
  const [sheet, setSheet] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<(Loaded & { city: City }) | null>(null);

  // The simulation: one city, then the other.
  useEffect(() => setCi(0), [p?.tier]);
  useEffect(() => {
    if (cities.length < 2) return;
    const t = setTimeout(() => setCi((x) => x + 1), CITY_MS);
    return () => clearTimeout(t);
  }, [ci, cities.length, p?.tier]);

  const route = useMemo<Pt[]>(() => {
    if (!loaded || loaded.city !== city || !stay || !gate) return [];
    const xz = (g: [number, number]) => loaded.map.proj.xz(g[0], g[1]);
    return loaded.net?.route(xz(stay.geo), xz(gate.geo), "walk", 420) ?? [xz(stay.geo), xz(gate.geo)];
  }, [loaded, city, stay, gate]);

  if (!p) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-[#0c0c0e] text-white/60">
        <p className="text-[15px]">{say(S.noPackages, locale)}</p>
      </div>
    );
  }
  const href = ws ? simHref(ws, conversationId, p.tier) : null;

  return (
    <div className="absolute inset-0 overflow-hidden text-white">
      <AnimatePresence>
        <motion.div key={`${city}-${p.tier}`} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
          <MapView
            city={city}
            onLoad={(l) => setLoaded({ ...l, city })}
            intro={({ map, w, h: H }) => {
              const g = stay?.geo ?? [21.4225, 39.8262];
              const m = map.proj.xz(g[0], g[1]);
              return { cx: m[0], cz: m[1], s: Math.min(w, H) / 9000 };
            }}
            ms={1800}
            target={({ map, w, h: H }) => {
              if (!stay) return null;
              const pts: Pt[] = [map.proj.xz(stay.geo[0], stay.geo[1])];
              if (gate) pts.push(map.proj.xz(gate.geo[0], gate.geo[1]));
              return fit(pts, w, H, box, { min: 480, max: 3.2, pad: 0.6 });
            }}
          >
            {(m) =>
              stay && h ? (
                <g>
                  <Ring at={m.at(stay.geo)} r={500 * m.view.s} label="500 M" />
                  {route.length > 1 && <WalkLine pts={route.map(m.screen)} run={`${p.tier}-${city}-${ci}-${take}`} ms={Math.min(5600, Math.max(2600, stay.walk.min * 600))} />}
                  {gate && <Pin at={m.at(gate.geo)} label={say(gate.name, locale)} sub={`${stay.walk.min} MIN · ${stay.walk.m} M`} color="#fff6e4" big side="left" />}
                  <HotelPin id={`pk-${stay.id}`} at={m.at(stay.geo)} img={picOfHotel(h)} label={h.name} sub={`${h.nights} ${locale === "id" ? "MALAM" : "NIGHTS"} · ${CITY_NAME[city].toUpperCase()}`} />
                </g>
              ) : null
            }
          </MapView>
        </motion.div>
      </AnimatePresence>

      {/* Which city is playing. */}
      <div className="absolute left-5 top-[7.5rem] z-10 flex items-center gap-1 rounded-full border border-white/12 bg-night/80 p-1 backdrop-blur md:left-12">
        {cities.map((c, k) => (
          <button key={c} onClick={() => setCi(k)} className={`relative overflow-hidden rounded-full px-4 py-1.5 text-[13px] transition ${c === city ? "bg-white/12 text-white" : "text-white/60 hover:text-white"}`}>
            {CITY_NAME[c]}
            {c === city && cities.length > 1 && (
              <motion.span key={`${p.tier}-${ci}`} className="absolute bottom-0 left-0 h-[2px] bg-gold" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: CITY_MS / 1000, ease: "linear" }} />
            )}
          </button>
        ))}
      </div>

      {/* The package in hand, in one line. */}
      <motion.div key={p.tier} className="absolute bottom-40 left-5 z-10 max-w-[min(30rem,calc(100vw-2.5rem))] rounded-[22px] border border-white/10 bg-night/88 p-5 backdrop-blur-xl max-lg:hidden md:left-12" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <p className="font-mono text-[10.5px] uppercase tracking-[.2em] text-gold">{say(S.simTier, locale)}</p>
        <p className="mt-2 text-[14px] leading-snug text-white/80">{p.stay}</p>
        <p className="mt-1 text-[12.5px] text-white/50">{p.flight}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => setSheet(p.id)} className="rounded-full border border-white/20 px-4 py-2 text-[13px] hover:border-gold">
            {say(S.details, locale)}
          </button>
          {href && (
            <Link href={href} className="rounded-full bg-gold px-4 py-2 text-[13px] font-semibold text-night hover:bg-[#dcc394]">
              ▶ {say(S.fullSim, locale)}
            </Link>
          )}
        </div>
      </motion.div>

      {/* The cards. */}
      <motion.aside
        className="absolute bottom-40 right-3 z-10 flex w-[min(25rem,calc(100vw-1.5rem))] flex-col max-lg:h-[13rem] lg:right-6 lg:top-[7.5rem]"
        initial={{ opacity: 0, x: 30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.5, duration: 0.6 }}
      >
        <p className="px-1 font-mono text-[11px] uppercase tracking-[.22em] text-gold">{say(S.pkKicker, locale)}</p>
        {ws?.recommendation?.reason && (
          <p className="mt-2 flex items-start gap-2 px-1 text-[12.5px] leading-snug text-white/60 max-lg:hidden">
            <Orb size={18} />
            <span>{ws.recommendation.reason}</span>
          </p>
        )}
        <div className="mt-3 flex min-h-0 flex-1 gap-3 overflow-auto pb-1 pr-1 [scrollbar-width:thin] lg:flex-col">
          {pkgs.map((x, k) => (
            <Card key={x.id} p={x} k={k} on={x.tier === p.tier} onClick={() => set({ tier: x.tier, held: true })} />
          ))}
        </div>
        {pkgs.some((x) => x.sandbox) && <p className="mt-2 px-1 font-mono text-[9.5px] uppercase tracking-[.12em] text-white/35">{locale === "id" ? "Harga simulasi (sandbox)" : "Simulated prices (sandbox)"}</p>}
      </motion.aside>
      {sheet && <PackageSheet id={sheet} conversationId={conversationId} onClose={() => setSheet(null)} onSwitch={setSheet} />}
    </div>
  );
}

function Card({ p, k, on, onClick }: { p: WorkspacePackage; k: number; on: boolean; onClick: () => void }) {
  const { locale } = useLocale();
  const t = useT();
  const over = p.shortfall.amount > 0;
  return (
    <motion.button
      onClick={onClick}
      className={`relative w-[16rem] shrink-0 overflow-hidden rounded-[22px] border p-5 text-left transition lg:w-full ${on ? "border-gold bg-[linear-gradient(160deg,rgba(207,178,127,.18),rgba(15,14,11,.9))]" : "border-white/10 bg-night/85 hover:border-white/30"} backdrop-blur`}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.6 + k * 0.1 }}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-[.2em] text-gold">{t.tiers[p.tier] ?? p.tier}</span>
        {p.recommended && (
          <span className="flex items-center gap-1 rounded-full bg-gold py-0.5 pl-0.5 pr-2 font-mono text-[9px] uppercase tracking-[.1em] text-night">
            <Orb size={13} /> Rihla
          </span>
        )}
      </span>
      <span className="mt-3 block font-display text-[34px] leading-none tracking-[-0.02em] tnum">{money(p.total)}</span>
      <span className={`mt-1.5 block text-[12px] tnum ${over ? "text-[#e8a597]" : "text-white/55"}`}>
        {over ? `${money(p.shortfall)} ${say(S.over, locale)}` : p.budget ? `${money(p.remaining)} ${say(S.left, locale)}` : t.feasibility[p.feasibility]}
      </span>
      <span className="mt-3 flex h-1 gap-px overflow-hidden rounded-full bg-white/10" aria-hidden>
        {[
          [p.bar.live_pct, "bg-live"],
          [p.bar.estimate_pct, "bg-est"],
          [p.bar.buffer_pct, "bg-brass-line"],
          [p.bar.over_pct, "bg-bad"],
        ].map(([pct, c], i) => (Number(pct) > 0 ? <span key={i} className={String(c)} style={{ width: `${pct}%` }} /> : null))}
      </span>
      <span className="mt-3 line-clamp-2 block text-[12px] leading-snug text-white/60">{p.stay}</span>
    </motion.button>
  );
}
