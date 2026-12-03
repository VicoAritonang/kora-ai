"use client";
// The traveller's canvas beside the story: a small map of where the scene
// is, and the plan as it forms from their choices (order, length, hotels,
// who, pace, places they marked). For a day plan, its days to jump between.
import { motion } from "motion/react";
import { useMemo } from "react";
import type { ExploreProfile } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { filled } from "./draft";
import { useStory } from "./store";
import { say, type Scene } from "./types";

// ------------------------------------------------------------------ map --

const W = 260;
const H = 170;

/** The city's places as dots, the scene's place lit, and its path (or the
 * route Rihla was asked for) drawn. The Hijaz shows the three cities. */
export function MiniMap({ profile, scene, route }: { profile: ExploreProfile; scene: Scene; route?: number[][] | null }) {
  const { locale } = useLocale();
  const t = useT();
  const city = scene.city;
  const view = useMemo(() => {
    const pts =
      city === "HJZ"
        ? profile.places.filter((p) => p.city === "HJZ")
        : profile.places.filter((p) => p.city === city && ["mosque", "site", "mountain", "cemetery", "gate", "station", "miqat"].includes(p.kind));
    // Fit the core of the city (its landmarks within 12 km of the mosque).
    const c = profile.cities.find((x) => x.id === city);
    const core = city === "HJZ" || !c ? pts : pts.filter((p) => Math.abs(p.lat - c.lat) < 0.11 && Math.abs(p.lon - c.lon) < 0.12);
    const lats = core.map((p) => p.lat);
    const lons = core.map((p) => p.lon);
    const pad = 0.12;
    let [s, n, w, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
    const dy = (n - s) * pad + 0.003;
    const dx = (e - w) * pad + 0.003;
    s -= dy;
    n += dy;
    w -= dx;
    e += dx;
    const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
    const scale = Math.min(W / ((e - w) * k), H / (n - s));
    const ox = (W - (e - w) * k * scale) / 2;
    const oy = (H - (n - s) * scale) / 2;
    const xy = (lat: number, lon: number): [number, number] => [ox + (lon - w) * k * scale, oy + (n - lat) * scale];
    return { pts: core, xy, mosque: c?.mosque };
  }, [profile, city]);
  const path = scene.path ? profile.paths.find((p) => p.id === scene.path) : undefined;
  const line = route ?? path?.points ?? null;
  const here = scene.place ? (profile.places.find((p) => p.id === scene.place) ?? profile.hotels.find((h) => h.id === scene.place) ?? profile.pois.find((p) => p.id === scene.place)) : undefined;
  const d = line?.map((p, i) => `${i ? "L" : "M"}${view.xy(p[0]!, p[1]!).map((v) => v.toFixed(1)).join(" ")}`).join(" ");
  const hx = here ? view.xy(here.lat, here.lon) : null;
  const inView = hx && hx[0] > -10 && hx[0] < W + 10 && hx[1] > -10 && hx[1] < H + 10;
  const hereName = !here ? "" : "summary" in here ? (locale === "id" ? here.name.id : here.name.en) : typeof here.name === "string" ? here.name : here.name.en || here.name.ar || "";
  return (
    <figure className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#14130f]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={t.story.minimap}>
        <defs>
          <radialGradient id="mm-glow">
            <stop offset="0" stopColor="#cfb27f" stopOpacity=".55" />
            <stop offset="1" stopColor="#cfb27f" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* A quiet grid: a map, not a picture. */}
        {Array.from({ length: 7 }, (_, i) => (
          <line key={`v${i}`} x1={(i * W) / 6} x2={(i * W) / 6} y1={0} y2={H} stroke="#fff" strokeOpacity=".04" />
        ))}
        {Array.from({ length: 5 }, (_, i) => (
          <line key={`h${i}`} y1={(i * H) / 4} y2={(i * H) / 4} x1={0} x2={W} stroke="#fff" strokeOpacity=".04" />
        ))}
        {city === "HJZ" && !d && (() => {
          const rail = profile.paths.find((p) => p.id === "haramain");
          return rail ? <path d={rail.points.map((p, i) => `${i ? "L" : "M"}${view.xy(p[0]!, p[1]!).map((v) => v.toFixed(1)).join(" ")}`).join(" ")} fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="1.2" strokeDasharray="5 3" /> : null;
        })()}
        {d && <path d={d} fill="none" stroke="#cfb27f" strokeWidth="2" strokeDasharray={path?.mode === "walk" || !path ? "1 4" : "6 4"} strokeLinecap="round" />}
        {view.pts.map((p) => {
          const [x, y] = view.xy(p.lat, p.lon);
          const main = p.id === view.mosque || p.kind === "city";
          return <circle key={p.id} cx={x} cy={y} r={main ? 3.2 : 1.8} fill={main ? "#f4f4f1" : "#ffffff"} fillOpacity={main ? 0.9 : 0.35} />;
        })}
        {view.pts
          .filter((p) => p.id === view.mosque || p.kind === "city")
          .map((p) => {
            const [x, y] = view.xy(p.lat, p.lon);
            const left = x > W * 0.6 || (city === "HJZ" && p.id === "jeddah");
            return (
              <text key={`t${p.id}`} x={left ? x - 6 : x + 6} y={y + 3} textAnchor={left ? "end" : "start"} fontSize="8.5" fill="#fff" fillOpacity=".55" fontFamily="var(--font-mono)">
                {(locale === "id" ? p.name.id : p.name.en).replace(/^Masjid /, "")}
              </text>
            );
          })}
        {inView && hx && (
          <g transform={`translate(${hx[0].toFixed(1)} ${hx[1].toFixed(1)})`}>
            <circle r="14" fill="url(#mm-glow)">
              <animate attributeName="r" values="9;16;9" dur="2.6s" repeatCount="indefinite" />
            </circle>
            <circle r="3.6" fill="#cfb27f" stroke="#0f0e0b" strokeWidth="1.5" />
          </g>
        )}
      </svg>
      {hereName && <figcaption className="absolute bottom-2 left-3 right-3 truncate font-mono text-[10px] uppercase tracking-[.14em] text-gold">{hereName}</figcaption>}
    </figure>
  );
}

// --------------------------------------------------------------- ledger --

export function Ledger({ profile, onEnd }: { profile: ExploreProfile; onEnd: () => void }) {
  const t = useT();
  const { locale } = useLocale();
  const { draft, story, scene, ledger } = useStory();
  const s = useStory.getState();
  const cur = s.sceneOf(scene);
  const L = t.story;
  const name = (id: string) => {
    const p = profile.places.find((x) => x.id === id);
    if (p) return locale === "id" ? p.name.id : p.name.en;
    return profile.hotels.find((h) => h.id === id)?.name ?? profile.pois.find((x) => x.id === id)?.name.en ?? id;
  };
  const rows: [string, string | null][] = [
    [L.rows.order, draft.first ? (draft.first === "MAK" ? "Makkah → Madinah" : "Madinah → Makkah") : null],
    [L.rows.nights, draft.nightsMak + draft.nightsMed ? L.nights(draft.nightsMak, draft.nightsMed) : null],
    [L.rows.hotelMAK, draft.hotels.MAK ? `${L.bands[draft.hotels.MAK.band]}${draft.hotels.MAK.name ? ` · ${draft.hotels.MAK.name}` : ""}` : null],
    [L.rows.hotelMED, draft.hotels.MED ? `${L.bands[draft.hotels.MED.band]}${draft.hotels.MED.name ? ` · ${draft.hotels.MED.name}` : ""}` : null],
    [L.rows.party, draft.party ? partyName(draft.party, locale) : null],
    [L.rows.pace, draft.pace ? L.paces[draft.pace] ?? null : null],
  ];
  const days = story?.source === "plan" ? story.scenes.filter((x) => /^d\d+$/.test(x.id)) : [];
  if (!ledger) return null;
  return (
    <motion.aside
      className="story-panel pointer-events-auto flex max-h-full w-full flex-col gap-4 overflow-y-auto rounded-[22px] p-4"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
    >
      {cur && <MiniMap profile={profile} scene={cur} route={s.ask.card?.type === "route" ? s.ask.card.points : null} />}
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{L.plan}</p>
          <p className="font-mono text-[10px] text-white/45 tnum">{filled(draft)}/8</p>
        </div>
        <div className="mt-2 h-px w-full bg-white/10">
          <motion.div className="h-px bg-gold" animate={{ width: `${(filled(draft) / 8) * 100}%` }} transition={{ duration: 0.8 }} />
        </div>
        <dl className="mt-3 space-y-2 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[104px_1fr] gap-2">
              <dt className="text-white/45">{k}</dt>
              <dd className={v ? "text-white/90" : "text-white/25"}>
                {v ? (
                  <motion.span key={v} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="inline-block">
                    {v}
                  </motion.span>
                ) : (
                  L.empty
                )}
              </dd>
            </div>
          ))}
          <div className="grid grid-cols-[104px_1fr] gap-2">
            <dt className="text-white/45">{L.rows.wishes}</dt>
            <dd className="flex flex-wrap gap-1">
              {draft.wishes.length === 0 && <span className="text-white/25">{L.empty}</span>}
              {draft.wishes.map((w) => (
                <button key={w} onClick={() => s.wish(w)} className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[11.5px] text-white/90 transition hover:border-white/50" title="✕">
                  ♡ {name(w)}
                </button>
              ))}
            </dd>
          </div>
        </dl>
      </div>
      {days.length > 0 && (
        <div>
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{L.days}</p>
          <ol className="mt-2 space-y-1">
            {days.map((d) => {
              const active = scene === d.id || scene.startsWith(`${d.id}-`);
              return (
                <li key={d.id}>
                  <button onClick={() => s.go(d.id)} className={`w-full truncate rounded-lg px-2 py-1 text-left text-[12.5px] transition ${active ? "bg-gold/15 text-white" : "text-white/65 hover:bg-white/5 hover:text-white"}`}>
                    <span className="font-mono text-[10px] text-gold/80">{say(d.kicker, locale).split(" · ")[0]}</span> {say(d.title, locale)}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <button onClick={onEnd} className="rounded-full bg-paper px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-white">
        {L.toPlan} →
      </button>
    </motion.aside>
  );
}

const PARTY: Record<string, { en: string; id: string }> = {
  solo: { en: "Just me", id: "Sendiri" },
  couple: { en: "The two of us", id: "Berdua" },
  family: { en: "Family with children", id: "Keluarga dengan anak" },
  parents: { en: "With my parents", id: "Bersama orang tua" },
};
export const partyName = (p: string, locale: string) => (locale === "id" ? PARTY[p]?.id : PARTY[p]?.en) ?? p;
