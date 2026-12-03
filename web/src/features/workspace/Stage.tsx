"use client";
// The trip stage: a conversation's live plan told as chapters. Chapters appear
// as Rihla reaches them (state.patch), Rihla's focus actions (ui.action) scroll
// the page to a chapter, spotlight it and send a "comet" from the seal, and
// highlight actions make a package glow. Buttons send structured actions back.
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DestinationEstimate, FlightCard, ItineraryDay, StayCard, Suggestion, Workspace, WorkspacePackage } from "@/lib/api/client";
import { date, dayDate, money, rupiah } from "@/lib/format";
import { sceneFor } from "@/lib/journeys";
import { isSaudi, scenes } from "@/lib/market";
import { useWorkspace, type View } from "@/lib/workspace/store";
import { useT } from "@/i18n";
import { Arrow, Badge, Button, Switch, buttonClass } from "@/components/ui";
import { Backdrop } from "@/components/scene/Backdrop";
import type { SceneTime } from "@/components/scene/Scene";
import { Orb } from "@/features/orb/Orb";
import { PackageSheet } from "@/features/packages/PackageCards";
import { FlightTicket, StayTicket, TicketSkeleton } from "@/features/tickets/Tickets";
import { useConversation } from "./ConversationContext";
import { JourneyLine } from "./JourneyLine";
import { dayPlanHref, type Plan } from "@/features/explore/dayplan";

const feasTone = { fits: "ok", tight: "est", over_budget: "bad", unbounded: "neutral" } as const;
const ORDER: View[] = ["brief", "destinations", "flights", "stays", "itinerary", "packages"];

type Spot = { view: View; reason: string | null; key: number };
type Comet = { key: number; from: { x: number; y: number }; to: { x: number; y: number } };

function visibleChapters(w: Workspace, view: View): View[] {
  const hist = new Set(w.phase?.history ?? []);
  const seen = (p: string) => hist.has(p) || w.phase?.current === p;
  const on: Record<View, boolean> = {
    brief: true,
    destinations: w.destinations.length > 0,
    flights: w.flights.items.length > 0 || w.flights.status !== "idle" || seen("searching_flights"),
    stays: w.stays.items.length > 0 || w.stays.status !== "idle" || seen("searching_stays"),
    itinerary: w.itinerary.length > 0 || seen("planning"),
    packages: w.packages.length > 0 || seen("building_packages"),
  };
  return ORDER.filter((v) => on[v] || v === view);
}

export function Stage() {
  const t = useT();
  const { ws, view, pulse, nav, follow, live, status } = useWorkspace();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [comet, setComet] = useState<Comet | null>(null);
  const [visible, setVisible] = useState<View>("brief");
  const chapters = useMemo(() => (ws ? visibleChapters(ws, view) : []), [ws, view]);

  // User navigation: scroll to the chapter.
  useEffect(() => {
    if (nav === 0) return;
    const h = setTimeout(() => document.getElementById(`ch-${view}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
    return () => clearTimeout(h);
  }, [nav, view]);

  // Rihla's focus: scroll, spotlight, and fly a comet from the seal.
  useEffect(() => {
    if (pulse === 0 || !live || !follow) return;
    const v = useWorkspace.getState().view;
    const reason = useWorkspace.getState().focusReason;
    const h1 = setTimeout(() => document.getElementById(`ch-${v}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    const h2 = setTimeout(() => {
      setSpot({ view: v, reason, key: pulse });
      const a = document.querySelector("[data-orb-anchor]")?.getBoundingClientRect();
      const b = document.getElementById(`ch-head-${v}`)?.getBoundingClientRect();
      if (a && b) setComet({ key: pulse, from: { x: a.left + a.width / 2, y: a.top + a.height / 2 }, to: { x: b.left + 22, y: b.top + 22 } });
    }, 620);
    const h3 = setTimeout(() => setSpot((s) => (s?.key === pulse ? null : s)), 4800);
    return () => [h1, h2, h3].forEach(clearTimeout);
  }, [pulse, live, follow]);

  // Which chapter is on screen, for the chapter bar.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (es) => {
        const top = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setVisible(top.target.id.slice(3) as View);
      },
      { rootMargin: "-30% 0px -55% 0px" },
    );
    chapters.forEach((c) => {
      const el = document.getElementById(`ch-${c}`);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [chapters]);

  if (!ws) return <EmptyStage />;
  const running = live && status === "running";

  return (
    <div className="grain min-h-screen bg-paper pb-36">
      <TripHero w={ws} running={running} />
      <ChapterBar chapters={chapters} active={visible} w={ws} />
      <div className="mx-auto max-w-[72rem] space-y-6 px-4 pt-10 md:px-10">
        <AnimatePresence initial={false}>
          {chapters.map((id) => (
            <Chapter key={id} id={id} n={chapters.indexOf(id) + 1} spot={spot?.view === id ? spot : null}>
              {id === "brief" && <BriefPanel w={ws} />}
              {id === "destinations" && <DestinationCards destinations={ws.destinations} />}
              {id === "flights" && <FlightsPanel w={ws} />}
              {id === "stays" && <StaysPanel w={ws} />}
              {id === "itinerary" && <ItineraryPanel days={ws.itinerary} title={ws.trip.destination?.label} />}
              {id === "packages" && <PackagesPanel w={ws} />}
            </Chapter>
          ))}
        </AnimatePresence>
        {ws.suggestions.length > 0 && <NextSteps items={ws.suggestions} />}
        <p className="mx-auto max-w-2xl px-2 pt-6 text-center text-[12px] leading-relaxed text-muted">{t.disclaimer}</p>
      </div>
      <AnimatePresence>
        {comet && (
          <motion.div
            key={comet.key}
            className="pointer-events-none fixed left-0 top-0 z-[55]"
            initial={{ x: comet.from.x, y: comet.from.y, opacity: 0, scale: 0.6 }}
            animate={{
              x: [comet.from.x, (comet.from.x + comet.to.x) / 2, comet.to.x],
              y: [comet.from.y, Math.min(comet.from.y, comet.to.y) - 140, comet.to.y],
              opacity: [0, 1, 1, 0],
              scale: [0.6, 1.2, 0.8],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.95, ease: [0.65, 0, 0.35, 1] }}
            onAnimationComplete={() => setComet(null)}
          >
            <span className="block h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-gold shadow-[0_0_24px_8px_rgba(207,178,127,.6)]" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ hero --
const phaseTime = (phase: string, running: boolean): SceneTime => {
  if (!running) return "night";
  if (phase === "understanding" || phase === "retrieving_knowledge" || phase === "idle") return "dawn";
  if (phase.startsWith("searching")) return "day";
  return "dusk";
};
const timeVal: Record<SceneTime, number> = { dawn: 0, day: 1 / 3, dusk: 2 / 3, night: 1 };

function TripHero({ w, running }: { w: Workspace; running: boolean }) {
  const t = useT();
  const { follow, setFollow } = useWorkspace();
  const s = w.trip;
  const variant = sceneFor(s.destination?.code);
  // Rihla's progress drives the light: dawn while it listens, day while it
  // searches, dusk while it plans, night when the plan is ready.
  const sky = useMotionValue(timeVal[phaseTime(w.phase?.current ?? "idle", running)]);
  useEffect(() => {
    const c = animate(sky, timeVal[phaseTime(w.phase?.current ?? "idle", running)], { duration: 2.4, ease: "easeInOut" });
    return () => c.stop();
  }, [w.phase?.current, running, sky]);
  const planner = w.effort?.planner ?? w.effort?.narrator;
  const facts = [
    s.origin ? `${s.origin.label} → ${s.destination?.label ?? "…"}` : null,
    s.budget ? money(s.budget) : null,
    s.nights ? `${s.nights} ${t.canvas.nights}` : null,
    (s.pax.adults || s.pax.children) > 0 ? `${s.pax.adults || 1} ${t.adults.toLowerCase()}${s.pax.children ? ` · ${s.pax.children} ${t.children.toLowerCase()}` : ""}` : null,
  ].filter(Boolean) as string[];
  return (
    <section className="relative min-h-[68vh] overflow-hidden bg-night text-white">
      <AnimatePresence initial={false}>
        <motion.div key={variant} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.4 }}>
          <Backdrop variant={variant} progress={sky} drift />
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,14,11,.75)_0%,rgba(15,14,11,.3)_60%,rgba(15,14,11,.15)_100%)]" />
      <div className="relative mx-auto flex min-h-[68vh] max-w-[72rem] flex-col justify-end px-4 pb-8 pt-28 md:px-10">
        <div className="flex flex-wrap items-center gap-3">
          <span className="eyebrow text-gold">{t.stage.plannerKicker}</span>
          {planner && (
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[.12em] text-white/70" title={planner.reason}>
              <span className={`h-1.5 w-1.5 rounded-full ${running ? "animate-pulse bg-gold" : "bg-white/40"}`} />
              {t.canvas.thinking}: {t.canvas.effort[planner.effort] ?? planner.effort}
              {planner.mode === "escalated" && <span className="text-gold">· {t.canvas.escalated}</span>}
            </span>
          )}
        </div>
        <AnimatePresence mode="wait">
          <motion.h1
            key={s.destination?.label ?? "new"}
            className="mt-4 font-display text-[clamp(3rem,7.5vw,6.5rem)] leading-[.95] tracking-[-0.035em]"
            initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          >
            {s.destination?.label ?? t.stage.newTrip}
          </motion.h1>
        </AnimatePresence>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
          {facts.map((f, i) => (
            <motion.span key={f} className="flex items-center gap-4 text-[14.5px] text-white/80" initial={{ opacity: 0, color: "#cfb27f" }} animate={{ opacity: 1, color: "rgba(255,255,255,.8)" }} transition={{ duration: 1.4 }}>
              {i > 0 && <span className="h-1 w-1 rotate-45 bg-gold/70" aria-hidden />}
              {f}
            </motion.span>
          ))}
          <span className="ml-auto">
            <Switch checked={follow} onChange={setFollow} title={t.canvas.followHint} label={<span className="flex items-center gap-2 text-white/85"><Orb size={18} /> {t.canvas.follow}</span>} />
          </span>
        </div>
        {(running || (w.phase?.history?.length ?? 0) > 0) && (
          <div className="glass-dark mt-7 rounded-[18px] border border-white/10 px-5 pb-4 pt-5 md:px-7">
            <JourneyLine phase={w.phase?.current ?? "idle"} history={w.phase?.history ?? []} running={running} label={w.phase?.label} />
          </div>
        )}
      </div>
    </section>
  );
}

// ----------------------------------------------------------- chapter bar --
function ChapterBar({ chapters, active, w }: { chapters: View[]; active: View; w: Workspace }) {
  const t = useT();
  const setView = useWorkspace((s) => s.setView);
  const count: Partial<Record<View, number>> = { flights: w.flights.items.length, stays: w.stays.items.length, itinerary: w.itinerary.length, packages: w.packages.length, destinations: w.destinations.length };
  return (
    <div className="glass sticky top-[68px] z-30 border-b border-line">
      <nav className="no-scrollbar mx-auto flex max-w-[72rem] gap-7 overflow-x-auto px-4 md:px-10" aria-label={t.canvas.title}>
        {chapters.map((id, i) => (
          <motion.button
            layout
            key={id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={() => setView(id)}
            aria-current={active === id ? "step" : undefined}
            className={`relative flex shrink-0 items-center gap-2 py-4 text-[13.5px] font-medium transition ${active === id ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            <span className={`font-mono text-[10.5px] ${active === id ? "text-brass" : "text-muted/70"}`}>{String(i + 1).padStart(2, "0")}</span>
            <span>{t.stage.titles[id]}</span>
            {!!count[id] && <span className="font-mono text-[10.5px] text-muted">({count[id]})</span>}
            {active === id && <motion.span layoutId="chapter-rule" className="absolute inset-x-0 bottom-0 h-px bg-ink" transition={{ type: "spring", damping: 30, stiffness: 380 }} />}
          </motion.button>
        ))}
      </nav>
    </div>
  );
}

// --------------------------------------------------------------- chapter --
function Chapter({ id, n, spot, children }: { id: View; n: number; spot: Spot | null; children: ReactNode }) {
  const t = useT();
  return (
    <motion.section
      id={`ch-${id}`}
      layout="position"
      className="relative scroll-mt-36"
      initial={{ opacity: 0, y: 40, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className={`relative rounded-[22px] border bg-card p-6 transition-colors duration-700 md:p-10 ${spot ? "border-gold" : "border-line"} shadow-[0_30px_60px_-50px_rgba(22,20,15,.5)]`}>
        {spot && <span key={spot.key} className="pointer-events-none absolute inset-0 rounded-[22px]" style={{ animation: "spotlight 1.4s ease-out 2" }} />}
        <header id={`ch-head-${id}`} className="mb-8 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div className="min-w-0">
            <p className="font-mono text-[10.5px] uppercase tracking-[.18em] text-brass">
              {t.stage.chapter(n)}
            </p>
            <h2 className="mt-3 font-display text-[clamp(1.9rem,3.2vw,2.7rem)] leading-[1.05] tracking-[-0.025em]">{t.stage.titles[id]}</h2>
            <p className="mt-2 text-[14.5px] text-muted">{t.stage.subtitles[id]}</p>
          </div>
          <AnimatePresence>
            {spot && (
              <motion.div
                key={spot.key}
                className="flex items-center gap-2.5 rounded-full bg-night py-1 pl-1 pr-4 text-[12px] font-medium text-white shadow-lg"
                initial={{ opacity: 0, x: 24, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ type: "spring", damping: 20 }}
              >
                <Orb size={24} mode="acting" />
                {spot.reason ?? t.stage.openChapter(t.stage.titles[id] ?? id)}
              </motion.div>
            )}
          </AnimatePresence>
        </header>
        {children}
      </div>
    </motion.section>
  );
}

function Waiting({ searching }: { searching: boolean }) {
  const t = useT();
  return searching ? (
    <TicketSkeleton rows={2} />
  ) : (
    <p className="flex items-center gap-3 rounded-[14px] border border-dashed border-ink/15 px-5 py-6 text-[14px] text-muted">
      <Orb size={20} />
      {t.stage.waiting}
    </p>
  );
}

// ----------------------------------------------------------------- brief --
function BriefPanel({ w }: { w: Workspace }) {
  const t = useT();
  const s = w.trip;
  const assumed = (slot: string) => s.assumptions.some((a) => a.slot === slot);
  const win = s.date_window;
  const when = win?.from
    ? `${t.stage.departing} ${date(win.from)}`
    : win?.month
      ? `${t.stage.months[win.month - 1] ?? ""} ${win.year ?? ""}`.trim()
      : win?.season
        ? `${t.stage.seasons[win.season] ?? win.season} ${win.year ?? ""}`.trim()
        : null;
  const pax = s.pax.adults || s.pax.children ? `${s.pax.adults || 1} ${t.adults.toLowerCase()}${s.pax.children ? `, ${s.pax.children} ${t.children.toLowerCase()}` : ""}` : null;
  return (
    <div className="space-y-8">
      <p className="font-display text-[clamp(1.6rem,2.6vw,2.25rem)] leading-[1.45] tracking-[-0.015em] text-ink-soft">
        {t.stage.story.from} <Token v={s.origin?.label} a={assumed("origin")} /> {t.stage.story.to} <Token v={s.destination?.label} a={assumed("destination")} />,{" "}
        <Token v={s.nights ? `${s.nights} ${t.stage.story.nights}` : null} a={assumed("nights")} />
        {when && (
          <>
            {" "}
            <Token v={when} a={assumed("date_window")} />
          </>
        )}
        , {t.stage.story.for} <Token v={pax} a={assumed("pax")} />, {t.stage.story.with} <Token v={s.budget ? money(s.budget) : null} a={assumed("budget")} />.
      </p>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10.5px] uppercase tracking-[.12em] text-muted">
        <span className="flex items-center gap-2">
          <span className="h-px w-5 bg-brass" /> {t.lux.legendKnown}
        </span>
        <span className="flex items-center gap-2">
          <span className="w-5 border-t border-dashed border-brass" /> {t.lux.legendAssumed}
        </span>
      </p>
      <NightsStepper nights={s.nights ?? null} />
      {s.special_requests.length > 0 && (
        <div>
          <p className="eyebrow mb-3 text-muted">{t.canvas.trip.special}</p>
          <div className="flex flex-wrap gap-1.5">
            {s.special_requests.map((r) => (
              <Badge key={r.kind + r.text} tone="brand">
                {r.text}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {s.assumptions.length > 0 && (
        <div>
          <p className="eyebrow mb-3 text-muted">{t.assumptions}</p>
          <ul className="divide-y divide-line border-y border-line">
            {s.assumptions.map((a, i) => (
              <motion.li key={a.slot} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="flex gap-3 py-3.5 text-[14.5px] leading-relaxed text-ink-soft">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rotate-45 border border-brass" aria-hidden />
                {a.reason}
              </motion.li>
            ))}
          </ul>
        </div>
      )}
      {w.notices.map((n) => (
        <p key={n} className="rounded-[12px] border border-est/20 bg-est-soft px-4 py-3 text-[14px] text-est">
          {n}
        </p>
      ))}
    </div>
  );
}

/** One value in the trip sentence; flashes brass when Rihla changes it. */
function Token({ v, a }: { v: string | null | undefined; a: boolean }) {
  const t = useT();
  return (
    <motion.span
      key={v ?? "_"}
      initial={{ backgroundColor: "rgba(207,178,127,.4)" }}
      animate={{ backgroundColor: "rgba(207,178,127,0)" }}
      transition={{ duration: 1.8 }}
      title={a ? t.stage.assumed : undefined}
      className={`rounded-[4px] px-0.5 italic ${v ? "text-ink" : "text-muted"} ${a ? "underline decoration-brass decoration-dashed decoration-1 underline-offset-[7px]" : v ? "underline decoration-brass decoration-1 underline-offset-[7px]" : ""}`}
    >
      {v ?? t.stage.story.unknown}
    </motion.span>
  );
}

function NightsStepper({ nights }: { nights: number | null }) {
  const t = useT();
  const { sendAction, busy } = useConversation();
  const [n, setN] = useState(nights ?? 5);
  useEffect(() => setN(nights ?? 5), [nights]);
  if (nights === null) return null;
  const btn = "grid h-9 w-9 place-items-center rounded-full border border-ink/15 text-lg transition hover:border-ink disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-4 border-y border-line py-4">
      <span className="eyebrow text-muted">{t.canvas.trip.nights}</span>
      <div className="flex items-center gap-2">
        <button className={btn} aria-label="-" onClick={() => setN((x) => Math.max(1, x - 1))} disabled={busy}>
          −
        </button>
        <AnimatePresence mode="popLayout">
          <motion.span key={n} className="w-28 whitespace-nowrap text-center font-display text-[24px] tnum" initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }}>
            {n} {t.canvas.nights}
          </motion.span>
        </AnimatePresence>
        <button className={btn} aria-label="+" onClick={() => setN((x) => Math.min(30, x + 1))} disabled={busy}>
          +
        </button>
      </div>
      <AnimatePresence>
        {n !== nights && (
          <motion.div className="ml-auto" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
            <Button disabled={busy} onClick={() => sendAction({ type: "set_slot", payload: { nights: n }, label: t.stage.setNights(n) })}>
              {t.rebuild} <Arrow />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------- destinations --
const tiers = ["hemat", "seimbang", "nyaman"] as const;

function DestinationCards({ destinations }: { destinations: DestinationEstimate[] }) {
  const t = useT();
  const { sendAction, busy } = useConversation();
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {destinations.map((d, i) => (
        <motion.article key={d.code} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col overflow-hidden rounded-[18px] border border-line bg-paper">
          <div className="relative h-36 overflow-hidden bg-night">
            <Backdrop variant={sceneFor(d.code)} time="dusk" grade="soft" compact />
            <p className="absolute bottom-3 left-4 font-display text-[26px] leading-none text-white">{d.label}</p>
            <span className="absolute right-3 top-3 rounded-full border border-white/25 bg-night/40 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur">
              {d.nights} {t.canvas.nights}
            </span>
          </div>
          <ul className="divide-y divide-line px-5">
            {tiers.map((x) => {
              const v = d.total_idr[x];
              const fits = d.fits?.[x];
              return (
                <li key={x} className="flex items-center justify-between py-3 text-[14px]">
                  <span>{t.tiers[x]}</span>
                  <span className={`flex items-center gap-2 tnum ${fits === false ? "text-muted line-through" : ""}`}>
                    {v !== undefined ? rupiah(v) : "—"}
                    {fits !== undefined && (
                      <span className={`grid h-4 w-4 place-items-center rounded-full text-[9px] ${fits ? "bg-live text-white" : "border border-ink/20 text-muted"}`} title={fits ? t.stage.destinationsFits : t.stage.destinationsNot}>
                        {fits ? "✓" : "×"}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto px-5 pb-5 pt-2">
            <button disabled={busy} onClick={() => sendAction({ type: "set_slot", payload: { destination: d.code }, label: t.stage.planDestination(d.label) })} className={`${buttonClass("primary", "sm")} w-full`}>
              {t.orb.chips.plan} <Arrow />
            </button>
          </div>
        </motion.article>
      ))}
      <p className="flex items-center gap-2 text-[12px] text-muted md:col-span-3">
        <Badge tone="est">{t.estimate}</Badge> {t.stage.costIndex}
      </p>
    </div>
  );
}

// --------------------------------------------------------------- flights --
const hhmm = (s?: string) => (s ? s.slice(11, 16) : undefined);
const place = (s?: string) => (s ? s.slice(17) : "—");
/** "Singapore Airlines" → "SA", "Scoot" → "SC" (cards carry names, not IATA codes). */
const carrierCode = (name?: string) => {
  if (!name) return undefined;
  const w = name.split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w.map((x) => x[0]).join("").slice(0, 2) : name.slice(0, 2)).toUpperCase();
};

export function FlightCardTicket({ c, index = 0 }: { c: FlightCard; index?: number }) {
  const t = useT();
  return (
    <FlightTicket
      index={index}
      code={carrierCode(c.carriers[0])}
      carrier={c.carriers.join(" · ")}
      from={place(c.depart)}
      to={place(c.arrive)}
      depart={hhmm(c.depart)}
      arrive={hhmm(c.arrive)}
      date={c.depart ? dayDate(c.depart.slice(0, 10)) : undefined}
      nextDay={!!c.depart && !!c.arrive && c.depart.slice(0, 10) !== c.arrive.slice(0, 10)}
      stops={t.canvas.stops(c.stops)}
      duration={c.hours ? t.stage.roundTripHours(c.hours) : undefined}
      baggage={t.canvas.baggage(c.baggage_kg ?? 0)}
      price={rupiah(c.price_idr)}
      priceNote={c.kind === "live" ? t.live : t.estimate}
      glow={c.used_by.length > 0}
      stamp={c.used_by.length ? `${t.stage.usedIn} ${c.used_by.map((x) => t.tiers[x]).join(" · ")}` : null}
      badges={
        <>
          <Badge tone={c.kind === "live" ? "live" : "est"}>{c.kind === "live" ? "Live" : "Est"}</Badge>
          {c.sandbox && <Badge tone="est">sandbox</Badge>}
        </>
      }
    />
  );
}

function FlightsPanel({ w }: { w: Workspace }) {
  const t = useT();
  const f = w.flights;
  return (
    <div className="space-y-5">
      {f.status === "estimate" && <p className="rounded-[12px] border border-est/20 bg-est-soft px-4 py-3 text-[14px] text-est">{t.canvas.estimateOnly}</p>}
      {f.items.length === 0 ? (
        f.status !== "estimate" && <Waiting searching={f.status === "searching" || f.status === "idle"} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {[...f.items]
            .sort((a, b) => b.used_by.length - a.used_by.length)
            .map((c, i) => (
              <FlightCardTicket key={c.id} c={c} index={i} />
            ))}
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------- stays --
export function StayCardTicket({ c, index = 0, onStay, busy = false }: { c: StayCard; index?: number; onStay?: (area: string) => void; busy?: boolean }) {
  const t = useT();
  return (
    <StayTicket
      index={index}
      name={c.name}
      area={c.area}
      stars={c.stars}
      rating={c.rating}
      station={c.station_m !== undefined ? t.canvas.station(c.station_m) : undefined}
      price={c.per_night_idr ? rupiah(c.per_night_idr) : rupiah(c.total_idr)}
      priceNote={c.per_night_idr ? t.canvas.perNight : ""}
      total={c.per_night_idr ? `${t.total} ${rupiah(c.total_idr)}` : undefined}
      glow={c.used_by.length > 0}
      stamp={c.used_by.length ? `${t.stage.usedIn} ${c.used_by.map((x) => t.tiers[x]).join(" · ")}` : null}
      badges={
        c.sandbox || isSaudi ? (
          <>
            {c.sandbox && <Badge tone="est">sandbox</Badge>}
            {/* Saudi: open the hotel in the 3D explorer (1 km ring, walk to the mosque). */}
            {isSaudi && (
              <Link href={`/explore?hotel=${encodeURIComponent(c.name)}`} className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-2 py-[3px] font-mono text-[10px] uppercase leading-none tracking-[.1em] text-ink transition hover:border-ink hover:bg-ink hover:text-paper">
                {t.explore.nav} ↗
              </Link>
            )}
          </>
        ) : undefined
      }
      action={onStay && c.area ? { label: t.canvas.stayHere, onClick: () => onStay(c.area!), disabled: busy } : undefined}
    />
  );
}

function StaysPanel({ w }: { w: Workspace }) {
  const t = useT();
  const { sendAction, busy } = useConversation();
  const s = w.stays;
  if (s.items.length === 0) return <Waiting searching={s.status === "searching" || s.status === "idle"} />;
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {[...s.items]
        .sort((a, b) => b.used_by.length - a.used_by.length)
        .map((c, i) => (
          <StayCardTicket key={c.id} c={c} index={i} busy={busy} onStay={(area) => sendAction({ type: "prefer_area", payload: { area }, label: t.stage.stayArea(area) })} />
        ))}
    </div>
  );
}

// ------------------------------------------------------------- itinerary --
function ItineraryPanel({ days, title }: { days: ItineraryDay[]; title?: string }) {
  const t = useT();
  if (days.length === 0) return <Waiting searching />;
  // Saudi: every day of the plan can be opened on the 3D map, its places
  // numbered and joined along the real streets.
  const plan: Plan | null = isSaudi
    ? { title: title ?? "", days: days.map((d) => ({ label: t.day(d.day_index + 1), title: d.title, body: d.summary, area: d.area, acts: d.activities })) }
    : null;
  return (
    <>
    {plan && (
      <Link href={dayPlanHref(plan, 0)} className={`${buttonClass("outline", "sm")} mb-6`}>
        {t.explore.day.cta} <Arrow />
      </Link>
    )}
    <ol className="relative">
      {days.map((d, i) => (
        <motion.li
          key={d.day_index}
          className="relative grid gap-4 border-t border-line py-7 first:border-t-0 first:pt-0 md:grid-cols-[120px_minmax(0,1fr)] md:gap-8"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-8% 0px" }}
          transition={{ delay: (i % 4) * 0.05, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <div>
            <p className="font-display text-[44px] leading-none tnum text-ink">{String(d.day_index + 1).padStart(2, "0")}</p>
            <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[.14em] text-brass">
              {t.day(d.day_index + 1)}
              {d.date ? ` · ${dayDate(d.date)}` : ""}
            </p>
          </div>
          <div className="min-w-0">
            {d.area && <p className="font-mono text-[10.5px] uppercase tracking-[.14em] text-muted">{d.area}</p>}
            <h3 className="mt-1 font-display text-[23px] leading-tight tracking-[-0.02em]">{d.title}</h3>
            {d.summary && <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{d.summary}</p>}
            {d.activities.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
                {d.activities.map((a) => (
                  <li key={a} className="flex items-center gap-2 text-[13.5px] text-ink-soft">
                    <span className="h-1 w-1 rotate-45 bg-brass" aria-hidden />
                    {a}
                  </li>
                ))}
              </ul>
            )}
            {plan && (
              <Link
                href={dayPlanHref(plan, i)}
                className="mt-4 inline-flex items-center gap-1 rounded-full border border-ink/15 px-2.5 py-[5px] font-mono text-[10px] uppercase leading-none tracking-[.1em] text-ink transition hover:border-ink hover:bg-ink hover:text-paper"
              >
                {t.explore.day.ctaDay(t.day(d.day_index + 1))} ↗
              </Link>
            )}
          </div>
        </motion.li>
      ))}
    </ol>
    </>
  );
}

// -------------------------------------------------------------- packages --
function PackagesPanel({ w }: { w: Workspace }) {
  const t = useT();
  const highlight = useWorkspace((s) => s.highlight);
  const [open, setOpen] = useState<string | null>(null);
  const { conversationId } = useConversation();
  if (w.packages.length === 0) return <Waiting searching={w.phase?.current === "building_packages"} />;
  return (
    <div>
      {w.recommendation?.reason && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex items-start gap-4 border-l border-brass pl-5">
          <Orb size={30} mode="done" />
          <p className="text-[15px] leading-relaxed text-ink-soft">
            <span className="eyebrow mb-1 block text-brass">{t.canvas.recommended}</span>
            {w.recommendation.reason}
          </p>
        </motion.div>
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {w.packages.map((p, i) => (
          <PackageTier key={p.id} p={p} i={i} glow={highlight?.id === p.id} onOpen={() => !p.draft && setOpen(p.id)} />
        ))}
      </div>
      {open && <PackageSheet id={open} conversationId={conversationId} onClose={() => setOpen(null)} onSwitch={setOpen} />}
    </div>
  );
}

function PackageTier({ p, i, glow, onOpen }: { p: WorkspacePackage; i: number; glow: boolean; onOpen: () => void }) {
  const t = useT();
  const dark = p.recommended;
  const ledger: [string, string, string, string][] = [
    [t.live, money(p.live), "bg-live", dark ? "text-[#8fd3b4]" : "text-live"],
    [t.estimate, money(p.estimate), "bg-est", dark ? "text-[#e0b77a]" : "text-est"],
    [t.buffer, money(p.buffer), "bg-brass-line", ""],
  ];
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 36 }}
      animate={{ opacity: p.draft ? 0.75 : 1, y: 0, scale: glow ? 1.015 : 1 }}
      transition={{ delay: i * 0.12, type: "spring", damping: 22 }}
      className={`relative flex flex-col overflow-hidden rounded-[20px] border transition-shadow duration-500 ${dark ? "border-night bg-night text-white" : "border-line bg-paper"} ${glow ? "shadow-[0_0_0_3px_rgba(207,178,127,.55),0_40px_70px_-40px_rgba(22,20,15,.7)]" : "shadow-[0_30px_60px_-50px_rgba(22,20,15,.6)]"}`}
    >
      <div className="px-6 pb-6 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`eyebrow ${dark ? "text-gold" : "text-brass"}`}>{t.tiers[p.tier]}</span>
          <div className="flex gap-1.5">
            {p.draft && <span className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[.12em] ${dark ? "border-white/25" : "border-ink/15"}`}>{t.canvas.draft}</span>}
            {(glow || p.recommended) && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gold py-0.5 pl-0.5 pr-2 font-mono text-[9.5px] uppercase tracking-[.1em] text-night">
                <Orb size={14} /> {glow ? t.stage.highlighted : t.canvas.recommended}
              </span>
            )}
          </div>
        </div>
        <p className={`mt-2 text-[14px] ${dark ? "text-white/60" : "text-muted"}`}>{t.stage.tierLine[p.tier]}</p>
        <motion.p key={p.total.amount} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6 font-display text-[46px] leading-none tracking-[-0.03em] tnum">
          {money(p.total)}
        </motion.p>
        <p className={`mt-2 font-mono text-[11px] ${dark ? "text-white/50" : "text-muted"}`}>
          {p.nights} {t.canvas.nights}
          {p.budget ? ` · ${t.canvas.trip.budget} ${money(p.budget)}` : ""}
        </p>
      </div>
      <div className={`flex flex-1 flex-col border-t px-6 pb-6 pt-5 ${dark ? "border-white/10" : "border-line"}`}>
        <Badge tone={feasTone[p.feasibility]} className="self-start">
          {t.feasibility[p.feasibility]}
        </Badge>
        {/* Proportions come from the server (no money arithmetic in the client). */}
        <div className={`mt-5 flex h-1 gap-px overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-ink/[.06]"}`} aria-hidden>
          {[
            [p.bar.live_pct, "bg-live"],
            [p.bar.estimate_pct, "bg-est"],
            [p.bar.buffer_pct, "bg-brass-line"],
            [p.bar.over_pct, "bg-bad"],
          ].map(([pct, c], k) =>
            Number(pct) > 0 ? <motion.span key={k} className={String(c)} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ delay: 0.3 + i * 0.12 + k * 0.15, duration: 1, ease: [0.22, 1, 0.36, 1] }} /> : null,
          )}
        </div>
        <dl className="mt-4 space-y-2 text-[13px]">
          {ledger.map(([label, v, dot, tone]) => (
            <div key={label} className="flex items-center justify-between gap-3">
              <dt className={`flex items-center gap-2 ${dark ? "text-white/60" : "text-muted"}`}>
                <i className={`h-1.5 w-1.5 rotate-45 ${dot}`} />
                {label}
              </dt>
              <dd className={`tnum ${tone}`}>{v}</dd>
            </div>
          ))}
          {p.shortfall.amount > 0 ? (
            <div className="flex justify-between gap-3">
              <dt className={dark ? "text-white/60" : "text-muted"}>{t.shortfall}</dt>
              <dd className="font-medium tnum text-bad">{money(p.shortfall)}</dd>
            </div>
          ) : p.budget ? (
            <div className="flex justify-between gap-3">
              <dt className={dark ? "text-white/60" : "text-muted"}>{t.remaining}</dt>
              <dd className="font-medium tnum">{money(p.remaining)}</dd>
            </div>
          ) : null}
        </dl>
        {(p.flight || p.stay) && (
          <dl className={`mt-5 space-y-2 border-t border-dashed pt-4 text-[13px] ${dark ? "border-white/15 text-white/80" : "border-ink/15 text-ink-soft"}`}>
            {p.flight && (
              <div className="flex gap-3">
                <dt className={`w-12 shrink-0 font-mono text-[10px] uppercase tracking-[.1em] ${dark ? "text-white/40" : "text-muted"}`}>{t.categories.flight}</dt>
                <dd className="min-w-0 truncate">{p.flight}</dd>
              </div>
            )}
            {p.stay && (
              <div className="flex gap-3">
                <dt className={`w-12 shrink-0 font-mono text-[10px] uppercase tracking-[.1em] ${dark ? "text-white/40" : "text-muted"}`}>{t.categories.stay}</dt>
                <dd className="min-w-0 truncate">{p.stay}</dd>
              </div>
            )}
          </dl>
        )}
        {p.sandbox && <p className={`mt-3 text-[11.5px] leading-relaxed ${dark ? "text-gold/80" : "text-est"}`}>{t.sandboxBanner}</p>}
        <div className="mt-auto pt-6">
          <button onClick={onOpen} disabled={p.draft} className={`${buttonClass(dark ? "light" : glow ? "primary" : "outline")} w-full`}>
            {t.details} <Arrow />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

// ------------------------------------------------------------ next steps --
function NextSteps({ items }: { items: Suggestion[] }) {
  const t = useT();
  const { sendAction, busy } = useConversation();
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="rounded-[22px] bg-night p-7 text-white md:p-10">
      <div className="mb-6 flex items-center gap-3.5">
        <Orb size={34} />
        <p className="font-display text-[28px] leading-none tracking-[-0.02em]">{t.canvas.nextActions}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((s, i) => (
          <motion.button
            key={s.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            disabled={busy}
            onClick={() => sendAction({ ...s.action, label: s.label })}
            className="group inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2.5 text-[13.5px] font-medium transition hover:border-gold hover:bg-gold hover:text-night disabled:opacity-40"
          >
            {s.label} <Arrow />
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
}

// ----------------------------------------------------------------- empty --
function EmptyStage() {
  const t = useT();
  const { sendText, busy } = useConversation();
  return (
    <section className="relative min-h-screen overflow-hidden bg-night text-white">
      <Backdrop variant={scenes.empty} time="dawn" drift />
      <div className="absolute inset-0 bg-night/45" />
      <div className="relative mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-5 pt-16 text-center">
        <Orb size={72} mode={busy ? "thinking" : "idle"} />
        <h1 className="mt-10 font-display text-[clamp(2.8rem,6vw,5rem)] leading-[1] tracking-[-0.035em]">{t.stage.tellKora}</h1>
        <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-white/70">{t.stage.tellKoraBody}</p>
        <div className="mt-10 flex flex-wrap justify-center gap-2">
          {t.examples.map((e) => (
            <button key={e} onClick={() => sendText(e)} disabled={busy} className="glass-dark rounded-full border border-white/20 px-4 py-2 text-[13.5px] transition hover:border-gold disabled:opacity-50">
              {e}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
