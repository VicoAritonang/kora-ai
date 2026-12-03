"use client";
// The journey page as a guided film. One scene fills the screen at a time:
// the plan (a mashrabiya around it), the flight, the hotels on the city map, the
// days on the map, the packages played on the map. Between scenes the
// lattice doors close and part. While Rihla plans the first time, the film moves
// on by itself as each part arrives, until the traveller takes the wheel.
//
// Two models share the work (docs/explore/HALAMAN_TRIP.md):
//   JEV (system 1) reads each line typed into Rihla's bar in a fraction of a
//   second and moves the film to where it belongs; a line that only asks to
//   see something ("restaurants near my hotel") stops there.
//   gpt-4o-mini (system 2) plans: it runs only when something must change
//   or be answered, and its words are the subtitles of each scene.
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useLocale } from "@/i18n";
import { api, type Workspace } from "@/lib/api/client";
import { useWorkspace } from "@/lib/workspace/store";
import { Orb } from "@/features/orb/Orb";
import { say, type City } from "@/features/lite/pack";
import { useConversation } from "@/features/workspace/ConversationContext";
import { Brief } from "../Brief";
import { simHref } from "../parse";
import { Mashrabiya } from "./Mashrabiya";
import { S } from "./copy";
import { FlightScene } from "./FlightScene";
import { captions, planContext } from "./model";
import { PackagesScene } from "./PackagesScene";
import { PlanScene } from "./PlanScene";
import { StaysScene } from "./StaysScene";
import { CLOSE_MS, SCENES, useStage, type Focus, type Scene } from "./store";

const NEXT: Record<Scene, Scene | null> = { brief: "flights", flights: "stays", stays: "plan", plan: "packages", packages: null };

export function Cinema({ onMissing }: { onMissing: () => void }) {
  const { conversationId } = useConversation();
  const msgs = useQuery({ queryKey: ["messages", conversationId], queryFn: () => api.messages(conversationId) });
  const { ws, status, live, narration } = useWorkspace(useShallow((s) => ({ ws: s.ws, status: s.status, live: s.live, narration: s.narration })));
  const { scene, sky, go, reset, held, set } = useStage(useShallow((s) => ({ scene: s.scene, sky: s.sky, go: s.go, reset: s.reset, held: s.held, set: s.set })));
  const running = live && status === "running";
  const fresh = !!msgs.data && msgs.data.items.length === 0 && !running;
  const [diving, setDiving] = useState(false);
  // The film plays itself while the first plan is made in this visit.
  const [guided, setGuided] = useState(false);

  // The first scene: the plan for a new journey, the flight for one made.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !msgs.data) return;
    started.current = true;
    reset(msgs.data.items.length === 0 ? "brief" : "flights");
  }, [msgs.data, reset]);
  useEffect(() => {
    if (msgs.isError) onMissing();
  }, [msgs.isError, onMissing]);

  const move = (to: Scene, o?: Parameters<typeof go>[1]) => {
    if (scene === "flights" && to !== "flights") {
      // From the air: dive into Jeddah, then the doors.
      setDiving(true);
      setTimeout(() => go(to, o), 650);
      setTimeout(() => setDiving(false), 650 + CLOSE_MS + 200);
    } else go(to, o);
  };

  // Rihla's subtitles.
  const lastAssistant = useMemo(() => [...(msgs.data?.items ?? [])].reverse().find((m) => m.role === "assistant")?.content ?? "", [msgs.data]);
  const caps = useMemo(() => captions(live && narration ? narration : lastAssistant), [live, narration, lastAssistant]);

  // The guided film: each scene moves on when the next one has something.
  const ready: Record<Scene, boolean> = {
    brief: true,
    flights: (ws?.flights.items.length ?? 0) > 0,
    stays: (ws?.stays.items.length ?? 0) > 0,
    plan: (ws?.itinerary.length ?? 0) > 0,
    packages: (ws?.packages.length ?? 0) > 0,
  };
  const wait: Partial<Record<Scene, number>> = { flights: 9, stays: 18, plan: Math.max(16, (ws?.itinerary.length ?? 0) * 7.5 + 2) };
  const next = NEXT[scene];
  const autoIn = guided && !held && next && next !== "brief" && ready[scene] && ready[next] ? wait[scene] : undefined;
  useEffect(() => {
    if (!autoIn || !next) return;
    const t = setTimeout(() => move(next), autoIn * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoIn, next, scene]);
  useEffect(() => {
    if (scene === "packages") setGuided(false);
  }, [scene]);

  if (!msgs.data || !started.current) return <main className="fixed inset-0 bg-[#0c0c0e]" />;

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#0c0c0e] text-white" onPointerDownCapture={(e) => (e.target as HTMLElement).closest("[data-scene]") && scene !== "brief" && !held && set({ held: true })}>
      <AnimatePresence mode="popLayout">
        <motion.div key={scene} data-scene className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
          {scene === "brief" && (
            <Brief
              ws={ws}
              fresh={fresh}
              onSent={() => {
                setGuided(true);
                go("flights");
              }}
              onReady={() => go("flights")}
            />
          )}
          {scene === "flights" && <FlightScene ws={ws} searching={running} diving={diving} />}
          {scene === "stays" && <StaysScene ws={ws} searching={running} />}
          {scene === "plan" && <PlanScene ws={ws} caption={caps.plan} />}
          {scene === "packages" && <PackagesScene ws={ws} />}
        </motion.div>
      </AnimatePresence>

      {!(scene === "brief" && fresh) && <Rail ws={ws} running={running} onGo={(s) => (set({ held: true }), move(s))} />}
      <Mashrabiya sky={sky} />
      {!(scene === "brief") && <Bar ws={ws} caption={scene === "plan" ? undefined : (caps[scene] ?? (scene === "packages" ? caps.summary : undefined))} next={next} autoIn={autoIn} onNext={() => next && move(next)} onGo={move} />}
    </main>
  );
}

// -------------------------------------------------------------- rail --

function Rail({ ws, running, onGo }: { ws: Workspace | null; running: boolean; onGo: (s: Scene) => void }) {
  const { locale } = useLocale();
  const scene = useStage((s) => s.scene);
  const has: Record<Scene, boolean> = {
    brief: true,
    flights: (ws?.flights.items.length ?? 0) > 0,
    stays: (ws?.stays.items.length ?? 0) > 0,
    plan: (ws?.itinerary.length ?? 0) > 0,
    packages: (ws?.packages.length ?? 0) > 0,
  };
  return (
    <nav className="absolute inset-x-0 top-[4.6rem] z-30 flex justify-center px-3" aria-label="Journey">
      <ol className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/10 bg-night/80 p-1 backdrop-blur-xl [scrollbar-width:none]">
        {SCENES.map((s, i) => {
          const on = s === scene;
          return (
            <li key={s} className="shrink-0">
              <button onClick={() => onGo(s)} className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] transition ${on ? "bg-gold font-semibold text-night" : "text-white/70 hover:text-white"}`} aria-current={on ? "step" : undefined}>
                <span className={`font-mono text-[10px] ${on ? "text-night/60" : "text-white/35"}`}>{i + 1}</span>
                {say(S.scene[s], locale)}
                {!on && (has[s] ? <span className="h-1.5 w-1.5 rounded-full bg-gold" /> : running && s !== "brief" ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/50" /> : null)}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// --------------------------------------------------------- Rihla's bar --

function Bar({ ws, caption, next, autoIn, onNext, onGo }: { ws: Workspace | null; caption?: string; next: Scene | null; autoIn?: number; onNext: () => void; onGo: (s: Scene, o?: { city?: City; focus?: Focus; tier?: string | null; stay?: string | null }) => void }) {
  const { locale } = useLocale();
  const { conversationId, sendText, cancel, busy } = useConversation();
  const { live, status, tools, error } = useWorkspace(useShallow((s) => ({ live: s.live, status: s.status, tools: s.tools, error: s.error })));
  const { scene, cue, set } = useStage(useShallow((s) => ({ scene: s.scene, cue: s.cue, set: s.set })));
  const running = live && status === "running";
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const lastTool = [...tools].reverse().find((x) => !x.done)?.label;
  // A subtitle stays long enough to read, then leaves the picture.
  const [showCap, setShowCap] = useState(true);
  useEffect(() => {
    setShowCap(true);
    const t = setTimeout(() => setShowCap(false), 11000);
    return () => clearTimeout(t);
  }, [caption, scene]);

  useEffect(() => {
    if (!cue) return;
    const t = setTimeout(() => set({ cue: null }), 3500);
    return () => clearTimeout(t);
  }, [cue, set]);

  const send = async () => {
    const v = text.trim();
    if (!v || busy || reading) return;
    setReading(true);
    // System 1 first: where does this belong?
    const r = await api.intent(conversationId, { text: v, stage: scene, context: planContext(ws) }).catch(() => null);
    setReading(false);
    setText("");
    if (r) {
      const o: { city?: City; focus?: Focus; tier?: string | null } = {};
      if (r.city) o.city = r.city;
      if (r.focus !== "none") o.focus = r.focus;
      if (r.tier) o.tier = r.tier;
      // "hari ke-7" / "day 7": JEV says the scene, the number says the day.
      const day = v.match(/(?:hari(?: ke)?-?\s*|day\s*)(\d{1,2})/i);
      if (day && r.stage === "plan") useStage.getState().set({ day: Math.max(0, Number(day[1]) - 1) });
      onGo(r.stage, o);
      set({ held: true, cue: say(r.action === "look" ? S.opening(say(S.scene[r.stage], locale)) : S.changing(say(S.scene[r.stage], locale)), locale) });
      if (r.action === "look") return;
    }
    // System 2: the planner changes the plan or answers.
    sendText(v);
  };

  const simulate = scene === "packages" && ws ? simHref(ws, conversationId, useStage.getState().tier ?? undefined) : null;

  return (
    <div className="absolute inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 px-3 pb-[max(.9rem,env(safe-area-inset-bottom))]">
      {/* The subtitle. */}
      <AnimatePresence mode="wait">
        {(cue || (caption && !running && showCap)) && (
          <motion.p key={cue ?? caption} data-cap={!cue} className="max-w-[46rem] rounded-2xl data-[cap=true]:max-md:hidden bg-night/70 px-4 py-2 text-center text-[14.5px] leading-snug text-white/90 backdrop-blur [text-shadow:0_1px_8px_rgba(0,0,0,.6)]" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
            {cue ? <span className="text-gold">{cue}</span> : caption}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="flex w-full max-w-[56rem] items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-white/12 bg-night/92 p-1.5 pl-2 shadow-[0_30px_60px_-20px_rgba(0,0,0,.7)] backdrop-blur-xl">
          <Orb size={36} mode={running || reading ? "thinking" : "idle"} />
          {running ? (
            <p className="min-w-0 flex-1 truncate px-2 text-[14px] text-gold">{lastTool ?? say(S.working, locale)}…</p>
          ) : (
            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void send()} placeholder={say(S.ask, locale)} className="min-w-0 flex-1 bg-transparent px-2 text-[14.5px] outline-none placeholder:text-white/40" />
          )}
          {running ? (
            <button onClick={cancel} className="rounded-full border border-white/20 px-4 py-2 text-[13px] text-white/80 hover:border-white/50">
              {locale === "id" ? "Hentikan" : "Stop"}
            </button>
          ) : (
            <button onClick={() => void send()} disabled={!text.trim() || busy || reading} className="rounded-full bg-gold px-5 py-2 text-[13.5px] font-semibold text-night transition hover:bg-[#dcc394] disabled:opacity-40">
              {locale === "id" ? "Kirim" : "Send"}
            </button>
          )}
        </div>
        {next ? (
          <button onClick={onNext} className="relative hidden shrink-0 items-center gap-2 overflow-hidden rounded-full border border-gold/60 bg-night/92 px-5 py-3.5 text-[13.5px] font-medium text-white backdrop-blur-xl transition hover:bg-gold hover:text-night md:flex">
            {say(S.next[scene], locale)} →
            {autoIn && <motion.span key={`${scene}-${autoIn}`} className="absolute bottom-0 left-0 h-[2px] bg-gold" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: autoIn, ease: "linear" }} />}
          </button>
        ) : simulate ? (
          <Link href={simulate} className="hidden shrink-0 items-center gap-2 rounded-full bg-gold px-5 py-3.5 text-[13.5px] font-semibold text-night hover:bg-[#dcc394] md:flex">
            ▶ {say(S.next.packages, locale)}
          </Link>
        ) : null}
      </div>
      {error && status === "failed" && <p className="text-[12.5px] text-[#e8a597]">{error}</p>}
    </div>
  );
}
