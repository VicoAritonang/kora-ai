"use client";
// Everything within 1 km of a stay, grouped the way a guest asks: the holy
// places, a mosque for every prayer, where to eat, coffee, shops, gardens.
// The hotel fills one side with a radar of what surrounds it (no map to
// read: distance outward, direction around); the other side lists each
// group, nearest first, with the minutes on foot and the way to walk there.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { around, compass, GROUPS, heroOf, media, say, stayOf, still, type Group, type Near, type Stay } from "../pack";
import { COPY } from "./copy";
import { Stage } from "./Stage";
import { useJourney } from "./store";
import { AREA } from "./walkCopy";

export const GROUP_COLOR: Record<Group, string> = {
  landmark: "#fff6e4",
  mosque: "#cfb27f",
  food: "#e3a56b",
  cafe: "#c39a6b",
  shop: "#a9bdd1",
  park: "#8fc19b",
};

export function AreaView({ stayId }: { stayId: string }) {
  const s = stayOf(stayId);
  if (!s) return null;
  return <Area key={stayId} s={s} />;
}

function Area({ s }: { s: Stay }) {
  const { locale } = useLocale();
  const set = useJourney.getState().set;
  const from = useJourney((x) => x.from);
  const groups = useMemo(() => around(s, 1000), [s]);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const [only, setOnly] = useState<Group | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const mosques = groups.find((g) => g.group.key === "mosque")?.items.length ?? 0;
  const tables = groups.find((g) => g.group.key === "food")?.items.length ?? 0;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && set({ area: null });
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id]);

  const walk = (to?: string) => set({ area: null, walk: { stay: s.id, to } });
  const shown = only ? groups.filter((g) => g.group.key === only) : groups;

  return (
    <motion.div className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-night lg:flex-row" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
      {/* The hotel and its radar. */}
      <div className="relative h-[38vh] shrink-0 overflow-hidden lg:h-auto lg:w-[44%]">
        <Stage cur={media(heroOf(s))} paused={false} move="in" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.97),rgba(15,14,11,.55)_45%,rgba(15,14,11,.35))]" />
        <div className="absolute left-4 top-[max(.9rem,env(safe-area-inset-top))] z-10 flex flex-wrap gap-2 md:left-8 md:top-6">
          <button onClick={() => set({ area: null })} className="rounded-full border border-white/20 bg-night/70 px-4 py-2 text-[13px] text-white/85 hover:border-gold hover:text-white">
            ← {say(COPY.backShort, locale)}
          </button>
          {from && (
            <a href={`/c/${from}`} className="rounded-full border border-gold/50 bg-night/70 px-4 py-2 text-[13px] text-gold hover:bg-gold hover:text-night">
              {say(COPY.backToPlan, locale)}
            </a>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 z-10 px-5 pb-5 md:px-10 md:pb-10">
          <p className="font-mono text-[11px] uppercase tracking-[.22em] text-gold">{say(AREA.kicker(total), locale)}</p>
          <h2 className="mt-2 font-display text-[clamp(2rem,3.6vw,3.6rem)] leading-[0.98] tracking-[-0.035em]">{say(AREA.title(s.name), locale)}</h2>
          <p className="mt-3 hidden max-w-md text-[14.5px] leading-relaxed text-white/70 lg:block">{say(AREA.lead, locale)}</p>
          <motion.p className="mt-4 hidden w-max max-w-full items-center gap-2.5 rounded-full bg-night/80 py-1 pl-1 pr-4 text-[12.5px] text-white/85 ring-1 ring-gold/30 lg:flex" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}>
            <Orb mode="acting" size={22} />
            {say(AREA.saidOpen(s.name, mosques, tables), locale)}
          </motion.p>
          <div className="mt-6 hidden items-end gap-6 lg:flex">
            <Radar s={s} groups={groups} only={only} hover={hover} />
            <button onClick={() => walk()} className="mb-2 flex items-center gap-3 rounded-full bg-gold py-1.5 pl-1.5 pr-5 text-[14px] font-semibold text-night hover:bg-[#dcc394]">
              <span className="grid h-9 min-w-9 place-items-center rounded-full bg-night px-2 font-mono text-[12px] text-gold tnum">{s.walk.min}′</span>
              {say(AREA.walkMosque, locale)}
            </button>
          </div>
        </div>
      </div>

      {/* The groups. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden">
        <div className="sticky top-0 z-10 flex gap-2 overflow-x-auto bg-night/95 px-4 py-3 md:px-8 md:pt-6 [&::-webkit-scrollbar]:hidden">
          <Chip on={!only} onClick={() => setOnly(null)} label={`${say(AREA.all, locale)} · ${total}`} />
          {groups.map((g) => (
            <Chip key={g.group.key} on={only === g.group.key} onClick={() => setOnly(only === g.group.key ? null : g.group.key)} label={`${say(g.group.one, locale)} · ${g.items.length}`} color={GROUP_COLOR[g.group.key]} />
          ))}
          <button onClick={() => walk()} className="ml-auto shrink-0 rounded-full bg-gold px-4 py-1.5 text-[12.5px] font-semibold text-night lg:hidden">
            {s.walk.min}′ · {say(AREA.walkMosque, locale)}
          </button>
        </div>
        <div className="space-y-12 px-4 pb-16 pt-4 md:px-8">
          {shown.map((g, gi) => (
            <GroupRow key={g.group.key} title={say(g.group.title, locale)} group={g.group.key} items={g.items} delay={gi * 0.08} onHover={setHover} onWalk={walk} open={!!only} />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function Chip({ on, onClick, label, color }: { on: boolean; onClick: () => void; label: string; color?: string }) {
  return (
    <button onClick={onClick} className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] transition ${on ? "border-gold bg-gold/15 text-white" : "border-white/15 text-white/70 hover:border-white/40 hover:text-white"}`}>
      {color && <span className="h-2 w-2 rotate-45" style={{ background: color }} />}
      {label}
    </button>
  );
}

const FIRST = 6;

function GroupRow({ title, group, items, delay, onHover, onWalk, open }: { title: string; group: Group; items: Near[]; delay: number; onHover: (id: string | null) => void; onWalk: (to: string) => void; open: boolean }) {
  const { locale } = useLocale();
  const [more, setMore] = useState(open);
  useEffect(() => setMore(open), [open]);
  const list = more ? items : items.slice(0, FIRST);
  return (
    <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
      <header className="mb-4 flex items-baseline justify-between gap-4 border-b border-white/10 pb-3">
        <h3 className="flex items-center gap-3 font-display text-[26px] leading-none tracking-[-0.02em]">
          <span className="h-2.5 w-2.5 rotate-45" style={{ background: GROUP_COLOR[group] }} />
          {title}
        </h3>
        <span className="font-mono text-[11px] text-white/50 tnum">
          {say(AREA.nearest, locale)} {items[0]!.min}′
        </span>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        <AnimatePresence initial={false}>
          {list.map((n, i) => (
            <PlaceCard key={n.id} n={n} i={i} onHover={onHover} onWalk={onWalk} />
          ))}
        </AnimatePresence>
      </div>
      {items.length > FIRST && (
        <button onClick={() => setMore(!more)} className="mt-4 text-[13px] text-white/60 underline-offset-4 hover:text-white hover:underline">
          {more ? say(AREA.less, locale) : `${say(AREA.more(items.length - FIRST), locale)} →`}
        </button>
      )}
    </motion.section>
  );
}

const TRUTH = { own: null, building: COPY.building, nearby: COPY.nearby, illustration: COPY.illustration } as const;

function PlaceCard({ n, i, onHover, onWalk }: { n: Near; i: number; onHover: (id: string | null) => void; onWalk: (to: string) => void }) {
  const { locale } = useLocale();
  const label = n.pic ? TRUTH[n.pic.truth] : null;
  return (
    <motion.article
      layout
      className="group relative overflow-hidden rounded-[20px] border border-white/10 bg-white/[.025] transition-colors hover:border-gold/50"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ delay: Math.min(i, 8) * 0.04, duration: 0.5 }}
      onPointerEnter={() => onHover(n.id)}
      onPointerLeave={() => onHover(null)}
    >
      {n.pic ? (
        <div className="relative h-32 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={still(n.pic.id)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-[1.4s] group-hover:scale-110" />
          <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.85),transparent_60%)]" />
          {label && <span className="absolute right-2.5 top-2.5 rounded-full bg-night/75 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[.14em] text-gold">{say(label, locale)}</span>}
        </div>
      ) : (
        // No honest picture of a neighbourhood mosque or a garden: its
        // name, in its own script, is the picture.
        <div className="relative grid h-24 place-items-center overflow-hidden bg-[radial-gradient(80%_120%_at_50%_120%,rgba(207,178,127,.18),transparent)]">
          <span className="pattern-star absolute inset-0 opacity-[.07]" />
          <span className="relative max-w-[90%] truncate font-arabic text-[26px] leading-none text-gold/90" dir="rtl">
            {n.ar ?? GROUPS.find((g) => g.key === n.group)?.glyph ?? "·"}
          </span>
        </div>
      )}
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-medium text-white">{say(n.name, locale)}</p>
          {n.line && <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-white/55">{say(n.line, locale)}</p>}
          <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[.12em] text-white/45">
            {n.m} m · {say(compass(n.deg), locale)}
            {n.sar ? ` · ${n.sar[0]}–${n.sar[1]} SAR` : ""}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-[30px] leading-none text-gold tnum">
            {n.min}
            <span className="ml-0.5 font-sans text-[11px] text-white/50">′</span>
          </p>
        </div>
      </div>
      <button onClick={() => onWalk(n.id)} className="flex w-full items-center justify-between border-t border-white/8 px-4 py-2.5 text-[12.5px] text-white/70 transition hover:bg-gold hover:text-night">
        {say(AREA.walkHere, locale)}
        <span>→</span>
      </button>
    </motion.article>
  );
}

/** What surrounds the stay: distance outward (to 1 km), direction around,
 * one point per place in its group's colour; a sweep turns slowly. */
function Radar({ s, groups, only, hover }: { s: Stay; groups: ReturnType<typeof around>; only: Group | null; hover: string | null }) {
  const { locale } = useLocale();
  const R = 118;
  const pt = (n: Near) => {
    const r = Math.min(1, (n.m / 1.25) / 1000) * R;
    const a = ((n.deg - 90) * Math.PI) / 180;
    return [R + 12 + Math.cos(a) * r, R + 12 + Math.sin(a) * r] as const;
  };
  return (
    <svg width={(R + 12) * 2} height={(R + 12) * 2} className="shrink-0" aria-hidden>
      <defs>
        <radialGradient id="radar-bg">
          <stop offset="0" stopColor="#cfb27f" stopOpacity=".16" />
          <stop offset="1" stopColor="#0f0e0b" stopOpacity=".85" />
        </radialGradient>
        <linearGradient id="radar-sweep" x1="0" x2="1">
          <stop offset="0" stopColor="#cfb27f" stopOpacity="0" />
          <stop offset="1" stopColor="#cfb27f" stopOpacity=".35" />
        </linearGradient>
      </defs>
      <circle cx={R + 12} cy={R + 12} r={R} fill="url(#radar-bg)" stroke="rgba(207,178,127,.45)" />
      {[0.25, 0.5, 0.75].map((k) => (
        <circle key={k} cx={R + 12} cy={R + 12} r={R * k} fill="none" stroke="rgba(255,246,228,.1)" strokeDasharray="2 4" />
      ))}
      <g style={{ transformOrigin: `${R + 12}px ${R + 12}px`, animation: "niy-turn 9s linear infinite" }}>
        <path d={`M${R + 12},${R + 12} L${R * 2 + 12},${R + 12} A${R},${R} 0 0,0 ${R + 12 + Math.cos(-0.5) * R},${R + 12 + Math.sin(-0.5) * R} Z`} fill="url(#radar-sweep)" />
      </g>
      <text x={R + 12} y={20} textAnchor="middle" fontSize="9" fill="rgba(255,246,228,.5)" fontFamily="var(--font-mono)">
        N
      </text>
      <text x={R + 12 + R * 0.75 + 4} y={R + 9} fontSize="8" fill="rgba(255,246,228,.35)" fontFamily="var(--font-mono)">
        {locale === "id" ? "±750 m" : "~750 m"}
      </text>
      {groups.flatMap((g) =>
        g.items.map((n) => {
          const [x, y] = pt(n);
          const dim = only && only !== g.group.key;
          const on = hover === n.id;
          const big = n.landmark?.kind === "mosque";
          return big ? (
            <rect key={n.id} x={x - 6} y={y - 6} width="12" height="12" transform={`rotate(45 ${x} ${y})`} fill="#fff6e4" stroke="#cfb27f" opacity={dim ? 0.25 : 1} />
          ) : (
            <circle key={n.id} cx={x} cy={y} r={on ? 6 : 2.6} fill={GROUP_COLOR[g.group.key]} opacity={dim ? 0.15 : on ? 1 : 0.85} style={{ transition: "r .25s, opacity .3s" }} />
          );
        }),
      )}
      <circle cx={R + 12} cy={R + 12} r="9" fill="#0f0e0b" stroke="#cfb27f" strokeWidth="1.5" />
      <text x={R + 12} y={R + 12} textAnchor="middle" dominantBaseline="central" fontSize="9" fill="#cfb27f" fontFamily="var(--font-display)">
        H
      </text>
      <title>{s.name}</title>
    </svg>
  );
}

