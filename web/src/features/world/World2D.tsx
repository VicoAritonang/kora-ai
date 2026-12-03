"use client";
// The lite /explore: a 2D world to wander. Welcome → the city map → inside
// a place, with the journal (seals and the plan) and the guided story one
// tap away. The sound of the place follows you; the train carries you
// between the two cities.
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type ExploreProfile } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { exploreHref, saveMode } from "@/features/explore/mode";
import { fmtDistance, fmtMinutes } from "@/features/story/build";
import { stillSrc } from "@/features/story/media";
import { useStory } from "@/features/story/store";
import { StoryMode, useAmbience, WalkModal } from "@/features/story/Story";
import type { TimeOfDay } from "@/features/story/types";
import { Atlas } from "./Atlas";
import { Journal, Seal } from "./Journal";
import { Room } from "./Room";
import { entryView } from "./rooms";
import { useWorld, type WorldCity } from "./store";
import { Welcome } from "./Welcome";
import { tourOf } from "./subjects";
import { Cursor, Defs, Iris } from "./ornament";

export function World2D() {
  const t = useT();
  const profile = useQuery({ queryKey: ["explore-profile"], queryFn: api.exploreProfile, staleTime: 300_000, retry: 1 });
  if (profile.isError)
    return (
      <div className="grid min-h-screen place-items-center bg-night px-6 text-center text-white">
        <p className="font-display text-2xl">{t.server.unreachable}</p>
      </div>
    );
  if (!profile.data)
    return (
      <div className="grid min-h-screen place-items-center bg-night">
        <Orb mode="thinking" size={64} />
      </div>
    );
  return <World profile={profile.data} />;
}

function World({ profile }: { profile: ExploreProfile }) {
  const params = useSearchParams();
  const { phase, city, guided, train, sound, view, iris } = useWorld();
  const walk = useStory((s) => s.walk);

  // A link to a place opens it directly; to a hotel, its city with the hotel.
  useEffect(() => {
    const w = useWorld.getState();
    w.hydrate();
    const place = params.get("place");
    const hotel = params.get("hotel");
    const p = place ? profile.places.find((x) => x.id === place && x.city !== "HJZ") : undefined;
    const h = hotel ? profile.hotels.find((x) => x.name.toLowerCase() === hotel.toLowerCase()) : undefined;
    if (p) {
      const v = entryView(p.id, p.city, w.time);
      if (v) w.set({ city: p.city as WorldCity, phase: "room", view: v.id, time: v.time });
    } else if (h) w.set({ city: h.city as WorldCity, phase: "atlas", spot: h.id });
    else {
      const c = (params.get("city") ?? "").toUpperCase();
      if (c === "MAK" || c === "MED") w.set({ city: c });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  // Development only: lets visual checks move around.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __w?: typeof useWorld }).__w = useWorld;
  }, []);

  // The first city the traveller chooses is the first city of the trip.
  useEffect(() => {
    if (phase !== "welcome" && !useStory.getState().draft.first) useStory.getState().patch({ first: city });
  }, [phase, city]);

  // The place's sound: Uhud has its own; elsewhere the city's.
  const placeId = view?.split("~")[0];
  const inUhud = phase === "room" && !!placeId && /^uhud|shuhada|rumah/.test(placeId);
  useAmbience(phase === "welcome" || guided ? undefined : inUhud ? "UHUD" : city, sound && !walk && !train);

  const enter = (place: string) => {
    const w = useWorld.getState();
    const v = entryView(place, w.city, w.time);
    if (v) w.set({ phase: "room", view: v.id, time: v.time, pick: null, spot: null, iris: ["50%", "50%"] });
  };
  // A hotel, a place to eat or a public place, as a room of its own.
  const enterSpot = (id: string) => useWorld.getState().set({ phase: "room", view: `s:${id}`, pick: null, spot: null, iris: ["50%", "50%"] });
  const goTo = (place: string) => {
    const p = profile.places.find((x) => x.id === place);
    if (!p) return;
    const w = useWorld.getState();
    w.set({ journal: false });
    if (p.city !== w.city && (p.city === "MAK" || p.city === "MED")) {
      w.set({ train: p.city as WorldCity });
      window.setTimeout(() => {
        useWorld.getState().set({ city: p.city as WorldCity, train: null });
        enter(place);
      }, 2800);
    } else enter(place);
  };

  if (guided) return <StoryMode onExit={() => useWorld.getState().set({ guided: false })} />;

  return (
    <div className="fixed inset-0 overflow-hidden bg-night text-white">
      <Defs />
      {phase !== "welcome" && (
        <Iris key={phase === "atlas" ? `a${city}` : "room"} at={iris} className="absolute inset-0">
          {phase === "atlas" && <Atlas profile={profile} onEnter={enter} onEnterSpot={enterSpot} />}
          {phase === "room" && <Room profile={profile} />}
        </Iris>
      )}
      {phase !== "welcome" && <Bar profile={profile} />}
      {phase === "welcome" && <Welcome onGuided={() => startTour(profile)} />}
      <TourBar profile={profile} />
      <Journal profile={profile} onGo={goTo} />
      <Train profile={profile} />
      <Press profile={profile} />
      {walk && <WalkModal id={walk} onClose={() => useStory.getState().set({ walk: null })} />}
      <Cursor />
    </div>
  );
}

// ------------------------------------------------------------- the bar --

const TIMES: TimeOfDay[] = ["dawn", "day", "dusk", "night"];

function Bar({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const router = useRouter();
  const { phase, city, time, hotels, food, sound, stamps, tour } = useWorld();
  const set = useWorld.getState().set;
  const [more, setMore] = useState(false);
  const switchCity = (c: WorldCity) => {
    if (c === city) return set({ phase: "atlas", view: null });
    set({ train: c, pick: null, spot: null });
    window.setTimeout(() => useWorld.getState().set({ city: c, train: null, phase: "atlas", view: null, time: c === "MAK" ? "dusk" : "dawn" }), 2800);
  };
  const full = () => {
    saveMode("full");
    const v = useWorld.getState().view;
    const place = v?.split("~")[0];
    const id = place && profile.places.some((p) => p.id === place) ? place : null;
    router.push(exploreHref("full", id ? { place: id } : undefined));
  };
  const pill = "rounded-full border border-white/12 bg-night/85";
  const tog = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-medium transition ${on ? "border-gold/60 bg-[#2a2418] text-white" : "border-white/12 bg-night/85 text-white/65 hover:text-white"}`;
  return (
    <div data-ui className="pointer-events-none absolute inset-x-0 top-[80px] z-30 flex items-start justify-between gap-2 px-3 md:px-6">
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        {phase === "room" && (
          <button onClick={() => set({ phase: "atlas", view: null })} className="rounded-full bg-paper px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-white">
            ← {t.world.map}
          </button>
        )}
        <div className={`${pill} ${phase === "room" ? "hidden sm:flex" : "flex"} p-1`}>
          {(["MAK", "MED"] as const).map((c) => (
            <button key={c} onClick={() => switchCity(c)} className={`relative rounded-full px-3 py-1 text-[13px] font-medium transition ${city === c ? "text-night" : "text-white/75 hover:text-white"}`}>
              {city === c && <motion.span layoutId="wcity" className="absolute inset-0 rounded-full bg-gold" />}
              <span className="relative">{c === "MAK" ? "Makkah" : "Madinah"}</span>
            </button>
          ))}
        </div>
        <div className={`${pill} hidden p-1 sm:flex`} role="radiogroup" aria-label={t.explore.mode.label} title={t.explore.mode.hint}>
          <span role="radio" aria-checked className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white">{t.explore.mode.lite}</span>
          <button role="radio" aria-checked={false} onClick={full} className="rounded-full px-2.5 py-1 text-[11px] font-medium text-white/60 hover:text-white">{t.explore.mode.full}</button>
        </div>
      </div>
      <div className="pointer-events-auto relative flex items-center gap-1.5">
        {phase === "atlas" && (
          <div className={`${pill} hidden p-1 lg:flex`}>
            {TIMES.map((tm) => (
              <button key={tm} onClick={() => set({ time: tm })} className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition ${time === tm ? "bg-white text-night" : "text-white/70 hover:text-white"}`}>
                {t.world.times[tm]}
              </button>
            ))}
          </div>
        )}
        {phase === "atlas" && (
          <span className="hidden gap-1.5 md:flex">
            <button onClick={() => set({ hotels: !hotels })} className={tog(hotels)}>{t.explore.hotels}</button>
            <button onClick={() => set({ food: !food })} className={tog(food)}>{t.world.food}</button>
          </span>
        )}
        <button onClick={() => set({ sound: !sound })} className={tog(sound)}>{sound ? "♪" : "♪̸"} <span className="hidden sm:inline">{t.story.sound}</span></button>
        <button onClick={() => (tour ? set({ tour: null }) : startTour(profile))} className={`${tog(!!tour)} hidden md:inline-flex`}>{tour ? `■ ${t.world.tourStop}` : `▶ ${t.world.tourShort}`}</button>
        <button onClick={() => set({ journal: true })} className="flex items-center gap-2 rounded-full border border-gold/60 bg-night/85 py-1 pl-1 pr-3 text-xs font-medium text-white hover:border-gold">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-gold text-[11px] font-bold text-night tnum">{stamps.length}</span>
          {t.world.journal}
        </button>
        <button onClick={() => setMore(!more)} className="grid h-8 w-8 place-items-center rounded-full border border-white/12 bg-night/85 text-white/80 md:hidden" aria-label="…">⋯</button>
        {more && (
          <div className="absolute right-0 top-10 flex w-48 flex-col gap-1.5 rounded-2xl border border-white/12 bg-night p-2 md:hidden">
            {phase === "atlas" && (
              <>
                <button onClick={() => set({ hotels: !hotels })} className={tog(hotels)}>{t.explore.hotels}</button>
                <button onClick={() => set({ food: !food })} className={tog(food)}>{t.world.food}</button>
                <div className="flex flex-wrap gap-1">
                  {TIMES.map((tm) => (
                    <button key={tm} onClick={() => set({ time: tm })} className={`rounded-full px-2 py-1 text-[11px] ${time === tm ? "bg-white text-night" : "text-white/70"}`}>{t.world.times[tm]}</button>
                  ))}
                </div>
              </>
            )}
            <button onClick={() => { setMore(false); startTour(profile); }} className={tog(false)}>▶ {t.world.tourShort}</button>
            <button onClick={full} className={tog(false)}>{t.explore.mode.full}</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------ the ambient tour --

const TOUR_MS = 6500;

/** A minute of the city: its rooms one after another, no words but names. */
function startTour(profile: ExploreProfile) {
  const w = useWorld.getState();
  const list = tourOf(profile, w.city);
  if (!list.length) return;
  w.set({ tour: list, tourAt: 0, phase: "room", view: list[0], pick: null, spot: null, journal: false, iris: ["50%", "60%"] });
}

function TourBar({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { tour, tourAt } = useWorld();
  const [end, setEnd] = useState(false);
  useEffect(() => {
    if (!tour) return;
    const id = window.setTimeout(() => {
      const w = useWorld.getState();
      if (!w.tour) return;
      const next = w.tourAt + 1;
      if (next >= w.tour.length) {
        w.set({ tour: null, tourAt: 0 });
        setEnd(true);
        return;
      }
      w.set({ tourAt: next, view: w.tour[next] });
    }, TOUR_MS);
    return () => window.clearTimeout(id);
  }, [tour, tourAt]);
  void profile;
  return (
    <>
      <AnimatePresence>
        {tour && (
          <motion.div className="pointer-events-none fixed inset-x-0 top-[68px] z-30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flex gap-1 px-3 md:px-6">
              {tour.map((_, k) => (
                <span key={k} className="relative h-[2px] flex-1 overflow-hidden rounded-full bg-white/20">
                  {k < tourAt && <span className="absolute inset-0 bg-gold" />}
                  {k === tourAt && <span key={tourAt} className="absolute inset-0 origin-left bg-gold" style={{ animation: `world-train ${TOUR_MS}ms linear both` }} />}
                </span>
              ))}
            </div>
            <button onClick={() => useWorld.getState().set({ tour: null })} className="pointer-events-auto absolute bottom-[-44px] left-1/2 -translate-x-1/2 rounded-full border border-white/20 bg-night/80 px-3 py-1 text-[11px] text-white/80 hover:text-white md:hidden">
              ■ {t.world.tourStop}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {end && (
          <motion.div className="fixed inset-x-0 bottom-0 top-[68px] z-40 grid place-items-center bg-night/70 px-6 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="max-w-xl">
              <p className="font-display text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.05] tracking-[-0.03em]">{t.world.tourEnd}</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button onClick={() => { setEnd(false); useWorld.getState().set({ journal: true }); }} className="rounded-full bg-paper px-6 py-3 text-[15px] font-medium text-ink hover:bg-white">
                  {t.story.launch} →
                </button>
                <button onClick={() => setEnd(false)} className="rounded-full border border-white/25 px-6 py-3 text-[15px] text-white/85 hover:border-gold">
                  {t.world.freeRoam}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ----------------------------------------------------------- the train --

function Train({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const train = useWorld((s) => s.train);
  const rail = profile.paths.find((p) => p.id === "haramain");
  return (
    <AnimatePresence>
      {train && (
        <motion.div className="fixed inset-0 z-50 overflow-hidden bg-night" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={stillSrc("station-platform")} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ animation: "story-left 3s linear both" }} />
          <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.92),rgba(15,14,11,.3))]" />
          <div className="absolute inset-x-0 bottom-[18vh] px-6 text-center">
            <p className="font-mono text-[11px] uppercase tracking-[.22em] text-gold">{t.world.trainKicker}</p>
            <p className="mt-3 font-display text-[clamp(2rem,5vw,4rem)] leading-none tracking-[-0.03em]">{train === "MAK" ? "Madinah → Makkah" : "Makkah → Madinah"}</p>
            {rail?.distance_m && rail.minutes && (
              <p className="mt-4 text-[15px] text-white/70">
                {fmtDistance(rail.distance_m, locale)} · {fmtMinutes(rail.minutes, locale)}
              </p>
            )}
            <div className="mx-auto mt-6 h-px w-64 origin-left bg-gold" style={{ animation: "world-train 2.6s linear both" }} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------- the stamp press --

function Press({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const pressing = useWorld((s) => s.pressing);
  const p = pressing ? profile.places.find((x) => x.id === pressing) : undefined;
  useEffect(() => {
    if (!pressing) return;
    const id = window.setTimeout(() => useWorld.getState().set({ pressing: null }), 2300);
    return () => window.clearTimeout(id);
  }, [pressing]);
  return (
    <AnimatePresence>
      {p && (
        <motion.div
          key={p.id}
          className="pointer-events-none fixed right-6 top-[130px] z-40 flex items-center gap-3 rounded-full bg-night/90 py-2 pl-2 pr-5 ring-1 ring-gold/40"
          initial={{ opacity: 0, scale: 1.6, rotate: -12 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, y: -30, scale: 0.6 }}
          transition={{ type: "spring", damping: 14, stiffness: 180 }}
        >
          <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-paper">
            <Seal on ar={p.arabic?.split(" · ")[0] ?? ""} name={locale === "id" ? p.name.id : p.name.en} size={66} tilt={-8} />
          </span>
          <span>
            <span className="block font-mono text-[10px] uppercase tracking-[.16em] text-gold">{t.world.stamped}</span>
            <span className="block font-display text-[18px] leading-tight">{locale === "id" ? p.name.id : p.name.en}</span>
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
