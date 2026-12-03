"use client";
// A place in the spotlight, like a printed invitation: the story on the
// left (kind, name in Bodoni, a line that makes you want to go, the numbers
// that matter, what it offers, the next step), its pictures on the right,
// and the 3D map between them showing where it is. For hotels, places to eat,
// landmarks and public places alike. Every number comes from the data (and
// is marked when it is an estimate); every picture says where it comes from.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useLocale, useT } from "@/i18n";
import type { ExploreProfile } from "@/lib/api/client";
import { useLaunchKora } from "@/features/orb/useLaunch";
import type { Director } from "./director";
import type { World } from "./engine/World";
import { walkMinutes, type Media } from "./promo";
import { useExplore } from "./store";
import { selectionOf, usePromoMedia, type Selection } from "./usePromo";

const EASE = [0.22, 1, 0.36, 1] as const;
const GHOST = "rounded-full border border-white/20 px-4 py-2 text-[13px] font-medium text-white transition hover:border-gold hover:bg-gold hover:text-night";

const km = (m: number, locale: string) => {
  if (m < 1000) return { v: String(Math.round(m)), u: "m" };
  const s = (m / 1000).toFixed(1);
  return { v: locale === "id" ? s.replace(".", ",") : s, u: "km" };
};

const haversine = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(x));
};

type Stat = { v: string; u?: string; label: string };
type Cta = { label: string; onClick?: () => void; href?: string; primary?: boolean };
type Story = { kicker: string; title: string; arabic?: string; hook: string; stats: Stat[]; chips: string[]; quote?: string; ctas: Cta[]; fine: string; approx?: boolean };

export function Spotlight({ director, world, profile }: { director: Director; world: World; profile: ExploreProfile }) {
  const { selected, spotlight, tour, day, walk, street } = useExplore(
    useShallow((s) => ({ selected: s.selected, spotlight: s.spotlight, tour: s.tour, day: s.day, walk: s.walk, street: s.street })),
  );
  const sel = useMemo(() => selectionOf(selected, profile), [selected, profile]);
  const open = !!sel && spotlight && !tour && !day && !walk && !street;
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && director.select(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, director]);
  return <AnimatePresence>{open && sel && <Spread key={selected} sel={sel} director={director} world={world} profile={profile} />}</AnimatePresence>;
}

function Spread({ sel, director, world, profile }: { sel: Selection; director: Director; world: World; profile: ExploreProfile }) {
  const t = useT();
  const launch = useLaunchKora();
  const { media, loading } = usePromoMedia(sel);
  const story = useStory(sel, profile, director, world, launch);
  const close = () => director.select(null);
  return (
    <>
      {/* Left: the invitation. */}
      <motion.section
        className="pointer-events-none absolute bottom-0 left-0 top-[68px] z-[15] hidden w-[min(500px,36vw)] lg:block"
        initial={{ opacity: 0, x: -40 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -40 }}
        transition={{ duration: 0.7, ease: EASE }}
      >
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#0f0e0b_0%,#0f0e0b_58%,rgba(15,14,11,.82)_76%,rgba(15,14,11,0)_100%)]" />
        <div className="absolute inset-y-0 right-[12%] w-px bg-gradient-to-b from-transparent via-gold/40 to-transparent" />
        <div className="no-scrollbar pointer-events-auto relative flex h-full flex-col overflow-y-auto pb-[112px] pl-10 pr-[18%] pt-[72px]">
          <StoryBody story={story} onClose={close} />
        </div>
      </motion.section>

      {/* Right: the pictures. */}
      <motion.section
        className="pointer-events-auto absolute bottom-[104px] right-0 top-[132px] z-[15] hidden w-[min(600px,38vw)] lg:block"
        initial={{ opacity: 0, x: 40 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 40 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.08 }}
      >
        <Gallery media={media} loading={loading} name={story.title} />
      </motion.section>

      {/* Small screens: one sheet, pictures first. */}
      <motion.section
        className="pointer-events-auto fixed inset-x-0 bottom-0 z-[35] max-h-[82vh] overflow-y-auto rounded-t-[26px] border-t border-gold/30 bg-night lg:hidden"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ duration: 0.55, ease: EASE }}
      >
        <div className="h-[42vh]">
          <Gallery media={media} loading={loading} name={story.title} compact />
        </div>
        <div className="px-6 pb-10 pt-6">
          <StoryBody story={story} onClose={close} />
        </div>
      </motion.section>
    </>
  );
}

function StoryBody({ story, onClose }: { story: Story; onClose: () => void }) {
  const t = useT();
  const rise = (i: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.8, ease: EASE, delay: 0.15 + i * 0.07 } });
  return (
    <div className="relative text-white">
      <button onClick={onClose} className="mb-6 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[.16em] text-white/55 transition hover:text-white">
        <span className="text-base leading-none">←</span> {t.close}
      </button>
      <motion.p {...rise(0)} className="font-mono text-[10.5px] font-medium uppercase tracking-[.2em] text-gold">
        {story.kicker}
      </motion.p>
      <motion.h2 {...rise(1)} className={`mt-4 font-display font-normal leading-[.98] tracking-[-0.03em] ${story.title.length > 28 ? "text-[clamp(2rem,2.6vw,2.9rem)]" : "text-[clamp(2.3rem,3.3vw,3.7rem)]"}`}>
        {story.title}
      </motion.h2>
      {story.arabic && (
        <motion.p {...rise(2)} className="font-arabic mt-3 text-[22px] text-[#ecd8b0]/90" dir="rtl">
          {story.arabic}
        </motion.p>
      )}
      {story.approx && <p className="mt-3 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-gold">{t.explore.approx}</p>}
      <motion.p {...rise(3)} className="mt-6 font-display text-[19px] italic leading-[1.45] text-white/85">
        {story.hook}
      </motion.p>
      {story.stats.length > 0 && (
        <motion.dl {...rise(4)} className={`mt-8 grid border-y border-white/12 ${story.stats.length === 3 ? "grid-cols-3" : story.stats.length === 2 ? "grid-cols-2" : "grid-cols-1"} divide-x divide-white/12`}>
          {story.stats.map((s) => (
            <div key={s.label} className="px-4 py-4 first:pl-0">
              <dd className="font-display text-[30px] leading-none tracking-[-0.02em]">
                {s.v}
                {s.u && <span className="ml-1 text-[15px] text-white/60">{s.u}</span>}
              </dd>
              <dt className="mt-2 font-mono text-[9.5px] uppercase tracking-[.14em] text-white/50">{s.label}</dt>
            </div>
          ))}
        </motion.dl>
      )}
      <motion.div {...rise(5)} className="mt-7 flex flex-wrap gap-2">
        {story.ctas.map((c) =>
          c.href ? (
            <a key={c.label} href={c.href} target="_blank" rel="noopener noreferrer" className={GHOST}>
              {c.label} ↗
            </a>
          ) : (
            <button
              key={c.label}
              onClick={c.onClick}
              className={c.primary ? "rounded-full bg-paper px-5 py-2.5 text-[14px] font-medium text-ink transition hover:bg-white" : GHOST}
            >
              {c.label}
              {c.primary ? " →" : ""}
            </button>
          ),
        )}
      </motion.div>
      {story.chips.length > 0 && (
        <motion.ul {...rise(6)} className="mt-6 flex flex-wrap gap-x-5 gap-y-2.5">
          {story.chips.map((c) => (
            <li key={c} className="flex items-center gap-2 text-[13.5px] text-white/80">
              <span className="h-1.5 w-1.5 shrink-0 rotate-45 bg-gold" aria-hidden />
              {c}
            </li>
          ))}
        </motion.ul>
      )}
      {story.quote && (
        <motion.blockquote {...rise(7)} className="mt-6 line-clamp-3 border-l border-gold/60 pl-4 text-[14px] leading-relaxed text-white/65">
          {story.quote}
        </motion.blockquote>
      )}
      <p className="mt-6 text-[11px] leading-relaxed text-white/40">{story.fine}</p>
    </div>
  );
}

// ------------------------------------------------------------ gallery --

function Gallery({ media, loading, name, compact = false }: { media: Media[]; loading: boolean; name: string; compact?: boolean }) {
  const t = useT();
  const { locale } = useLocale();
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const n = media.length;
  useEffect(() => setI(0), [media.length, media[0]?.src]);
  // Slow slideshow, paused while the pointer rests on it.
  useEffect(() => {
    if (n < 2 || hold) return;
    const h = setInterval(() => setI((x) => (x + 1) % n), 6500);
    return () => clearInterval(h);
  }, [n, hold]);
  if (loading || !n) return <div className={`h-full w-full animate-pulse bg-white/[.05] ${compact ? "" : "rounded-l-[28px]"}`} />;
  const cur = media[Math.min(i, n - 1)]!;
  const label = cur.dish ? t.explore.spot.dish(locale === "id" ? cur.dish.id : cur.dish.en) : t.explore.spot.source[cur.source];
  return (
    <div className={`relative flex h-full flex-col overflow-hidden bg-black ${compact ? "" : "rounded-l-[28px] shadow-[0_40px_80px_-30px_rgba(0,0,0,.9)]"}`} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)}>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false}>
          <motion.img
            key={cur.src}
            src={cur.src}
            alt={cur.source === "illustration" ? label : name}
            className="absolute inset-0 h-full w-full object-cover"
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1.0 }}
            exit={{ opacity: 0 }}
            transition={{ opacity: { duration: 0.9 }, scale: { duration: 7.5, ease: "linear" } }}
          />
        </AnimatePresence>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night/85 via-transparent to-night/25" />
        <span className={`absolute left-5 top-5 rounded-full px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[.14em] backdrop-blur-md ${cur.source === "illustration" || cur.source === "render" ? "bg-night/70 text-white/85" : "bg-gold text-night"}`}>
          {label}
        </span>
        <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-4">
          {cur.author ? (
            <a href={cur.page} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-[11px] text-white/70 hover:text-white">
              {t.explore.spot.credit(cur.author, cur.license ?? "")} ↗
            </a>
          ) : (
            <span />
          )}
          {n > 1 && (
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/80">
              {String(i + 1).padStart(2, "0")} <span className="text-white/40">/ {String(n).padStart(2, "0")}</span>
            </span>
          )}
        </div>
      </div>
      {n > 1 && (
        <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto bg-night/90 p-3">
          {media.map((m, k) => (
            <button
              key={m.src}
              onClick={() => setI(k)}
              aria-label={`${k + 1} / ${n}`}
              className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-xl transition ${k === i ? "ring-2 ring-gold" : "opacity-60 hover:opacity-100"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.src} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------- story --

function useStory(sel: Selection, profile: ExploreProfile, director: Director, world: World, launch: (p: string) => void): Story {
  const t = useT();
  const { locale } = useLocale();
  const L = (x: { en: string; id: string }) => (locale === "id" ? x.id : x.en);
  const city = profile.cities.find((c) => c.id === sel.subject.city);
  const cityName = city ? L(city.name) : "";
  const mosque = profile.places.find((p) => p.id === city?.mosque);
  const mosqueName = mosque ? L(mosque.name) : "";
  // A map action replaces the spotlight with its own card.
  const act = (c: Parameters<Director["command"]>[0]) => () => {
    useExplore.getState().set({ spotlight: false });
    void director.command(c);
  };
  const street = () => {
    const p = world.latLonOf(sel.subject.id);
    if (p) useExplore.getState().set({ street: { ...p, heading: world.heading(), name: sel.subject.name } });
  };
  const details: Cta = { label: t.explore.spot.details, onClick: () => useExplore.getState().set({ spotlight: false }) };
  const streetCta: Cta = { label: t.explore.street.open, onClick: street };

  if (sel.type === "hotel") {
    const h = sel.hotel;
    const min = walkMinutes(h.walk_m);
    const stats: Stat[] = [];
    if (h.stars) stats.push({ v: `★${h.stars}`, label: t.explore.spot.stars });
    stats.push({ ...km(h.walk_m, locale), label: t.explore.spot.toMosque });
    if (h.rooms) stats.push({ v: String(h.rooms), label: t.explore.spot.rooms });
    else if (h.levels) stats.push({ v: String(h.levels), label: t.explore.spot.floors });
    const chips = [
      ...(h.supplier?.amenities ?? []).slice(0, 6),
      ...(h.walk_m <= 600 ? [t.explore.spot.walkable] : []),
      ...(h.brand ? [h.brand] : []),
      ...(h.levels && h.rooms ? [`${h.levels} ${t.explore.spot.floors}`] : []),
    ].slice(0, 6);
    return {
      kicker: [t.explore.kinds.hotel, h.area, cityName].filter(Boolean).join(" · "),
      title: h.name,
      arabic: h.name_ar && h.name_ar !== h.name ? h.name_ar : undefined,
      hook: mosqueName ? t.explore.spot.hotelHook(min, mosqueName) : t.explore.walkM(h.walk_m),
      stats: stats.slice(0, 3),
      chips,
      // Mock supplier text is development filler, not something to show.
      quote: (h.supplier?.mode === "live" ? h.supplier.summary : undefined) || (h.note && h.note.length > 16 ? h.note : undefined),
      ctas: [
        {
          label: t.explore.spot.book,
          primary: true,
          onClick: () =>
            launch(
              locale === "id"
                ? `Saya ingin menginap di ${h.name}, ${cityName}. Tolong cek ketersediaan dan susunkan paket dengan hotel ini.`
                : `I'd like to stay at ${h.name} in ${cityName}. Please check availability and build packages around this hotel.`,
            ),
        },
        ...(city?.mosque ? [{ label: t.explore.toMosque, onClick: act({ op: "route", from: h.id, to: city.mosque, mode: "walk" }) }] : []),
        { label: t.explore.within1km, onClick: act({ op: "radius", target: h.id, radius_m: 1000 }) },
        streetCta,
        details,
      ],
      fine: t.explore.spot.fineHotel,
    };
  }

  if (sel.type === "poi") {
    const p = sel.poi;
    const name = p.name.en || p.name.ar || t.explore.kinds[p.kind] || p.kind;
    const food = sel.subject.kind === "food";
    const stats: Stat[] = [];
    if (p.price) stats.push({ v: `${p.price[0]}–${p.price[1]}`, u: "SAR", label: t.explore.spot.perPerson });
    if (p.area_m2) stats.push({ v: p.area_m2.toLocaleString(locale === "id" ? "id-ID" : "en-US"), label: t.explore.spot.area });
    if (p.mosque_edge_m !== undefined && p.mosque_edge_m > 0) stats.push({ ...km(p.mosque_edge_m, locale), label: t.explore.spot.fromMosque });
    if (p.price_band) stats.push({ v: t.explore.bands[p.price_band] ?? p.price_band, label: t.explore.spot.band });
    const chips = [
      ...(p.cuisine ?? []).slice(0, 4).map((c) => c.replace(/_/g, " ").replace(/^\w/, (x) => x.toUpperCase())),
      ...(p.opening_hours ? [t.explore.spot.hours(p.opening_hours)] : []),
      ...(p.brand && p.brand !== p.name.ar && p.brand !== p.name.en ? [p.brand] : []),
    ];
    const hook = food && p.food ? L(p.food) : p.kind === "park" ? t.explore.spot.parkHook : p.kind === "mall" ? t.explore.spot.mallHook : t.explore.spot.attractionHook;
    return {
      kicker: [t.explore.kinds[p.kind] ?? p.kind, cityName].filter(Boolean).join(" · "),
      title: name,
      arabic: p.name.ar && p.name.ar !== p.name.en ? p.name.ar : undefined,
      hook,
      stats: stats.slice(0, 3),
      chips,
      ctas: [
        ...(city?.mosque ? [{ label: t.explore.fromMosque, primary: true, onClick: act({ op: "route", from: city.mosque, to: p.id, mode: "walk" }) }] : []),
        food
          ? { label: t.explore.hotelsNearby, onClick: act({ op: "hotels", target: p.id, radius_m: 800 }) }
          : { label: t.explore.eatNearby, onClick: act({ op: "food", target: p.id, radius_m: 600 }) },
        streetCta,
        details,
      ],
      fine: food ? t.explore.spot.fineFood : t.explore.osmSource,
    };
  }

  const pl = sel.place;
  const plan: Cta = {
    label: t.explore.plan,
    primary: true,
    onClick: () =>
      launch(
        locale === "id"
          ? `Saya ingin ke ${cityName || L(pl.name)} dan mengunjungi ${L(pl.name)}. Tolong susunkan paket perjalanannya.`
          : `I'd like to travel to ${cityName || L(pl.name)} and visit ${L(pl.name)}. Please build the packages.`,
      ),
  };
  const stats: Stat[] = [];
  if (mosque && pl.id !== mosque.id && pl.kind !== "city") {
    const d = haversine(pl, mosque);
    if (d > 150) stats.push({ ...km(d, locale), label: t.explore.spot.straight });
  }
  if (pl.height && pl.kind !== "city") stats.push({ v: String(Math.round(pl.height)), u: "m", label: locale === "id" ? "tinggi" : "tall" });
  return {
    kicker: [t.explore.kinds[pl.kind] ?? pl.kind, cityName].filter(Boolean).join(" · "),
    title: L(pl.name),
    arabic: pl.arabic,
    approx: pl.approx,
    hook: L(pl.summary),
    stats,
    chips: (pl.facts ?? []).map(L).slice(0, 5),
    quote: L(pl.tip),
    ctas: [
      ...(pl.walk ? [{ label: t.explore.walk3d, primary: true, onClick: () => void director.command({ op: "walk", zone: pl.walk }) }] : []),
      ...(pl.goto ? [{ label: t.explore.openCity, primary: !pl.walk, onClick: act({ op: "city", city: pl.goto }) }] : []),
      ...(city?.mosque && pl.id !== city.mosque && pl.kind !== "city" && pl.kind !== "gate" ? [{ label: t.explore.fromMosque, primary: !pl.walk && !pl.goto, onClick: act({ op: "route", from: city.mosque, to: pl.id, mode: "walk" }) }] : []),
      ...(pl.city !== "HJZ" ? [{ label: t.explore.within1km, onClick: act({ op: "radius", target: pl.id, radius_m: 1000 }) }, { label: t.explore.eatNearby, onClick: act({ op: "food", target: pl.id, radius_m: 700 }) }] : []),
      ...(pl.city !== "HJZ" ? [streetCta] : []),
      ...(pl.link ? [{ label: t.explore.official, href: pl.link }] : []),
      details,
    ].reduce<Cta[]>((list, c, i, all) => (i === 0 && !all.some((x) => x.primary) ? [plan, c] : [...list, c]), []),
    fine: t.explore.spot.finePlace,
  };
}
