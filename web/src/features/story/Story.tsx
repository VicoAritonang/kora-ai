"use client";
// The lite experience of /explore: Makkah and Madinah told as a cinematic
// visual novel. Real photographs and footage fill the screen with a slow
// camera; Rihla narrates line by line; choices fill the traveller's plan on
// the side; the last scene hands the plan to the planner, which prices it.
// No WebGL: pictures, CSS transforms and a little SVG.
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { api, type ExploreAction, type ExploreProfile } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { useOrb } from "@/features/orb/store";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { readPlan } from "@/features/explore/dayplan";
import { exploreHref, saveMode } from "@/features/explore/mode";
import { speak, stopSpeaking } from "@/features/explore/voice";
import { fmtDistance, fmtMinutes, hotelBands, linesOf, placeStory, planStory, prologue, sceneFacts, subject, tourStory, walkMinutes } from "./build";
import { decodeDraft, draftPrompt, encodeDraft } from "./draft";
import { readAsk } from "./intent";
import { Ledger, partyName } from "./Ledger";
import { AMBIENCE, FOOTAGE, STILLS, type AmbienceId } from "./media";
import { preload, Screen } from "./Screen";
import { useStory } from "./store";
import { say, type Line, type Scene, type Shot, type Story } from "./types";

export function StoryMode({ onExit }: { onExit?: () => void } = {}) {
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
          <p className="text-sm text-white/70">{t.story.loadingStory}</p>
        </div>
      </div>
    );
  }
  return <Player profile={profile.data} onExit={onExit} />;
}

/** Which story a link asks for: a plan (and day), a tour, a hotel, a place,
 * or the prologue. */
function storyFor(params: URLSearchParams, profile: ExploreProfile, locale: string): { story: Story; start?: string } {
  const plan = readPlan(params.get("plan"));
  if (plan) {
    const story = planStory(plan, profile, locale);
    const day = Math.max(0, Number(params.get("day") ?? 0) || 0);
    return { story, start: day > 0 && story.scenes.some((s) => s.id === `d${day}`) ? `d${day}` : undefined };
  }
  const tour = profile.tours.find((x) => x.id === params.get("tour"));
  if (tour) return { story: tourStory(tour, profile, locale) };
  const hotelName = params.get("hotel");
  const hotel = hotelName ? profile.hotels.find((h) => h.name.toLowerCase() === hotelName.toLowerCase()) : undefined;
  const one = (hotel && placeStory(hotel.id, profile, locale)) || (params.get("place") && placeStory(params.get("place")!, profile, locale));
  if (one) return { story: one };
  return { story: prologue() };
}

// --------------------------------------------------------------- player --

function Player({ profile, onExit }: { profile: ExploreProfile; onExit?: () => void }) {
  const t = useT();
  const { locale } = useLocale();
  const params = useSearchParams();
  const st = useStory(useShallow((s) => ({ story: s.story, scene: s.scene, line: s.line, started: s.started, sound: s.sound, walk: s.walk, credits: s.credits, ledger: s.ledger })));
  const [footageLoud, setFootageLoud] = useState(false);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    const { story, start } = storyFor(params, profile, locale);
    const s = useStory.getState();
    s.load(story, decodeDraft(params.get("draft")));
    if (start) s.set({ scene: start });
    return () => stopSpeaking();
    // A new link builds a new story; the language only changes the words.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, params]);

  const scene = st.story ? useStory.getState().sceneOf(st.scene) : undefined;
  const lines = useMemo(() => (scene ? linesOf(scene, profile) : []), [scene, profile]);
  const shot = scene ? shotAt(scene, lines, st.line) : null;

  // Fetch the next scene's first picture while this one is told.
  useEffect(() => {
    const next = useStory.getState().nextScene();
    const n = next ? useStory.getState().sceneOf(next) : undefined;
    preload(n?.shots[0]);
  }, [st.scene]);

  useAmbience(scene?.ambience, st.sound && st.started && !footageLoud);

  // Development only: lets visual checks drive the story.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __story?: typeof useStory }).__story = useStory;
  }, []);

  const onFootage = useCallback((playing: boolean) => setFootageLoud(playing && useStory.getState().sound), []);

  if (!st.story || !scene || !shot) return <div className="fixed inset-0 bg-night" />;
  const toEnd = () => {
    const end = st.story!.scenes.find((s) => s.end);
    if (end) useStory.getState().go(end.id);
    setSheet(false);
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-night text-white">
      <Screen shot={shot} time={scene.time} atmosphere={scene.atmosphere} sound={st.sound && st.started} onFootage={onFootage} />
      <TitleCard scene={scene} />
      <Hud profile={profile} onPlan={() => setSheet(true)} onExit={onExit} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pb-3 md:px-6 md:pb-6">
        <div className="mx-auto flex max-w-[1500px] items-end gap-5">
          <div className="pointer-events-auto mx-auto w-full max-w-[46rem] lg:mx-0">
            <Caption shot={shot} />
            <AskCard profile={profile} />
            <Dialogue profile={profile} scene={scene} lines={lines} />
          </div>
        </div>
      </div>
      {st.ledger && (
        <div className="pointer-events-none absolute bottom-6 right-6 top-[132px] z-20 hidden w-[300px] items-start lg:flex">
          <Ledger profile={profile} onEnd={toEnd} />
        </div>
      )}
      <AnimatePresence>
        {sheet && (
          <motion.div className="fixed inset-0 z-40 flex items-end bg-black/60 p-3 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(false)}>
            <motion.div className="max-h-[80vh] w-full overflow-y-auto rounded-[22px] bg-night" initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
              <Ledger profile={profile} onEnd={toEnd} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {st.walk && <WalkModal id={st.walk} onClose={() => useStory.getState().set({ walk: null })} />}
      {st.credits && <Credits profile={profile} />}
      <AnimatePresence>{!st.started && <StartCard story={st.story} />}</AnimatePresence>
    </div>
  );
}

/** The shot a line shows: the last `shot` set up to it (default the first). */
function shotAt(scene: Scene, lines: Line[], line: number): Shot | null {
  let k = 0;
  for (let i = 0; i <= Math.min(line, lines.length - 1); i++) if (lines[i]?.shot !== undefined) k = lines[i]!.shot!;
  return scene.shots[Math.min(k, scene.shots.length - 1)] ?? scene.shots[0] ?? null;
}

// ------------------------------------------------------------ the sound --

/** One looping bed per place, cross-faded; silent until asked for. */
export function useAmbience(id: AmbienceId | undefined, on: boolean) {
  const els = useRef(new Map<AmbienceId, HTMLAudioElement>());
  useEffect(() => {
    if (on && id && !els.current.has(id)) {
      const a = new Audio(AMBIENCE[id].src);
      a.loop = true;
      a.volume = 0;
      a.preload = "auto";
      els.current.set(id, a);
    }
    const timers: number[] = [];
    for (const [key, a] of els.current) {
      const target = on && key === id ? AMBIENCE[key].volume : 0;
      if (target > 0 && a.paused) void a.play().catch(() => undefined);
      const from = a.volume;
      const steps = 24;
      let i = 0;
      const tick = window.setInterval(() => {
        i++;
        a.volume = Math.max(0, Math.min(1, from + ((target - from) * i) / steps));
        if (i >= steps) {
          window.clearInterval(tick);
          if (target === 0) a.pause();
        }
      }, 60);
      timers.push(tick);
    }
    const hide = () => {
      for (const a of els.current.values()) if (document.hidden) a.pause();
        else if (on && id && els.current.get(id) === a) void a.play().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      timers.forEach((x) => window.clearInterval(x));
      document.removeEventListener("visibilitychange", hide);
    };
  }, [id, on]);
  useEffect(() => {
    const m = els.current;
    return () => {
      for (const a of m.values()) a.pause();
      m.clear();
    };
  }, []);
}

// ---------------------------------------------------------------- start --

function StartCard({ story }: { story: Story }) {
  const t = useT();
  const { locale } = useLocale();
  const begin = (sound: boolean) => useStory.getState().set({ started: true, sound });
  return (
    <motion.div className="absolute inset-0 z-50 grid place-items-center bg-night/55 px-5" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.9 } }}>
      <motion.div className="max-w-xl text-center" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}>
        <Orb size={64} className="mx-auto" />
        <p className="mt-7 font-mono text-[11px] uppercase tracking-[.2em] text-gold">{story.source === "prologue" ? "Niyvaru · Rihla" : t.story.plan}</p>
        <h1 className="mt-4 font-display text-[clamp(2.4rem,6vw,4.4rem)] leading-[1] tracking-[-0.03em]">{say(story.title, locale)}</h1>
        <p className="mt-5 text-[15px] text-white/65">{t.story.startNote}</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <button autoFocus onClick={() => begin(true)} className="rounded-full bg-paper px-6 py-3 text-[15px] font-medium text-ink transition hover:bg-white">
            ♪ {t.story.start}
          </button>
          <button onClick={() => begin(false)} className="rounded-full border border-white/25 px-6 py-3 text-[15px] font-medium text-white transition hover:border-gold hover:text-gold">
            {t.story.startQuiet}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ---------------------------------------------------------------- title --

function TitleCard({ scene }: { scene: Scene }) {
  const { locale } = useLocale();
  return (
    <div className="pointer-events-none absolute left-0 top-[128px] z-10 max-w-[min(42rem,calc(100vw-2rem))] px-5 md:left-6 md:top-[140px] md:px-0">
      <AnimatePresence mode="wait">
        <motion.div key={scene.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
          {scene.kicker && <p className="font-mono text-[10.5px] uppercase tracking-[.2em] text-gold [text-shadow:0_1px_12px_rgba(0,0,0,.8)]">{say(scene.kicker, locale)}</p>}
          {scene.title && <h2 className="mt-2 font-display text-[clamp(2rem,4.6vw,3.8rem)] leading-[1.02] tracking-[-0.03em] [text-shadow:0_2px_30px_rgba(0,0,0,.65)]">{say(scene.title, locale)}</h2>}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ HUD --

function Hud({ profile, onPlan, onExit }: { profile: ExploreProfile; onPlan: () => void; onExit?: () => void }) {
  const t = useT();
  const router = useRouter();
  const s = useStory(useShallow((x) => ({ sound: x.sound, voice: x.voice, auto: x.auto, ledger: x.ledger, story: x.story, scene: x.scene, draft: x.draft })));
  const set = useStory.getState().set;
  const [more, setMore] = useState(false);
  const idx = s.story ? s.story.scenes.findIndex((x) => x.id === s.scene) : -1;
  const total = s.story?.scenes.length ?? 0;
  const full = () => {
    // The 3D map opens on the place being told, when there is one.
    const cur = useStory.getState().sceneOf(s.scene);
    const place = cur?.place && subject(profile, cur.place);
    saveMode("full");
    router.push(exploreHref("full", place ? (place.hotel ? { hotel: place.hotel.name } : { place: place.id }) : undefined));
  };
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[80px] z-30 flex flex-wrap items-start justify-between gap-2 px-3 md:px-6">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/12 bg-night/80 py-1 pl-1 pr-1 sm:pr-3">
        <div className="flex rounded-full p-0.5" role="radiogroup" aria-label={t.explore.mode.label} title={t.explore.mode.hint}>
          <span role="radio" aria-checked className="rounded-full bg-gold px-2.5 py-1 text-xs font-medium text-night">{t.explore.mode.lite}</span>
          <button role="radio" aria-checked={false} onClick={full} className="rounded-full px-2.5 py-1 text-xs font-medium text-white/75 hover:text-white">{t.explore.mode.full}</button>
        </div>
        {idx >= 0 && <span className="hidden font-mono text-[10.5px] text-white/50 tnum sm:inline">{String(idx + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}</span>}
      </div>
      <div className="pointer-events-auto relative flex items-center justify-end gap-1.5">
        {onExit && (
          <button onClick={() => { stopSpeaking(); onExit(); }} className="rounded-full border border-gold/60 bg-night/80 px-3 py-1.5 text-xs font-medium text-white hover:bg-gold hover:text-night">
            ✕ {t.world.freeRoam}
          </button>
        )}
        <Toggle on={s.sound} label={t.story.sound} onClick={() => set({ sound: !s.sound })} />
        <button onClick={onPlan} className="rounded-full border border-gold/50 bg-night/80 px-3 py-1.5 text-xs font-medium text-white lg:hidden">{t.story.plan}</button>
        {/* The rest: in a row on wide screens, behind "⋯" on phones. */}
        <div className="hidden items-center gap-1.5 lg:flex">
          <Toggle on={s.voice} label={t.story.voice} onClick={() => { if (s.voice) stopSpeaking(); set({ voice: !s.voice }); }} />
          <Toggle on={s.auto} label={t.story.auto} onClick={() => set({ auto: !s.auto })} />
          <Toggle on={s.ledger} label={t.story.plan} onClick={() => set({ ledger: !s.ledger })} />
          <Toggle on={false} label={t.story.credits} onClick={() => set({ credits: true })} />
        </div>
        <button onClick={() => setMore(!more)} aria-expanded={more} aria-label="…" className="grid h-8 w-8 place-items-center rounded-full border border-white/12 bg-night/80 text-white/80 lg:hidden">⋯</button>
        {more && (
          <div className="absolute right-0 top-10 flex w-44 flex-col gap-1.5 rounded-2xl border border-white/12 bg-night p-2 lg:hidden">
            <Toggle on={s.voice} label={t.story.voice} onClick={() => { if (s.voice) stopSpeaking(); set({ voice: !s.voice }); }} />
            <Toggle on={s.auto} label={t.story.auto} onClick={() => set({ auto: !s.auto })} />
            <Toggle on={false} label={t.story.credits} onClick={() => { setMore(false); set({ credits: true }); }} />
          </div>
        )}
      </div>
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${on ? "border-gold/60 bg-[#2a2418] text-white" : "border-white/12 bg-night/80 text-white/65 hover:text-white"}`}>
      {label}
    </button>
  );
}

// -------------------------------------------------------------- caption --

function Caption({ shot }: { shot: Shot }) {
  const t = useT();
  let text = "";
  let href: string | undefined;
  let note = "";
  if ("still" in shot) {
    const c = STILLS[shot.still];
    text = `${t.story.photo}: ${c.author} · ${c.license}`;
    href = c.page;
    if (shot.standIn) note = t.story.standIn;
  } else if ("footage" in shot) {
    const f = FOOTAGE[shot.footage];
    text = `${t.story.footage}: ${f.author} · ${f.license}`;
    href = f.page;
  } else {
    text = shot.author ? `${t.story.photo}: ${shot.author}${shot.license ? ` · ${shot.license}` : ""}` : "";
    href = shot.page;
    if (shot.illustration) note = t.story.illustration;
  }
  return (
    <p className="mb-2 flex flex-wrap items-center gap-x-2 px-1 text-[10.5px] text-white/50 [text-shadow:0_1px_8px_rgba(0,0,0,.9)]">
      {note && <span className="rounded-full border border-gold/40 px-2 py-px text-gold">{note}</span>}
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-white">
          {text} ↗
        </a>
      ) : (
        <span>{text}</span>
      )}
    </p>
  );
}

// ------------------------------------------------------------- dialogue --

function useTypewriter(text: string, key: string) {
  const [n, setN] = useState(0);
  const reduce = useRef(false);
  useEffect(() => {
    reduce.current = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  }, []);
  useEffect(() => {
    if (reduce.current) {
      setN(text.length);
      return;
    }
    setN(0);
    const id = window.setInterval(() => {
      setN((x) => {
        if (x >= text.length) {
          window.clearInterval(id);
          return x;
        }
        return Math.min(text.length, x + 2);
      });
    }, 22);
    return () => window.clearInterval(id);
  }, [text, key]);
  return { shown: text.slice(0, n), done: n >= text.length, finish: () => setN(text.length) };
}

function Dialogue({ profile, scene, lines }: { profile: ExploreProfile; scene: Scene; lines: Line[] }) {
  const t = useT();
  const { locale } = useLocale();
  const { line, voice, auto, started, draft, returnTo, extra } = useStory(useShallow((s) => ({ line: s.line, voice: s.voice, auto: s.auto, started: s.started, draft: s.draft, returnTo: s.returnTo, extra: s.extra })));
  const store = useStory.getState();
  const cur = lines[Math.min(line, lines.length - 1)];
  const text = cur ? say(cur.text, locale) : "";
  const { shown, done, finish } = useTypewriter(started ? text : "", `${scene.id}:${line}`);
  const last = line >= lines.length - 1;
  const waiting = last && done && (!!scene.choices?.length || !!scene.hotels || !!scene.end);
  const detour = !!returnTo && extra.some((x) => x.id === scene.id);
  const facts = useMemo(() => sceneFacts(scene, profile, locale), [scene, profile, locale]);
  const wishable = scene.place && !scene.place.startsWith("hjz-") && !!subject(profile, scene.place);
  const wished = !!scene.place && draft.wishes.includes(scene.place);

  const advance = useCallback(() => {
    const s = useStory.getState();
    if (!s.started) return;
    if (!done) return finish();
    if (!last) return s.set({ line: s.line + 1 });
    if (waiting) return;
    const next = s.nextScene();
    if (next) s.go(next);
    else if (s.returnTo) s.leaveDetour();
  }, [done, finish, last, waiting]);

  // Rihla's voice reads each line; autoplay waits for it (and for reading).
  const spoken = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!started || !text) return;
    spoken.current = voice ? speak(text, locale) : Promise.resolve();
  }, [text, voice, started, locale]);
  useEffect(() => {
    if (!auto || !done || waiting || !started) return;
    let gone = false;
    const wait = new Promise<void>((r) => window.setTimeout(r, Math.max(2600, text.length * 42)));
    void Promise.all([wait, spoken.current]).then(() => !gone && advance());
    return () => {
      gone = true;
    };
  }, [auto, done, waiting, started, text, advance]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === " " || e.key === "ArrowRight" || (e.key === "Enter" && tag !== "BUTTON" && tag !== "A")) {
        e.preventDefault();
        advance();
      } else if (e.key === "ArrowLeft") useStory.getState().back();
      else if (e.key === "Escape") useStory.getState().set({ walk: null, credits: false, ask: { ...useStory.getState().ask, card: null, say: "" } });
      else if (/^[1-4]$/.test(e.key) && waiting && scene.choices) {
        const c = scene.choices[Number(e.key) - 1];
        if (c) store.choose(c.set, c.go);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [advance, waiting, scene, store]);

  if (scene.end && last && done) return <EndCard profile={profile} />;

  return (
    <div className="relative">
      {/* Tap anywhere on the picture to continue. */}
      <button aria-label={t.story.next} onClick={advance} className="fixed inset-0 -z-10 cursor-default" tabIndex={-1} />
      <AnimatePresence>
        {waiting && scene.choices && (
          <motion.div className="mb-3 grid gap-2 sm:grid-cols-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {scene.choices.map((c, i) => (
              <motion.button
                key={c.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                onClick={() => store.choose(c.set, c.go)}
                className="story-box group rounded-2xl px-5 py-4 text-left transition hover:border-gold"
              >
                <span className="flex items-baseline gap-3">
                  <span className="font-mono text-[10px] text-gold/70">{i + 1}</span>
                  <span className="font-display text-[22px] leading-tight tracking-[-0.02em] group-hover:text-gold">{say(c.label, locale)}</span>
                </span>
                {c.hint && <span className="mt-1 block pl-6 text-[13px] text-white/55">{say(c.hint, locale)}</span>}
              </motion.button>
            ))}
          </motion.div>
        )}
        {waiting && scene.hotels && <HotelPick profile={profile} city={scene.hotels} />}
      </AnimatePresence>

      <div className="story-box rounded-[22px] px-5 pb-3 pt-4 md:px-7 md:pt-5">
        {facts.length > 0 && line === 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {facts.map((f, i) => (
              <span key={i} className="inline-flex items-baseline gap-1.5 rounded-full border border-white/12 px-2.5 py-1 text-[12px]" title={f.note ? say(f.note, locale) : undefined}>
                {say(f.label, locale) && <span className="text-white/55">{say(f.label, locale)}</span>}
                {f.value && <b className="font-medium text-white tnum">{f.value}</b>}
                {f.note && f.value && <span className="text-[10.5px] text-white/40">· {say(f.note, locale)}</span>}
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          {cur?.who === "you" ? (
            <span className="font-mono text-[10.5px] uppercase tracking-[.18em] text-white/55">{t.story.you}</span>
          ) : (
            <>
              <Orb size={20} mode={!done ? "thinking" : "idle"} />
              <span className="font-mono text-[10.5px] uppercase tracking-[.18em] text-gold">{t.story.rihla}</span>
            </>
          )}
        </div>
        <p className={`mt-2 min-h-[3.4em] text-[16.5px] leading-[1.65] md:text-[18px] ${cur?.who === "you" ? "font-display italic text-white/90" : "text-white/95"}`} aria-live="polite">
          {shown}
          {!done && <span className="story-caret">▍</span>}
        </p>
        {last && done && scene.also && scene.also.length > 0 && (
          <div className="mt-2 rounded-xl bg-white/5 px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-[.14em] text-white/45">{t.story.alsoToday}</p>
            <p className="mt-1 text-[13px] text-white/70">{scene.also.join(" · ")}</p>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <button onClick={() => store.back()} className="grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label={t.story.back}>
            ←
          </button>
          <div className="flex gap-1" aria-hidden>
            {lines.map((_, i) => (
              <span key={i} className={`h-1 rounded-full transition-all ${i === line ? "w-5 bg-gold" : i < line ? "w-1.5 bg-white/50" : "w-1.5 bg-white/15"}`} />
            ))}
          </div>
          {wishable && (
            <button onClick={() => store.wish(scene.place!)} className={`ml-1 rounded-full border px-2.5 py-1 text-[11.5px] transition ${wished ? "border-gold bg-gold text-night" : "border-white/20 text-white/75 hover:border-gold hover:text-white"}`}>
              {wished ? `♥ ${t.story.wished}` : `♡ ${t.story.wish}`}
            </button>
          )}
          {scene.walk && (
            <button onClick={() => store.set({ walk: scene.walk! })} className="rounded-full border border-white/20 px-2.5 py-1 text-[11.5px] text-white/75 transition hover:border-gold hover:text-white">
              ▶ {t.story.watchWalk}
            </button>
          )}
          <span className="flex-1" />
          {detour && (
            <button onClick={() => store.leaveDetour()} className="rounded-full border border-white/20 px-3 py-1.5 text-xs text-white/80 hover:border-gold hover:text-white">
              {t.story.askBack}
            </button>
          )}
          {waiting && scene.hotels ? (
            <button onClick={() => store.choose(undefined)} className="rounded-full px-3 py-1.5 text-xs text-white/55 hover:text-white">
              {t.story.next} ›
            </button>
          ) : (
            !waiting && (
              <button onClick={advance} className="rounded-full bg-paper px-4 py-1.5 text-sm font-medium text-ink transition hover:bg-white">
                {t.story.next} →
              </button>
            )
          )}
        </div>
        <AskBar profile={profile} scene={scene} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- hotels --

function HotelPick({ profile, city }: { profile: ExploreProfile; city: "MAK" | "MED" }) {
  const t = useT();
  const bands = useMemo(() => hotelBands(profile, city), [profile, city]);
  const chosen = useStory((s) => s.draft.hotels[city]?.band);
  return (
    <motion.div className="mb-3 grid gap-2 sm:grid-cols-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      {bands.map((b, i) => (
        <motion.button
          key={b.band}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.08 }}
          disabled={!b.count}
          onClick={() => useStory.getState().choose({ hotel: { city, band: b.band, name: b.sample?.name, walk_m: b.sample?.walk_m } })}
          className={`story-box group rounded-2xl px-4 py-3.5 text-left transition hover:border-gold disabled:opacity-40 ${chosen === b.band ? "border-gold" : ""}`}
        >
          <span className="font-mono text-[10px] uppercase tracking-[.14em] text-gold">{t.story.bandRange[b.band]}</span>
          <span className="mt-1 block font-display text-[21px] leading-tight tracking-[-0.02em] group-hover:text-gold">{t.story.bands[b.band]}</span>
          <span className="mt-1 block text-[12px] text-white/50">{t.story.hotelsIn(b.count)}</span>
          {b.sample && (
            <span className="mt-2 block border-t border-white/10 pt-2 text-[12.5px] leading-snug text-white/80">
              <span className="text-white/45">{t.story.example}: </span>
              {b.sample.name}
              <span className="block text-[11.5px] text-white/50">
                {b.sample.stars ? `${t.story.starsN(b.sample.stars)} · ` : ""}
                {t.story.walkMin(walkMinutes(b.sample.walk_m))}
                {b.sample.estimated ? ` (${t.story.estimateNote})` : ""}
              </span>
            </span>
          )}
        </motion.button>
      ))}
      <p className="px-1 text-[11px] text-white/45 sm:col-span-3">{t.story.priceLater}</p>
    </motion.div>
  );
}

// ------------------------------------------------------------------ ask --

/** A question to Rihla: read by rules into one command, resolved by the
 * API's code (no model), and shown as a detour or a card. */
function AskBar({ profile, scene }: { profile: ExploreProfile; scene: Scene }) {
  const t = useT();
  const { locale } = useLocale();
  const [text, setText] = useState("");
  const busy = useStory((s) => s.ask.busy);
  const send = async () => {
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    const s = useStory.getState();
    s.set({ ask: { busy: true, say: "", card: null, suggestions: [] } });
    const cmd = readAsk(q, profile, { city: scene.city, focus: scene.place });
    if (cmd.op === "tour" && cmd.tour) {
      const tour = profile.tours.find((x) => x.id === cmd.tour);
      if (tour) {
        s.load(tourStory(tour, profile, locale), s.draft);
        s.set({ ask: { busy: false, say: "", card: null, suggestions: [] } });
        return;
      }
    }
    try {
      const r = await api.exploreResolve([cmd], locale === "id" ? "id" : "en");
      const a = r.actions.find((x) => !["city", "highlight", "clear", "time"].includes(x.type));
      const sayText = r.say || "";
      if (a?.type === "fly" && a.target) {
        const scn = askScene(profile, a.target, sayText, locale);
        if (scn) {
          s.set({ ask: { busy: false, say: "", card: null, suggestions: r.suggestions } });
          s.detour(scn);
          return;
        }
      }
      if (a?.type === "walk") s.set({ walk: "uhud-walk" });
      s.set({ ask: { busy: false, say: sayText || t.story.askError, card: a && ["route", "hotels", "pois", "radius"].includes(a.type) ? a : null, suggestions: r.suggestions } });
    } catch {
      s.set({ ask: { busy: false, say: t.story.askError, card: null, suggestions: [] } });
    }
  };
  return (
    <form
      className="mt-2 flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={300}
        placeholder={t.story.ask}
        aria-label={t.story.ask}
        className="min-w-0 flex-1 rounded-full border border-white/10 bg-white/[.04] px-4 py-2 text-[13.5px] text-white placeholder:text-white/35 focus:border-gold/60 focus:outline-none"
      />
      <button type="submit" disabled={busy || !text.trim()} className="rounded-full border border-gold/50 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-gold hover:text-night disabled:opacity-40">
        {busy ? "…" : t.story.askSend}
      </button>
    </form>
  );
}

/** A place Rihla was asked about, as a scene of its own. */
function askScene(profile: ExploreProfile, id: string, sayText: string, locale: string): Scene | null {
  const st = placeStory(id, profile, locale);
  const first = st?.scenes[0];
  if (!first) return null;
  return { ...first, id: `ask-${id}`, next: undefined, lines: [...(sayText ? [{ who: "rihla" as const, text: sayText }] : []), ...first.lines] };
}

function AskCard({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const ask = useStory((s) => s.ask);
  const close = () => useStory.getState().set({ ask: { busy: false, say: "", card: null, suggestions: [] } });
  if (!ask.say && !ask.card) return null;
  const a = ask.card;
  const open = (id: string) => {
    const scn = askScene(profile, id, "", locale);
    if (scn) useStory.getState().detour(scn);
  };
  const L = (x: { en: string; id: string } | undefined) => (x ? (locale === "id" ? x.id : x.en) : "");
  return (
    <motion.div className="story-panel relative mb-2 max-h-[34vh] overflow-y-auto rounded-2xl p-4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <button onClick={close} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white" aria-label={t.close}>
        ✕
      </button>
      <div className="flex items-start gap-2 pr-7">
        <Orb size={18} />
        <p className="text-[14px] leading-relaxed text-white/90">{ask.say}</p>
      </div>
      {a?.type === "route" && a.from && a.to && <RouteFacts a={a} locale={locale} />}
      {(a?.type === "hotels" || a?.type === "pois") && (
        <ul className="mt-2 space-y-1">
          {(a.ids ?? []).slice(0, 8).map((id) => {
            const h = profile.hotels.find((x) => x.id === id);
            const p = profile.pois.find((x) => x.id === id);
            return (
              <li key={id}>
                <button onClick={() => open(id)} className="w-full rounded-xl px-2 py-1.5 text-left hover:bg-white/10">
                  <span className="block truncate text-[13.5px] font-medium">{h?.name ?? p?.name.en ?? p?.name.ar ?? id}</span>
                  <span className="block truncate text-[11.5px] text-white/55">
                    {h ? `${h.stars ? `${h.stars}★ · ` : ""}${t.story.walkMin(walkMinutes(h.walk_m))}` : p?.food ? `${L(p.food)}${p.price ? ` · SAR ${p.price[0]}–${p.price[1]} (${t.story.estimateNote})` : ""}` : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {a?.type === "radius" && (
        <ul className="mt-2 space-y-1">
          {(a.inside ?? []).slice(0, 10).map((n) => (
            <li key={n.id}>
              <button onClick={() => open(n.id)} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1 text-left text-[13px] hover:bg-white/10">
                <span className="truncate">{n.name}</span>
                <span className="shrink-0 text-white/50">{fmtDistance(n.distance_m, locale)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

function RouteFacts({ a, locale }: { a: ExploreAction; locale: string }) {
  const t = useT();
  return (
    <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-1 border-t border-white/10 pt-3">
      <p className="w-full text-[12px] text-white/60">
        {a.from!.name} <span className="text-gold">→</span> {a.to!.name} · {t.explore.modes[a.mode ?? "walk"]}
      </p>
      <p className="font-display text-[30px] leading-none tracking-[-0.02em]">{fmtDistance(a.distance_m ?? 0, locale)}</p>
      {a.minutes ? <p className="text-[15px] font-medium">{fmtMinutes(a.minutes, locale)}</p> : null}
      {a.slow_minutes ? <p className="text-[12px] text-white/55">{t.explore.slow(a.slow_minutes)}</p> : null}
      {a.note && <p className="w-full text-[12px] text-white/55">{a.note}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ end --

export function EndCard({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const launch = useLaunchKora();
  const launching = useOrb((x) => x.launching);
  const { draft, story } = useStory(useShallow((s) => ({ draft: s.draft, story: s.story })));
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: 3_600_000 });
  const [copied, setCopied] = useState(false);
  const s = t.lux.sentence;
  const origins = (meta.data?.origins ?? []).map((o) => o.label);
  const originList = origins.length ? origins : s.fallbackOrigins;
  const name = (id: string) => {
    const p = profile.places.find((x) => x.id === id);
    if (p) return locale === "id" ? p.name.id : p.name.en;
    return profile.hotels.find((h) => h.id === id)?.name ?? profile.pois.find((x) => x.id === id)?.name.en ?? "";
  };
  const prompt = draftPrompt(draft, locale, name, story?.prompt);
  const patch = useStory.getState().patch;
  // A plan arrives from its page (a journey or the planner): offer the way back.
  const canGoBack = typeof window !== "undefined" && window.history.length > 1;
  const share = async () => {
    const u = new URL(window.location.href);
    u.searchParams.set("draft", encodeDraft(draft));
    try {
      await navigator.clipboard.writeText(u.toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      /* clipboard refused: nothing to do */
    }
  };
  const sel = "rounded-full border border-white/15 bg-night px-3 py-2 text-[13.5px] text-white focus:border-gold focus:outline-none";
  return (
    <motion.div className="story-box rounded-[24px] p-5 md:p-7" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
      <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[.18em] text-gold">
        <Orb size={20} mode={launching ? "thinking" : "done"} />
        {t.story.plan}
      </p>
      <blockquote className="mt-4 max-h-[28vh] overflow-y-auto border-l border-gold/50 pl-4 font-display text-[19px] italic leading-[1.5] text-white/90 md:text-[21px]">“{prompt}”</blockquote>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-[11px] uppercase tracking-[.12em] text-white/50">
          {t.story.endFrom}
          <select className={sel} value={draft.origin ?? ""} onChange={(e) => patch({ origin: e.target.value || null })}>
            <option value="">—</option>
            {originList.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] uppercase tracking-[.12em] text-white/50">
          {t.story.endWhen}
          <select className={sel} value={draft.when ?? ""} onChange={(e) => patch({ when: e.target.value || null })}>
            <option value="">—</option>
            {s.when.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] uppercase tracking-[.12em] text-white/50">
          {t.story.endParty}
          <select className={sel} value={draft.party ?? ""} onChange={(e) => patch({ party: (e.target.value || null) as never })}>
            <option value="">—</option>
            {(["solo", "couple", "family", "parents"] as const).map((p) => (
              <option key={p} value={p}>{partyName(p, locale)}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] uppercase tracking-[.12em] text-white/50">
          {t.story.endNights}
          <select
            className={sel}
            value={draft.nightsMak + draft.nightsMed ? `${draft.nightsMak}+${draft.nightsMed}` : ""}
            onChange={(e) => {
              const [a, b] = e.target.value.split("+").map(Number);
              patch({ nightsMak: a || 0, nightsMed: b || 0 });
            }}
          >
            <option value="">—</option>
            {[[3, 2], [4, 3], [6, 4], [8, 6], [10, 4]].map(([a, b]) => (
              <option key={`${a}+${b}`} value={`${a}+${b}`}>{t.story.nights(a!, b!)}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button onClick={() => launch(prompt)} disabled={launching} className="rounded-full bg-paper px-6 py-3 text-[15px] font-medium text-ink transition hover:bg-white disabled:opacity-60">
          {launching ? t.story.launching : t.story.launch} →
        </button>
        {story?.source === "plan" && canGoBack && (
          <button onClick={() => router.back()} className="rounded-full border border-white/20 px-4 py-3 text-sm text-white/85 hover:border-gold hover:text-white">
            {t.story.backToPlan}
          </button>
        )}
        <button onClick={share} className="rounded-full px-3 py-2 text-[13px] text-white/60 hover:text-white">
          {copied ? `✓ ${t.story.copied}` : t.story.share}
        </button>
        <button
          onClick={() => {
            const st = useStory.getState();
            st.set({ scene: st.story?.scenes[0]?.id ?? "", line: 0, trail: [], extra: [], returnTo: null });
          }}
          className="rounded-full px-3 py-2 text-[13px] text-white/60 hover:text-white"
        >
          {t.story.restart}
        </button>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------- the walks --

export function WalkModal({ id, onClose }: { id: keyof typeof FOOTAGE; onClose: () => void }) {
  const t = useT();
  const f = FOOTAGE[id];
  useEffect(() => {
    // The walk has its own sound: quiet the story while it plays.
    const s = useStory.getState();
    const was = s.sound;
    s.set({ sound: false });
    stopSpeaking();
    return () => useStory.getState().set({ sound: was });
  }, []);
  const src =
    f.kind === "youtube"
      ? `https://www.youtube-nocookie.com/embed/${f.yt}?start=${f.start ?? 0}&autoplay=1&rel=0&modestbranding=1&playsinline=1`
      : undefined;
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-3 md:p-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose}>
      <div className="w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
          {src ? (
            <iframe src={src} title={f.title} className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          ) : (
            <video className="absolute inset-0 h-full w-full" controls autoPlay playsInline poster={f.poster}>
              {f.webm && <source src={f.webm} type="video/webm" />}
            </video>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-white/60">
          <a href={f.page} target="_blank" rel="noopener noreferrer" className="hover:text-white">
            {f.title} · {f.author} · {f.license} ↗
          </a>
          <span>{t.story.watchNote}</span>
          <button onClick={onClose} className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/20">
            {t.story.closeVideo}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// -------------------------------------------------------------- credits --

function Credits({ profile }: { profile: ExploreProfile }) {
  const t = useT();
  const { locale } = useLocale();
  const story = useStory((s) => s.story);
  const close = () => useStory.getState().set({ credits: false });
  const stills = new Set<keyof typeof STILLS>();
  const footage = new Set<keyof typeof FOOTAGE>();
  for (const sc of story?.scenes ?? []) {
    for (const sh of sc.shots) {
      if ("still" in sh) stills.add(sh.still);
      else if ("footage" in sh) footage.add(sh.footage);
    }
    if (sc.walk) footage.add(sc.walk);
  }
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={close}>
      <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-[20px] border border-white/15 bg-night p-6 text-[13px] leading-relaxed text-white/75" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-[26px] tracking-[-0.02em] text-white">{t.story.credits}</h2>
        <p className="mt-2 text-white/55">{t.explore.mapCredit}</p>
        <ul className="mt-4 space-y-1.5">
          {[...stills].map((id) => {
            const c = STILLS[id];
            return (
              <li key={id}>
                <a href={c.page} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                  {t.story.photo}: {c.author} · {c.license} ↗
                </a>
              </li>
            );
          })}
          {[...footage].map((id) => {
            const f = FOOTAGE[id];
            return (
              <li key={id}>
                <a href={f.page} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                  {t.story.footage}: “{f.title}” · {f.author} · {f.license} ↗
                </a>
              </li>
            );
          })}
        </ul>
        {profile.cities.filter((c) => c.ambient).map((c) => (
          <p key={c.id} className="mt-3">{locale === "id" ? c.ambient_credit.id : c.ambient_credit.en}</p>
        ))}
        <p className="mt-3">{t.explore.osmCredit}</p>
        <p className="mt-3 text-white/50">Wikimedia Commons: {locale === "id" ? "foto diperkecil dan dikompres ulang (WebP); rekaman diputar dari transcode Commons." : "photos resized and re-encoded (WebP); footage plays from Commons' own transcodes."}</p>
        <button onClick={close} className="mt-5 rounded-full bg-white/10 px-4 py-2 font-medium text-white hover:bg-white/20">
          {t.close}
        </button>
      </div>
    </motion.div>
  );
}
