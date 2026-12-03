"use client";
// The 3D explorer page: Makkah, Madinah and the whole journey in one WebGL
// scene, with Rihla as a companion that moves the map. The HUD around the
// canvas shows what is selected, what the companion just did (with the
// API's numbers), the guided tour, and the conversation bar.
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { api, type ExploreAction, type ExploreProfile } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { World } from "./engine/World";
import { initialQuality, saveQuality, type Quality } from "./engine/quality";
import { exploreHref, saveMode } from "./mode";
import type { TimeOfDay } from "./engine/sky";
import { Director } from "./director";
import { useExplore, type CityId } from "./store";
import { canListen, listen, stopSpeaking } from "./voice";
import { WalkView } from "./WalkView";
import { HotelRates, SupplierInfo } from "./HotelSupplier";
import { DayPanel } from "./DayPanel";
import { readPlan, resolvePlan } from "./dayplan";
import { StreetButton, StreetPanel } from "./StreetView";
import { PlacePhoto } from "./PlacePhoto";
import { Spotlight } from "./Spotlight";

const TIMES: TimeOfDay[] = ["dawn", "day", "dusk", "night"];

function fmtM(m: number, locale: string) {
  if (m < 1000) return `${m} m`;
  const km = m >= 10000 ? (m / 1000).toFixed(0) : (m / 1000).toFixed(1).replace(/\.0$/, "");
  return `${locale === "id" ? km.replace(".", ",") : km} km`;
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function Explorer() {
  const t = useT();
  const profile = useQuery({ queryKey: ["explore-profile"], queryFn: api.exploreProfile, staleTime: 300_000, retry: 1 });
  if (profile.isError) {
    return (
      <div className="grid min-h-screen place-items-center bg-night px-6 text-center text-white">
        <div>
          <Orb size={64} className="mx-auto" />
          <p className="mt-4 font-display text-2xl">{t.server.unreachable}</p>
        </div>
      </div>
    );
  }
  if (!profile.data) {
    return (
      <div className="grid min-h-screen place-items-center bg-night text-white">
        <div className="flex flex-col items-center gap-3">
          <Orb mode="thinking" size={72} />
          <p className="text-sm text-white/70">{t.explore.loading}</p>
        </div>
      </div>
    );
  }
  return <Stage profile={profile.data} />;
}

function Stage({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const params = useSearchParams();
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [director, setDirector] = useState<Director | null>(null);
  const [noGL, setNoGL] = useState(false);
  const loc = useRef(locale);
  loc.current = locale;
  const quality = useExplore((s) => s.quality);
  // The first visit picks from the graphics chip; a saved choice wins.
  useEffect(() => {
    if (!useExplore.getState().quality) useExplore.getState().set({ quality: initialQuality() });
  }, []);
  // Switching quality rebuilds the renderer; it reopens where you were.
  const booted = useRef(false);

  useEffect(() => {
    if (!host.current || !labels.current || !quality) return;
    if (!hasWebGL()) {
      setNoGL(true);
      return;
    }
    const s = useExplore.getState();
    let w: World | null = null;
    let d: Director | null = null;
    let gone = false;
    const again = booted.current;
    booted.current = true;
    setWorld(null);
    setDirector(null);
    const want = (params.get("city") ?? "").toUpperCase();
    const hotel = params.get("hotel");
    const hotelHit = hotel ? profile.hotels.find((h) => h.name.toLowerCase() === hotel.toLowerCase()) : undefined;
    const placeHit = profile.places.find((p) => p.id === params.get("place"));
    // A trip opened day by day starts in the city of its first shown day.
    const plan = readPlan(params.get("plan"));
    const planDay = Math.max(0, Number(params.get("day") ?? 0) || 0);
    const planRoute = plan ? resolvePlan(plan, profile.places, profile.pois ?? [])[Math.min(planDay, plan.days.length - 1)] : undefined;
    const planCity = planRoute ? (planRoute.transfer ? "HJZ" : planRoute.city) : undefined;
    const city = again ? s.city : ((planCity ?? hotelHit?.city ?? placeHit?.city ?? (["MAK", "MED", "HJZ"].includes(want) ? want : "MED")) as CityId);
    const tm = params.get("time");
    const time = again ? s.time : ((["dawn", "day", "dusk", "night"].includes(tm ?? "") ? tm : city === "MAK" ? "dusk" : city === "HJZ" ? "day" : "dawn") as TimeOfDay);
    s.set({ time, history: [], speech: "", suggestions: [], handoff: null, card: null, tour: null, walk: null, building: true, day: null, street: null, streetPick: false });
    void (async () => {
      // WebGPU when the browser has it, WebGL2 otherwise (same shaders).
      w = await World.create(host.current!, labels.current!, {
        onSelect: (id) => d?.select(id),
        // Street view pick mode: the clicked spot, facing the camera heading.
        onPick: (p) => useExplore.getState().set({ street: p, streetPick: false }),
      }, quality);
      if (gone) {
        w.dispose();
        return;
      }
      w.setProfile(profile, loc.current);
      // Development only: lets visual checks (screenshots) place the camera.
      if (process.env.NODE_ENV !== "production") (window as unknown as { __world?: World }).__world = w;
      d = new Director(w, profile, () => (loc.current === "id" ? "id" : "en"), {
        error: t.explore.error,
        tourCta: t.explore.tourCta,
        day: { transfer: (a, b) => t.explore.day.transfer(a, b) },
      });
      setWorld(w);
      setDirector(d);
      await d.openCity(city);
      const tour = params.get("tour");
      if (again) void d.command({ op: "city", city }, { quiet: true });
      else if (plan) void d.openPlan(plan, planDay);
      else if (hotelHit) d.select(hotelHit.id);
      else if (placeHit) d.select(placeHit.id);
      else if (tour && profile.tours.some((x) => x.id === tour)) void d.tour(tour);
      else void d.command({ op: "city", city });
    })();
    return () => {
      gone = true;
      d?.dispose();
      w?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, quality]);

  useEffect(() => world?.setLocale(locale), [world, locale]);

  const { walk, building, stage, streetPick } = useExplore(useShallow((s) => ({ walk: s.walk, building: s.building, stage: s.stage, streetPick: s.streetPick })));
  useEffect(() => world?.setPicking(streetPick), [world, streetPick]);
  useEffect(() => {
    if (!world) return;
    if (walk) world.pause();
    else world.resume();
  }, [walk, world]);

  if (noGL) {
    return <div className="grid min-h-screen place-items-center bg-night px-6 text-center text-white">{t.explore.noWebgl}</div>;
  }

  return (
    <div className="xplore fixed inset-0 overflow-hidden bg-night text-white">
      <div ref={host} className="absolute inset-0" />
      <div ref={labels} className="pointer-events-none absolute inset-0" />
      {world && director && (
        <>
          <Bubble world={world} />
          <TopHud director={director} world={world} profile={profile} />
          <InfoCard director={director} world={world} profile={profile} />
          <ActionCard director={director} world={world} profile={profile} />
          <DayPanel director={director} profile={profile} />
          <Spotlight director={director} world={world} profile={profile} />
          <StreetPanel />
          <p className="pointer-events-none absolute bottom-1 right-3 z-10 text-[10px] text-white/45">© OpenStreetMap contributors · {world.backend} · {t.explore.quality[world.quality]}</p>
          <TourBar director={director} profile={profile} />
          <CompanionBar director={director} />
          <Credits profile={profile} />
        </>
      )}
      <AnimatePresence>
        {building && (
          <motion.div key="veil" className="absolute inset-0 z-30 grid place-items-center bg-night/80 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flex flex-col items-center gap-3">
              <Orb mode="thinking" size={64} />
              <p className="text-sm text-white/70">{(stage && t.explore.stages[stage]) || t.explore.loading}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {walk && (
        <WalkView
          walk={profile.walks.find((w) => w.id === walk)!}
          onClose={() => useExplore.getState().set({ walk: null })}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------- bubble ----

/** The companion's words, floating beside the orb wherever it flies. */
function Bubble({ world }: { world: World }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const launch = useLaunchKora();
  const { speech, thinking, handoff, walk } = useExplore(useShallow((s) => ({ speech: s.speech, thinking: s.thinking, handoff: s.handoff, walk: s.walk })));
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = ref.current;
      if (!el) return;
      const o = world.orbScreen();
      const W = window.innerWidth;
      const H = window.innerHeight;
      const mobile = W < 768;
      const bw = el.offsetWidth;
      const bh = el.offsetHeight;
      let x: number;
      let y: number;
      if (mobile || !o.visible) {
        x = (W - bw) / 2;
        y = H - bh - (mobile ? 150 : 170);
      } else {
        // Keep clear of the panels on the right (summary card, day panel).
        const st = useExplore.getState();
        const right = st.spotlight && st.selected && W >= 1024 ? W - Math.min(600, W * 0.38) - 16 : st.day || st.street ? W - 380 : W >= 1024 && st.card ? W - 330 : W - 16;
        x = o.x + o.r + 14;
        y = o.y - bh / 2;
        if (x + bw > right) x = o.x - o.r - 14 - bw;
        x = Math.max(16, Math.min(right - bw, x));
        y = Math.max(84, Math.min(H - bh - 170, y));
      }
      el.style.transform = `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, 0)`;
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [world]);
  const show = !walk && (speech || thinking || handoff);
  return (
    <div ref={ref} className="pointer-events-none fixed left-0 top-0 z-20 w-[min(360px,calc(100vw-32px))]" style={{ willChange: "transform" }}>
      <AnimatePresence>
        {show && (
          <motion.div
            className="pointer-events-auto rounded-[20px] border border-white/15 bg-night/80 p-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,.7)] backdrop-blur-md"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
          >
            <p className="mb-1 flex items-center gap-2 font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">
              {t.explore.kicker}
              {thinking && <span className="inline-flex gap-0.5"><Dot /><Dot d={0.15} /><Dot d={0.3} /></span>}
            </p>
            {speech ? (
              <motion.p key={speech.slice(0, 24)} className="text-[15px] leading-relaxed text-white/95" initial={{ opacity: 0.4 }} animate={{ opacity: 1 }}>
                {speech}
              </motion.p>
            ) : (
              <p className="text-sm text-white/70">{t.explore.thinking}</p>
            )}
            {handoff && (
              <button
                onClick={() => launch(handoff.prompt)}
                className="mt-3 inline-flex items-center gap-2 rounded-full bg-paper px-4 py-2 text-sm font-medium text-ink transition hover:bg-white"
              >
                {handoff.label} →
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Dot({ d = 0 }: { d?: number }) {
  return <motion.span className="h-1.5 w-1.5 rounded-full bg-gold" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: d }} />;
}

// ------------------------------------------------------------ top HUD ----

function TopHud({ director, world, profile }: { director: Director; world: World; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const s = useExplore(useShallow((x) => ({ city: x.city, time: x.time, hotels: x.hotels, labels: x.labels, voice: x.voice, ambient: x.ambient, streetPick: x.streetPick, street: x.street })));
  const city = profile.cities.find((c) => c.id === s.city);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const src = city?.ambient;
    if (!s.ambient || !src) {
      audio.current?.pause();
      return;
    }
    if (!audio.current || !audio.current.src.endsWith(src)) {
      audio.current?.pause();
      audio.current = new Audio(src);
      audio.current.loop = true;
      audio.current.volume = 0.35;
    }
    void audio.current.play().catch(() => undefined);
    return () => audio.current?.pause();
  }, [s.ambient, city?.ambient]);
  const order: CityId[] = ["MED", "MAK", "HJZ"];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[80px] z-20 flex flex-wrap items-start justify-between gap-2 px-3 md:px-6">
      <div className="pointer-events-auto flex rounded-full border border-white/15 bg-night/70 p-1 backdrop-blur-md">
        {order.map((id) => {
          const c = profile.cities.find((x) => x.id === id);
          if (!c) return null;
          return (
            <button
              key={id}
              onClick={() => void director.command({ op: "city", city: id })}
              className={`relative rounded-full px-3.5 py-1.5 text-sm font-medium transition ${s.city === id ? "text-night" : "text-white/80 hover:text-white"}`}
            >
              {s.city === id && <motion.span layoutId="xcity" className="absolute inset-0 rounded-full bg-gold" />}
              <span className="relative">{locale === "id" ? c.name.id : c.name.en}</span>
            </button>
          );
        })}
      </div>
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        <Link href={exploreHref("lite")} onClick={() => saveMode("lite")} title={t.explore.mode.hint} className="rounded-full border border-white/15 bg-night/70 px-3 py-1.5 text-xs font-medium text-white/75 backdrop-blur-md transition hover:border-gold hover:text-white">
          {t.explore.mode.lite}
        </Link>
        <QualitySwitch current={world.quality} />
        <div className="flex rounded-full border border-white/15 bg-night/70 p-1 backdrop-blur-md">
          {TIMES.map((tm) => (
            <button key={tm} onClick={() => director.setTime(tm)} className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${s.time === tm ? "bg-white text-night" : "text-white/75 hover:text-white"}`}>
              {t.explore.times[tm]}
            </button>
          ))}
        </div>
        <Toggle on={s.hotels} label={t.explore.hotels} onClick={() => { useExplore.getState().set({ hotels: !s.hotels }); world.setLayers({ hotels: !s.hotels }); }} />
        <Toggle on={s.labels} label={t.explore.labels} onClick={() => { useExplore.getState().set({ labels: !s.labels }); world.setLayers({ labels: !s.labels }); }} />
        {city?.ambient && <Toggle on={s.ambient} label={t.explore.sound} onClick={() => useExplore.getState().set({ ambient: !s.ambient })} />}
        {s.city !== "HJZ" && (
          <Toggle
            on={s.streetPick || !!s.street}
            label={t.explore.street.mode}
            onClick={() => {
              const st = useExplore.getState();
              if (st.streetPick || st.street) st.set({ streetPick: false, street: null });
              else st.set({ streetPick: true });
            }}
          />
        )}
        <Toggle on={s.voice} label={s.voice ? t.explore.voiceOn : t.explore.voiceOff} onClick={() => { if (s.voice) stopSpeaking(); useExplore.getState().set({ voice: !s.voice }); }} />
      </div>
    </div>
  );
}

/** The 3D map's drawing quality only: full (a desktop graphics card) or
 * lite (an ordinary laptop). The 2D journey is another route (mode.ts). */
function QualitySwitch({ current }: { current: Quality }) {
  const t = useT();
  const pick = (q: Quality) => {
    if (q === current) return;
    saveQuality(q);
    useExplore.getState().set({ quality: q });
  };
  return (
    <div className="flex items-center rounded-full border border-white/15 bg-night/70 p-1 backdrop-blur-md" role="radiogroup" aria-label={t.explore.quality.label} title={t.explore.quality.hint}>
      {(["lite", "full"] as const).map((q) => (
        <button
          key={q}
          role="radio"
          aria-checked={current === q}
          onClick={() => pick(q)}
          className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${current === q ? "bg-gold text-night" : "text-white/75 hover:text-white"}`}
        >
          {t.explore.quality[q]}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition ${on ? "border-gold/60 bg-gold/20 text-white" : "border-white/15 bg-night/70 text-white/60 hover:text-white"}`}>
      {label}
    </button>
  );
}

// ---------------------------------------------------------- info card ----

const BTN = "rounded-full border border-white/20 px-3 py-1.5 text-xs font-medium text-white transition hover:border-gold hover:bg-gold hover:text-night";

function InfoCard({ director, world, profile }: { director: Director; world: World; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const launch = useLaunchKora();
  const { selected, city, tour, spotlight } = useExplore(useShallow((s) => ({ selected: s.selected, city: s.city, tour: s.tour, spotlight: s.spotlight })));
  if (!selected || tour || spotlight) return null;
  const place = profile.places.find((p) => p.id === selected);
  const hotel = profile.hotels.find((h) => h.id === selected);
  const poi = profile.pois.find((p) => p.id === selected);
  const bld = selected.startsWith("b:") ? world.building(Number(selected.slice(2))) : null;
  const c = profile.cities.find((x) => x.id === city);
  const cityName = c ? (locale === "id" ? c.name.id : c.name.en) : "";
  const L = (x: { en: string; id: string }) => (locale === "id" ? x.id : x.en);
  if (!place && !hotel && !poi && !bld) return null;
  // Lite draws a disc around the main mosque; what lies beyond lives here.
  const away = world.away(selected);
  const close = (
    <button onClick={() => director.select(null)} className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-night/40 text-white/80 backdrop-blur hover:bg-white/10 hover:text-white" aria-label={t.close}>
      ✕
    </button>
  );
  const fromMosque = (id: string) =>
    c?.mosque && id !== c.mosque ? (
      <button className={BTN} onClick={() => void director.command({ op: "route", from: c.mosque, to: id, mode: "walk" })}>{t.explore.fromMosque}</button>
    ) : null;
  return (
    <motion.aside
      key={selected}
      className="absolute left-3 top-[124px] z-20 hidden max-h-[calc(100vh-240px)] w-[350px] overflow-y-auto rounded-[20px] border border-white/12 bg-night/75 p-5 shadow-2xl backdrop-blur-md md:block"
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
    >
      {close}
      {(place || hotel || poi) && <PlacePhoto key={selected} id={selected} profile={profile} onOpen={() => useExplore.getState().set({ spotlight: true })} />}
      {away && (
        <div className="mb-3 rounded-2xl border border-gold/35 bg-gold/10 px-3 py-2 text-[12px] leading-relaxed text-white/80">
          {t.explore.quality.away((away.m / 1000).toLocaleString(locale === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 }))}
          <button
            className="mt-1.5 block font-medium text-gold underline-offset-2 hover:underline"
            onClick={() => {
              saveQuality("full");
              useExplore.getState().set({ quality: "full" });
            }}
          >
            {t.explore.quality.seeFull} →
          </button>
        </div>
      )}
      {place && (
        <>
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.kinds[place.kind] ?? place.kind}</p>
          <h2 className="mt-1 pr-8 font-display text-[26px] font-normal tracking-[-0.02em] leading-tight">{L(place.name)}</h2>
          {place.arabic && <p className="font-arabic mt-1 text-lg text-white/70" dir="rtl">{place.arabic}</p>}
          {place.approx && <p className="mt-2 inline-block rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-gold">{t.explore.approx}</p>}
          <p className="mt-3 text-sm leading-relaxed text-white/85">{L(place.summary)}</p>
          <p className="mt-2 text-sm leading-relaxed text-white/65">{L(place.tip)}</p>
          {place.facts?.map((f) => <p key={f.en} className="mt-2 text-xs font-medium text-white/70">{L(f)}</p>)}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {place.walk && <button className={`${BTN} border-gold/60 bg-gold/20`} onClick={() => void director.command({ op: "walk", zone: place.walk })}>{t.explore.walk3d}</button>}
            {place.goto && <button className={BTN} onClick={() => void director.command({ op: "city", city: place.goto })}>{t.explore.openCity}</button>}
            {place.kind !== "city" && place.kind !== "gate" && fromMosque(place.id)}
            {city !== "HJZ" && <button className={BTN} onClick={() => void director.command({ op: "radius", target: place.id, radius_m: 1000 })}>{t.explore.within1km}</button>}
            {city !== "HJZ" && <button className={BTN} onClick={() => void director.command({ op: "food", target: place.id, radius_m: 700 })}>{t.explore.eatNearby}</button>}
            {place.link && <a className={BTN} href={place.link} target="_blank" rel="noopener noreferrer">{t.explore.official} ↗</a>}
          </div>
        </>
      )}
      {hotel && (
        <>
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.kinds.hotel}{hotel.area ? ` · ${hotel.area}` : ""}</p>
          <h2 className="mt-1 pr-8 font-display text-[26px] font-normal tracking-[-0.02em] leading-tight">{hotel.name}</h2>
          {hotel.name_ar && hotel.name_ar !== hotel.name && <p className="font-arabic mt-1 text-lg text-white/70" dir="rtl">{hotel.name_ar}</p>}
          <p className="mt-2 text-sm text-white/85">
            {hotel.stars ? `${"★".repeat(Math.round(hotel.stars))} ${t.explore.stars(hotel.stars)}` : t.explore.starsUnknown}
            {hotel.levels ? ` · ${t.explore.floors(hotel.levels)}` : ""}
            {hotel.rooms ? ` · ${t.explore.rooms(hotel.rooms)}` : ""}
          </p>
          <p className="mt-1 text-sm font-medium text-gold">
            {t.explore.walkM(hotel.walk_m)}
            {hotel.estimated ? <span className="ml-1 font-normal text-white/55">({t.explore.estimate})</span> : null}
          </p>
          {hotel.note && <p className="mt-1 text-xs capitalize text-white/55">{hotel.note}</p>}
          {hotel.website && <a className="mt-2 block truncate text-xs text-gold underline" href={hotel.website} target="_blank" rel="noopener noreferrer nofollow">{hotel.website.replace(/^https?:\/\//, "")}</a>}
          {hotel.supplier && <SupplierInfo supplier={hotel.supplier} hotelName={hotel.name} />}
          <p className="mt-3 rounded-2xl bg-white/5 px-3 py-2 text-[11px] leading-relaxed text-white/55">{hotel.source === "osm" ? t.explore.osmHotel : t.explore.sandboxHotel}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {c?.mosque && <button className={BTN} onClick={() => void director.command({ op: "route", from: hotel.id, to: c.mosque, mode: "walk" })}>{t.explore.toMosque}</button>}
            <button className={BTN} onClick={() => void director.command({ op: "radius", target: hotel.id, radius_m: 1000 })}>{t.explore.within1km}</button>
            <button className={BTN} onClick={() => void director.command({ op: "food", target: hotel.id, radius_m: 600 })}>{t.explore.eatNearby}</button>
            <button
              className={`${BTN} border-paper bg-paper text-ink`}
              onClick={() =>
                launch(
                  locale === "id"
                    ? `Saya ingin menginap di ${hotel.name}, ${cityName}. Tolong cek ketersediaan dan susunkan paket dengan hotel ini.`
                    : `I'd like to stay at ${hotel.name} in ${cityName}. Please check availability and build packages around this hotel.`,
                )
              }
            >
              {t.explore.bookHotel}
            </button>
          </div>
          {hotel.supplier && <HotelRates hotel={hotel} />}
        </>
      )}
      {poi && (
        <>
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.kinds[poi.kind] ?? poi.kind}</p>
          <h2 className="mt-1 pr-8 font-display text-[26px] font-normal tracking-[-0.02em] leading-tight">{poi.name.en || poi.name.ar || t.explore.kinds[poi.kind]}</h2>
          {poi.name.ar && poi.name.ar !== poi.name.en && <p className="font-arabic mt-1 text-lg text-white/70" dir="rtl">{poi.name.ar}</p>}
          {poi.food && (
            <div className="mt-3 rounded-2xl bg-white/5 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">{t.explore.sells}</p>
              <p className="mt-0.5 text-sm text-white/90">{L(poi.food)}</p>
              {poi.price && (
                <>
                  <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-white/50">{t.explore.priceEst}</p>
                  <p className="mt-0.5 font-display text-xl font-normal">SAR {poi.price[0]}–{poi.price[1]} <span className="text-xs font-normal text-white/60">{t.explore.perPerson}</span></p>
                  {poi.price_band && <span className="mt-1 inline-block rounded-full bg-gold/20 px-2 py-0.5 text-[11px] font-medium text-gold">{t.explore.bands[poi.price_band]}</span>}
                </>
              )}
            </div>
          )}
          {poi.opening_hours && <p className="mt-2 text-xs text-white/65">{t.explore.hours}: {poi.opening_hours}</p>}
          {poi.area_m2 ? <p className="mt-2 text-sm text-white/80">{t.explore.parkSize(poi.area_m2)}</p> : null}
          {poi.mosque_edge_m !== undefined && <p className="mt-2 text-xs text-white/60">{t.explore.edge(poi.mosque_edge_m)}</p>}
          <p className="mt-3 text-[11px] leading-relaxed text-white/45">{poi.food ? t.explore.priceNote : t.explore.osmSource}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {fromMosque(poi.id)}
            <button className={BTN} onClick={() => void director.command({ op: "hotels", target: poi.id, radius_m: 800 })}>{t.explore.hotelsNearby}</button>
            {poi.food && <button className={BTN} onClick={() => void director.command({ op: "food", target: poi.id, radius_m: 600 })}>{t.explore.moreFood}</button>}
          </div>
        </>
      )}
      {bld && (
        <>
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.building}</p>
          <h2 className="mt-1 pr-8 font-display text-[26px] font-normal tracking-[-0.02em] leading-tight">{t.explore.bkinds[bld.kind] ?? bld.kind}</h2>
          <p className="mt-2 text-sm text-white/80">{t.explore.height(Math.round(bld.height))}</p>
          <p className="mt-3 rounded-2xl bg-white/5 px-3 py-2 text-[11px] leading-relaxed text-white/55">{bld.inferred ? t.explore.inferred : t.explore.osmBuilding}</p>
        </>
      )}
      {city !== "HJZ" && (
        // Proof it exists: the same spot in real street photos.
        <div className="mt-3 border-t border-white/10 pt-3">
          <StreetButton
            world={world}
            id={selected}
            name={place ? L(place.name) : (hotel?.name ?? (poi ? poi.name.en || poi.name.ar : bld ? t.explore.bkinds[bld.kind] : undefined))}
          />
        </div>
      )}
    </motion.aside>
  );
}

// -------------------------------------------------------- action card ----

function ActionCard({ director, world, profile }: { director: Director; world: World; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const { card, tour, day, street } = useExplore(useShallow((s) => ({ card: s.card, tour: s.tour, day: s.day, street: s.street })));
  if (!card || tour || day || street) return null;
  const close = () => {
    world.clearOverlays();
    useExplore.getState().set({ card: null });
  };
  return (
    <motion.aside
      key={`${card.type}:${card.target ?? card.from?.id ?? card.center?.id ?? ""}:${(card.ids ?? []).length}`}
      className="absolute right-3 top-[124px] z-20 hidden max-h-[calc(100vh-240px)] w-[310px] overflow-y-auto rounded-[20px] border border-white/12 bg-night/75 p-5 shadow-2xl backdrop-blur-md lg:block"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
    >
      <button onClick={close} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label={t.explore.clear}>
        ✕
      </button>
      {card.type === "route" && card.from && card.to && <RouteFacts a={card} locale={locale} />}
      {card.type === "radius" && card.center && (
        <>
          <p className="pr-6 font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.radiusTitle(fmtM(card.radius_m ?? 0, locale), card.center.name)}</p>
          <p className={`mt-3 text-sm font-medium ${card.mosque_inside ? "text-[#8fd3b4]" : "text-white/70"}`}>{card.mosque_inside ? `✓ ${t.explore.mosqueIn}` : t.explore.mosqueOut}</p>
          <p className="mt-1 text-sm text-white/70">
            {t.explore.hotelsIn((card.inside ?? []).filter((n) => n.kind === "hotel").length)} · {t.explore.foodIn((card.inside ?? []).filter((n) => FOOD.has(n.kind)).length)}
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {(card.inside ?? []).slice(0, 18).map((n) => (
              <li key={n.id}>
                <button onClick={() => director.select(n.id)} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1 text-left hover:bg-white/10">
                  <span className="truncate"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: DOT[n.kind] ?? "#ffffff" }} />{n.name}</span>
                  <span className="shrink-0 text-white/55">{fmtM(n.distance_m, locale)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {(card.type === "hotels" || card.type === "pois") && (
        <>
          <p className="pr-6 font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{card.label || t.explore.hotelsMarked((card.ids ?? []).length)}</p>
          {card.type === "pois" && <p className="mt-1 text-[11px] text-white/50">{t.explore.priceNote}</p>}
          <ul className="mt-3 space-y-1 text-sm">
            {(card.ids ?? []).map((id) => {
              const h = profile.hotels.find((x) => x.id === id);
              const p = profile.pois.find((x) => x.id === id);
              return (
                <li key={id}>
                  <button onClick={() => director.select(id)} className="w-full rounded-xl px-2 py-1.5 text-left hover:bg-white/10">
                    <span className="block truncate font-medium">{h?.name ?? p?.name.en ?? p?.name.ar ?? id}</span>
                    <span className="block truncate text-xs text-white/60">
                      {h ? `${h.stars ? `★${h.stars} · ` : ""}${t.explore.walkM(h.walk_m)}${h.supplier ? " · ETG" : ""}` : p?.food ? `${L2(locale, p.food)}${p.price ? ` · SAR ${p.price[0]}–${p.price[1]}` : ""}` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </motion.aside>
  );
}

const FOOD = new Set(["restaurant", "fast_food", "cafe", "food_court"]);
const DOT: Record<string, string> = { hotel: "#ffd27a", restaurant: "#ff8a4c", fast_food: "#ff5a4c", cafe: "#c98a5a", food_court: "#ff8a4c", park: "#6ccf6a", attraction: "#b48cff", mall: "#6aa8ff" };
const L2 = (locale: string, x: { en: string; id: string }) => (locale === "id" ? x.id : x.en);

function RouteFacts({ a, locale }: { a: ExploreAction; locale: string }) {
  const t = useT();
  return (
    <>
      <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.modes[a.mode ?? "walk"]}</p>
      <p className="mt-2 pr-6 text-sm font-medium leading-snug">
        {a.from!.name} <span className="text-gold">→</span> {a.to!.name}
      </p>
      <div className="mt-3 flex items-end gap-4">
        <p className="font-display text-[34px] font-normal tracking-[-0.02em]">{fmtM(a.distance_m ?? 0, locale)}</p>
        <div className="pb-1">
          <p className="text-lg font-medium">{t.explore.minutes(a.minutes ?? 0)}</p>
          {a.slow_minutes ? <p className="text-xs text-white/60">{t.explore.slow(a.slow_minutes)}</p> : null}
        </div>
      </div>
      {a.advice === "taxi" && <p className="mt-3 rounded-2xl bg-gold/15 px-3 py-2 text-xs text-gold">{t.explore.taxi}</p>}
      {a.note && <p className="mt-2 text-xs leading-relaxed text-white/60">{a.note}</p>}
    </>
  );
}

// ------------------------------------------------------------ tour bar ---

function TourBar({ director, profile }: { director: Director; profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const tour = useExplore((s) => s.tour);
  const tr = tour ? profile.tours.find((x) => x.id === tour.id) : undefined;
  return (
    <AnimatePresence>
      {tour && tr && (
        <>
          <motion.div key="lb-top" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[11vh] bg-gradient-to-b from-black/70 to-transparent" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div
            key="tour"
            className="absolute left-1/2 top-[124px] z-20 flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/15 bg-night/75 py-1.5 pl-4 pr-1.5 backdrop-blur-md"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <span className="text-xs font-bold uppercase tracking-[.16em] text-gold">{locale === "id" ? tr.title.id : tr.title.en}</span>
            <span className="text-xs text-white/60">{t.explore.tourStep(tour.step, tour.total)}</span>
            <button onClick={() => director.nextStep()} className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium hover:bg-white/20">→</button>
            <button onClick={() => director.stopTour()} className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium hover:bg-white/20">{t.explore.tourSkip}</button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------ companion bar ----

function CompanionBar({ director }: { director: Director }) {
  const t = useT();
  const { locale } = useLocale();
  const { suggestions, thinking, tour } = useExplore(useShallow((s) => ({ suggestions: s.suggestions, thinking: s.thinking, tour: s.tour })));
  const [text, setText] = useState("");
  const [hearing, setHearing] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const [mic, setMic] = useState(false);
  useEffect(() => setMic(canListen()), []);
  const send = (s: string) => {
    if (!s.trim()) return;
    setText("");
    void director.send(s);
  };
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pb-3 md:px-6 md:pb-5">
      <div className="mx-auto max-w-3xl">
        <AnimatePresence>
          {!tour && suggestions.length > 0 && (
            <motion.div className="pointer-events-auto mb-2 flex flex-wrap justify-center gap-1.5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {suggestions.map((s, i) => (
                <motion.button
                  key={s.label}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06 }}
                  onClick={() => (s.command ? void director.command(s.command) : s.message && send(s.message))}
                  className="rounded-full border border-gold/40 bg-night/75 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:border-gold hover:bg-gold hover:text-night"
                >
                  {s.label}
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        <form
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-night/80 p-1.5 pl-2 shadow-[0_20px_50px_-20px_rgba(0,0,0,.8)] backdrop-blur-md"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <Orb size={34} mode={thinking ? "thinking" : "idle"} />
          <input
            id="xplore-ask"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder={hearing ? t.explore.listening : t.explore.placeholder}
            aria-label={t.explore.placeholder}
            className="min-w-0 flex-1 bg-transparent px-2 text-[15px] text-white placeholder:text-white/45 focus:outline-none"
          />
          {mic && (
            <button
              type="button"
              aria-label={t.explore.listen}
              onClick={() => {
                if (hearing) {
                  stop.current?.();
                  return;
                }
                setHearing(true);
                stopSpeaking();
                stop.current = listen(locale, (s) => send(s), () => setHearing(false));
              }}
              className={`grid h-10 w-10 place-items-center rounded-full transition ${hearing ? "bg-gold text-night" : "text-white/70 hover:bg-white/10"}`}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" fill="currentColor" />
                <path d="M3 8a5 5 0 0010 0M8 13v2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
              </svg>
            </button>
          )}
          <button type="submit" disabled={thinking || !text.trim()} className="rounded-full bg-paper px-5 py-2 text-sm font-medium text-ink transition hover:bg-white disabled:opacity-40">
            {t.explore.send}
          </button>
        </form>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ credits ----

function Credits({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const L = (x: { en: string; id: string }) => (locale === "id" ? x.id : x.en);
  return (
    <>
      <button onClick={() => setOpen(true)} className="absolute bottom-[86px] left-3 z-20 rounded-full bg-night/60 px-2.5 py-1 text-[11px] text-white/55 backdrop-blur hover:text-white md:bottom-6">
        {t.explore.credits}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="absolute inset-0 z-40 grid place-items-center bg-black/60 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <div className="max-w-lg rounded-[20px] border border-white/15 bg-night p-6 text-sm leading-relaxed text-white/80" onClick={(e) => e.stopPropagation()}>
              <h2 className="font-display text-[26px] font-normal tracking-[-0.02em] text-white">{t.explore.credits}</h2>
              <p className="mt-3">{t.explore.mapCredit}</p>
              <p className="mt-3">{t.explore.osmCredit}</p>
              {profile.cities.filter((c) => c.ambient).map((c) => (
                <p key={c.id} className="mt-3">{L(c.ambient_credit)}</p>
              ))}
              {profile.walks.map((w) => (
                <p key={w.id} className="mt-3">
                  {L(w.credits)}{" "}
                  <a href={w.source} target="_blank" rel="noopener noreferrer" className="text-gold underline">YouTube ↗</a>
                </p>
              ))}
              <button onClick={() => setOpen(false)} className="mt-5 rounded-full bg-white/10 px-4 py-2 font-medium text-white hover:bg-white/20">{t.close}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
