"use client";
// Stays, three ways. The choice inside the reel: three hotels, one for each
// feeling of the walk, Rihla's pick ready and taken when the time runs out;
// pointing at one fills the screen with it. The list: every stay in the
// city. The sheet: one stay full screen, its pictures one after another,
// the walk in minutes, its promises, and the way to book it.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/i18n";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { BAND_WORDS, cityOf, FIT_WORDS, heroOf, isIllustration, journey, media, pick, say, stayOf, staysIn, type City, type Stay } from "../pack";
import { COPY } from "./copy";
import { Stage, warm } from "./Stage";
import { useJourney } from "./store";

const COUNTDOWN = 10;

function img(id: string) {
  return pick(media(id), true);
}

/** Choose a stay, and move the reel on (if the reel is waiting for it). */
function take(city: City, id: string, locale: string) {
  const s = useJourney.getState();
  s.choose(city, id);
  s.say(say(COPY.saidTaken(stayOf(id)!.name), locale));
  const m = journey(s.first)[s.at];
  if (s.phase === "reel" && m?.ask === "stay" && m.city === city) window.setTimeout(() => useJourney.getState().set({ at: useJourney.getState().at + 1 }), 650);
}

// ------------------------------------------------------- the choice --

export function StayChoice({ city, sugg, onPreview, paused }: { city: City; sugg: { three: Stay[]; pick: Stay }; onPreview: (id: string | null) => void; onDone: () => void; paused: boolean }) {
  const { locale } = useLocale();
  const set = useJourney.getState().set;
  const mine = useJourney((s) => s.stays[city]);
  const ready = (mine && sugg.three.find((s) => s.id === mine)) || sugg.pick;
  const [hover, setHover] = useState<string | null>(null);
  const [left, setLeft] = useState(COUNTDOWN);
  const [done, setDone] = useState(false);
  const total = staysIn(city).length;

  // Rihla says what it would choose, once.
  useEffect(() => {
    useJourney.getState().say(say(COPY.saidPick(ready.name, ready.walk.min), locale), true);
    for (const s of sugg.three) warm(media(heroOf(s)));
    return () => useJourney.getState().set({ rihla: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The countdown waits while a card is under the pointer.
  useEffect(() => {
    if (paused || hover || done) return;
    if (left <= 0) {
      setDone(true);
      take(city, ready.id, locale);
      return;
    }
    const id = window.setTimeout(() => setLeft((x) => x - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left, paused, hover, done, city, ready.id, locale]);

  const choose = (s: Stay) => {
    if (done) return;
    setDone(true);
    take(city, s.id, locale);
  };
  const point = (s: Stay | null) => {
    setHover(s?.id ?? null);
    onPreview(s?.id ?? null);
    if (s) useJourney.getState().say(say(COPY.saidHover(s.name, s.walk.min, say(s.line, locale)), locale), true);
  };

  return (
    <div className="absolute inset-x-0 bottom-0 z-20 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-8">
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:justify-center md:gap-5 md:overflow-visible md:px-10 [&::-webkit-scrollbar]:hidden">
        {sugg.three.map((s, i) => {
          const on = s.id === ready.id;
          const b = BAND_WORDS[s.band];
          return (
            <motion.div
              key={s.id}
              className={`group relative w-[78vw] shrink-0 snap-center overflow-hidden rounded-[28px] bg-night text-left shadow-[0_40px_80px_-30px_rgba(0,0,0,.95)] ring-1 transition-[box-shadow] sm:w-[22rem] ${on ? "ring-2 ring-gold" : "ring-white/15 hover:ring-gold/70"}`}
              initial={{ opacity: 0, y: 70 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", damping: 22, stiffness: 150, delay: 0.25 + i * 0.09 }}
              whileHover={{ y: -10 }}
              onPointerEnter={(e) => e.pointerType === "mouse" && point(s)}
              onPointerLeave={(e) => e.pointerType === "mouse" && point(null)}
              onFocus={() => point(s)}
            >
              <button onClick={() => choose(s)} className="block w-full text-left" aria-label={`${say(COPY.choose, locale)}: ${s.name}`}>
                <span className="relative block h-[30vh] max-h-[260px] min-h-[170px] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img(heroOf(s))} alt="" className="h-full w-full object-cover transition-transform duration-[1.4s] ease-out group-hover:scale-110" decoding="async" />
                  <span className="absolute inset-0 bg-[linear-gradient(0deg,#0f0e0b,rgba(15,14,11,.25)_55%,transparent)]" />
                  <span className="absolute left-4 top-4 rounded-full bg-night/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[.18em] text-gold">{say(b.name, locale)}</span>
                  {on && !done && (
                    <span className="absolute right-3 top-3 flex items-center gap-2 rounded-full bg-gold py-1 pl-1 pr-3 text-[11px] font-semibold text-night">
                      <Ring left={left} />
                      {say(COPY.rihlaPicks, locale)}
                    </span>
                  )}
                  <span className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                    <span className="font-display text-[24px] leading-[1.02] tracking-[-0.02em] text-white">{s.name}</span>
                    <span className="shrink-0 text-right">
                      <span className="block font-display text-[40px] leading-none tracking-[-0.04em] text-gold tnum">{s.walk.min}</span>
                      <span className="block font-mono text-[9.5px] uppercase tracking-[.14em] text-white/60">{say(COPY.minWalk, locale)}</span>
                    </span>
                  </span>
                </span>
                <span className="block px-4 pb-3 pt-2">
                  <span className="line-clamp-2 block text-[13.5px] leading-snug text-white/75">{say(s.line, locale)}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {s.fit.slice(0, 2).map((f) => (
                      <span key={f} className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/65">{say(FIT_WORDS[f], locale)}</span>
                    ))}
                    <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/65">{"★".repeat(Math.round(s.stars))}</span>
                  </span>
                </span>
              </button>
              <div className="flex border-t border-white/10">
                <button onClick={() => choose(s)} className={`flex-1 px-4 py-3 text-[13.5px] font-medium transition ${on ? "bg-gold text-night hover:bg-[#dcc394]" : "text-white hover:bg-white/5"}`}>
                  {mine === s.id ? `✓ ${say(COPY.chosen, locale)}` : say(COPY.choose, locale)}
                </button>
                <button onClick={() => set({ sheet: s.id })} className="border-l border-white/10 px-5 py-3 text-[13px] text-white/75 hover:bg-white/5 hover:text-white">
                  {say(COPY.details, locale)} ↗
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-center gap-4 px-4 text-[12.5px] text-white/60">
        {!done && <span className="hidden md:inline">{say(COPY.takenIn(left), locale)}</span>}
        <button onClick={() => set({ list: city })} className="underline-offset-4 hover:text-white hover:underline">
          {say(COPY.seeAll(total), locale)} →
        </button>
      </div>
    </div>
  );
}

function Ring({ left }: { left: number }) {
  const r = 9;
  const c = 2 * Math.PI * r;
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" className="-rotate-90">
      <circle cx="11" cy="11" r={r} fill="#0f0e0b" fillOpacity=".15" />
      <circle cx="11" cy="11" r={r} fill="none" stroke="#0f0e0b" strokeWidth="2.2" strokeDasharray={c} strokeDashoffset={c * (1 - left / COUNTDOWN)} style={{ transition: "stroke-dashoffset 1s linear" }} />
      <text x="11" y="11" transform="rotate(90 11 11)" textAnchor="middle" dominantBaseline="central" fontSize="9" fontWeight="700" fill="#0f0e0b">
        {left}
      </text>
    </svg>
  );
}

// ---------------------------------------------------------- the list --

export function StayList({ city }: { city: City }) {
  const { locale } = useLocale();
  const set = useJourney.getState().set;
  const mine = useJourney((s) => s.stays[city]);
  const list = useMemo(() => [...staysIn(city)].sort((a, b) => a.walk.m - b.walk.m), [city]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !useJourney.getState().sheet && set({ list: null });
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [set]);
  return (
    <motion.div className="absolute inset-0 z-40 overflow-y-auto bg-night/[.97]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="mx-auto max-w-[88rem] px-5 pb-16 pt-8 md:px-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[.24em] text-gold">{cityOf(city)} · {list.length}</p>
            <h2 className="mt-2 font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-none tracking-[-0.03em]">{locale === "id" ? "Tempat Anda bangun." : "Where you wake up."}</h2>
          </div>
          <button onClick={() => set({ list: null })} className="rounded-full border border-white/20 px-4 py-2 text-[13px] text-white/80 hover:border-gold hover:text-white">✕ {say(COPY.back, locale)}</button>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((s, i) => (
            <motion.button
              key={s.id}
              onClick={() => set({ sheet: s.id })}
              onPointerEnter={() => warm(media(heroOf(s)))}
              className={`group relative h-[300px] overflow-hidden rounded-[24px] text-left ring-1 transition ${mine === s.id ? "ring-2 ring-gold" : "ring-white/12 hover:ring-gold/60"}`}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(0.5, i * 0.03), duration: 0.5 }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img(heroOf(s))} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.4s] group-hover:scale-110" />
              <span className="absolute inset-0 bg-[linear-gradient(0deg,#0f0e0b,rgba(15,14,11,.3)_60%,rgba(15,14,11,.1))]" />
              <span className="absolute left-4 top-4 rounded-full bg-night/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[.16em] text-gold">{say(BAND_WORDS[s.band].name, locale)}</span>
              {mine === s.id && <span className="absolute right-4 top-4 rounded-full bg-gold px-2.5 py-1 text-[11px] font-semibold text-night">✓ {say(COPY.chosen, locale)}</span>}
              <span className="absolute inset-x-4 bottom-4">
                <span className="flex items-end justify-between gap-3">
                  <span className="font-display text-[23px] leading-[1.05] tracking-[-0.02em]">{s.name}</span>
                  <span className="shrink-0 font-display text-[34px] leading-none text-gold tnum">
                    {s.walk.min}
                    <span className="ml-0.5 font-sans text-[12px] text-white/60">′</span>
                  </span>
                </span>
                <span className="mt-1.5 line-clamp-2 block text-[13px] leading-snug text-white/70">{say(s.line, locale)}</span>
              </span>
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// --------------------------------------------------------- the sheet --

const TRUTH = { own: null, building: COPY.building, nearby: COPY.nearby, illustration: COPY.illustration } as const;

export function StaySheet({ id }: { id: string }) {
  const { locale } = useLocale();
  const launch = useLaunchKora();
  const s = stayOf(id);
  const set = useJourney.getState().set;
  const mine = useJourney((x) => (s ? x.stays[s.city] === s.id : false));
  const [i, setI] = useState(0);
  const siblings = useMemo(() => (s ? [...staysIn(s.city)].sort((a, b) => a.walk.m - b.walk.m) : []), [s]);
  const k = siblings.findIndex((x) => x.id === id);
  const n = s?.media.length ?? 1;

  // The pictures turn by themselves.
  useEffect(() => {
    setI(0);
  }, [id]);
  useEffect(() => {
    if (n < 2) return;
    const t = window.setTimeout(() => setI((x) => (x + 1) % n), 4800);
    return () => window.clearTimeout(t);
  }, [i, n]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") set({ sheet: null });
      else if (e.key === "ArrowRight" && siblings[k + 1]) set({ sheet: siblings[k + 1]!.id });
      else if (e.key === "ArrowLeft" && siblings[k - 1]) set({ sheet: siblings[k - 1]!.id });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [k, siblings, set]);
  if (!s) return null;
  const cur = s.media[i % n]!;
  const nxt = s.media[(i + 1) % n]!;
  const label = TRUTH[cur.truth];
  const credit = media(cur.id).credit;
  const city = cityOf(s.city);

  return (
    <motion.div className="absolute inset-0 z-50 overflow-hidden bg-night" initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
      <Stage cur={media(cur.id)} next={media(nxt.id)} move={i % 2 ? "left" : "in"} paused={false} />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.97),rgba(15,14,11,.8)_50%,rgba(15,14,11,.25))] md:bg-[linear-gradient(90deg,rgba(15,14,11,.94),rgba(15,14,11,.7)_34%,transparent_64%),linear-gradient(0deg,rgba(15,14,11,.8),transparent_40%)]" />

      {/* What this picture is, and who took it. */}
      <div className="absolute right-4 top-4 z-10 flex items-center gap-2 md:right-8 md:top-6">
        {label && <span className="rounded-full border border-gold/50 bg-night/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[.16em] text-gold">{say(label, locale)}</span>}
        <button onClick={() => set({ sheet: null })} className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-night/70 text-white/85 hover:border-gold" aria-label={say(COPY.back, locale)}>
          ✕
        </button>
      </div>
      <a href={credit.page} target="_blank" rel="noopener noreferrer" className="absolute bottom-3 right-4 z-10 text-[10.5px] text-white/45 hover:text-white md:right-8">
        {credit.by} · {credit.license} ↗
      </a>
      {/* Picture dots. */}
      <div className="absolute bottom-10 right-4 z-10 flex gap-1.5 md:right-8">
        {s.media.map((x, j) => (
          <button key={x.id + j} onClick={() => setI(j)} className={`h-1.5 rounded-full transition-all ${j === i % n ? "w-6 bg-gold" : "w-1.5 bg-white/40"}`} aria-label={`${j + 1}`} />
        ))}
      </div>

      <div className="absolute inset-y-0 left-0 z-10 flex w-full max-w-[40rem] flex-col justify-end overflow-y-auto px-5 pb-8 pt-20 md:px-12 md:pb-12">
        <AnimatePresence mode="wait">
          <motion.div key={s.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.45 }}>
            <p className="font-mono text-[11px] uppercase tracking-[.22em] text-gold">
              {city} · {s.class === "luxury" ? "Signature" : "Premium"} · {"★".repeat(Math.round(s.stars))}
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.4rem,5vw,4.4rem)] leading-[0.98] tracking-[-0.035em]">{s.name}</h2>
            {s.complex && <p className="mt-2 text-[14px] text-white/60">{say(s.complex, locale)}</p>}
            <p className="mt-4 font-display text-[22px] italic leading-snug text-white/90">{say(s.line, locale)}</p>

            <div className="mt-6 flex items-end gap-8">
              <div>
                <p className="font-display text-[64px] leading-none tracking-[-0.05em] text-gold tnum">
                  {s.walk.min}
                  <span className="ml-1 font-sans text-[16px] tracking-normal text-white/70">{locale === "id" ? "menit" : "min"}</span>
                </p>
                <p className="mt-1 text-[12px] text-white/55">
                  {say(COPY.toMosque(say(s.walk.side, locale)), locale)} · {s.walk.m} m{s.walk.listed ? "" : ` · ${say(COPY.estimate, locale)}`}
                </p>
              </div>
              <div className="pb-1">
                <p className="font-mono text-[10px] uppercase tracking-[.18em] text-white/50">{say(COPY.goodFor, locale)}</p>
                <p className="mt-1 text-[14px] text-white/85">{s.fit.map((f) => say(FIT_WORDS[f], locale)).join(" · ")}</p>
              </div>
            </div>

            <ul className="mt-6 space-y-2.5">
              {s.promises.map((p, j) => (
                <motion.li key={j} className="flex gap-3 text-[15px] leading-snug text-white/85" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + j * 0.08 }}>
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-gold/60 text-[11px] text-gold">✓</span>
                  {say(p, locale)}
                </motion.li>
              ))}
            </ul>
            {s.review?.length ? <p className="mt-3 text-[11.5px] text-white/45">{say(COPY.review, locale)}</p> : null}

            {/* The walk and what is around, before the decision. */}
            <div className="mt-6 grid max-w-md grid-cols-2 gap-2.5">
              <button onClick={() => set({ sheet: null, walk: { stay: s.id } })} className="group flex items-center gap-3 rounded-[18px] border border-white/15 bg-night/60 p-2.5 text-left transition hover:border-gold">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold font-mono text-[12px] font-bold text-night tnum">{s.walk.min}′</span>
                <span className="text-[13.5px] leading-tight text-white/90">{say(COPY.walkTo, locale)}</span>
              </button>
              <button onClick={() => set({ sheet: null, area: s.id })} className="group flex items-center gap-3 rounded-[18px] border border-white/15 bg-night/60 p-2.5 text-left transition hover:border-gold">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-gold/60 text-[15px] text-gold">◎</span>
                <span className="text-[13.5px] leading-tight text-white/90">{say(COPY.around, locale)}</span>
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button onClick={() => (take(s.city, s.id, locale), set({ sheet: null, list: null }))} className={`rounded-full px-6 py-3 text-[15px] font-medium transition ${mine ? "bg-gold text-night" : "bg-paper text-ink hover:bg-white"}`}>
                {mine ? `✓ ${say(COPY.chosen, locale)}` : `${say(COPY.choose, locale)} · ${city}`}
              </button>
              <button
                onClick={() => launch(locale === "id" ? `Saya ingin menginap di ${s.name}, ${city}. Tolong cek kamar yang tersedia dan susun paket umrah dengan hotel ini.` : `I'd like to stay at ${s.name} in ${city}. Please check available rooms and build Umrah packages around this hotel.`)}
                className="rounded-full border border-white/25 px-5 py-3 text-[14px] text-white/85 hover:border-gold hover:text-white"
              >
                {say(COPY.askRooms, locale)}
              </button>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* The next and previous stays, nearest first. */}
        <div className="mt-8 flex items-center gap-3 text-[13px] text-white/60">
          {siblings[k - 1] && (
            <button onClick={() => set({ sheet: siblings[k - 1]!.id })} onPointerEnter={() => warm(media(heroOf(siblings[k - 1]!)))} className="hover:text-white">
              ← {siblings[k - 1]!.name}
            </button>
          )}
          <span className="h-px flex-1 bg-white/15" />
          {siblings[k + 1] && (
            <button onClick={() => set({ sheet: siblings[k + 1]!.id })} onPointerEnter={() => warm(media(heroOf(siblings[k + 1]!)))} className="hover:text-white">
              {siblings[k + 1]!.name} →
            </button>
          )}
        </div>
      </div>
      {isIllustration(cur.id) && <span className="sr-only">{say(COPY.illustration, locale)}</span>}
    </motion.div>
  );
}
