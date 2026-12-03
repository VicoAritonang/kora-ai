"use client";
// The rest of the journey page: the days as a strip of pictures, the
// packages as three quiet statements (one recommended, the price lines a
// tap away), the way into the simulation, and Rihla's bar, a single line
// that stays at the bottom of the page instead of a chat panel.
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { ItineraryDay, Workspace, WorkspacePackage } from "@/lib/api/client";
import { money } from "@/lib/format";
import { useLocale, useT } from "@/i18n";
import { useWorkspace } from "@/lib/workspace/store";
import { Orb } from "@/features/orb/Orb";
import { PackageSheet } from "@/features/packages/PackageCards";
import { media, say, still } from "@/features/lite/pack";
import { Stage } from "@/features/lite/journey/Stage";
import { useConversation } from "@/features/workspace/ConversationContext";
import { C } from "./copy";
import { simHref } from "./parse";

// ------------------------------------------------------------- days --

/** A picture for a day, from what the day is about. */
export function picOf(d: ItineraryDay, i: number): string {
  const s = `${d.title} ${d.area ?? ""} ${d.summary ?? ""} ${d.activities.join(" ")}`.toLowerCase();
  const rules: [RegExp, string][] = [
    [/train|kereta|haramain/, "station-platform"],
    [/quba/, "quba"],
    [/uhud/, "uhud"],
    [/qiblat/, "qiblatain"],
    [/baqi/, "baqi"],
    [/hira|nour|nur\b/, "jabal-nour"],
    [/arafa/, "arafat"],
    [/mina|muzdalif/, "mina"],
    [/sa'?i|safa|marwa/, "masa"],
    [/tawaf|umrah|umroh|ihram|kaaba|ka'bah/, "kaaba-night"],
    [/jeddah|arriv|tiba|datang/, "jed-terminal"],
    [/pulang|depart|home|kembali/, "med-dusk"],
    [/rawdah|raudhah|nabawi|madinah|medina/, ["med-dome", "med-piazza", "med-umbrellas", "med-arcade"][i % 4]!],
    [/makkah|mecca|haram/, ["clock-marwa", "clock", "kaaba", "haram-minarets"][i % 4]!],
  ];
  return rules.find(([r]) => r.test(s))?.[1] ?? (i % 2 ? "haram-aerial" : "med-piazza");
}

export function Days({ ws }: { ws: Workspace }) {
  const { locale } = useLocale();
  const days = ws.itinerary;
  if (days.length === 0) return null;
  return (
    <section className="relative overflow-hidden bg-night py-20 text-white md:py-28">
      <div className="mx-auto max-w-[80rem] px-5 md:px-12">
        <p className="font-mono text-[11px] uppercase tracking-[.24em] text-gold">{say(C.daysKicker, locale)}</p>
        <h2 className="mt-3 font-display text-[clamp(2.1rem,4.4vw,4rem)] leading-[1] tracking-[-0.035em]">{say(C.daysTitle, locale)}</h2>
      </div>
      <div className="mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-6 md:px-12 [&::-webkit-scrollbar]:hidden">
        {days.map((d, i) => {
          const pic = picOf(d, i);
          const med = /madinah|medina|nabawi/i.test(`${d.area} ${d.title}`);
          return (
            <motion.article
              key={d.day_index}
              className="group relative h-[30rem] w-[19rem] shrink-0 snap-start overflow-hidden rounded-[24px] md:w-[21rem]"
              initial={{ opacity: 0, x: 40 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ delay: Math.min(i, 5) * 0.08, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={still(pic)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[2s] group-hover:scale-110" />
              <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.97),rgba(15,14,11,.5)_55%,rgba(15,14,11,.15))]" />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between p-5">
                <span className="font-display text-[52px] leading-none text-white/90 tnum">{String(d.day_index + 1).padStart(2, "0")}</span>
                <span className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[.14em] ${med ? "bg-[#9fb98f] text-night" : "bg-gold text-night"}`}>{d.area ?? (med ? "Madinah" : "Makkah")}</span>
              </div>
              <div className="absolute inset-x-0 bottom-0 p-5">
                {d.date && <p className="font-mono text-[10.5px] uppercase tracking-[.16em] text-white/50">{d.date}</p>}
                <h3 className="mt-1 font-display text-[24px] leading-[1.08]">{d.title}</h3>
                {d.summary && <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-white/70">{d.summary}</p>}
                {d.activities.length > 0 && (
                  <ul className="mt-3 space-y-1 text-[12.5px] text-white/80">
                    {d.activities.slice(0, 3).map((a, k) => (
                      <li key={k} className="flex gap-2">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rotate-45 bg-gold" />
                        <span className="line-clamp-1">{a}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------- packages --

const ORDER = ["hemat", "seimbang", "nyaman"] as const;

export function Packages({ ws }: { ws: Workspace }) {
  const { locale } = useLocale();
  const t = useT();
  const { conversationId } = useConversation();
  const [open, setOpen] = useState<string | null>(null);
  const hl = useWorkspace((s) => s.highlight);
  if (ws.packages.length === 0) return null;
  const byTier = new Map(ws.packages.map((p) => [p.tier, p]));
  const missing = ORDER.filter((x) => !byTier.has(x));

  return (
    <section id="packages" className="grain relative scroll-mt-16 bg-paper text-ink">
      <div className="mx-auto max-w-[80rem] px-5 py-20 md:px-12 md:py-28">
        <p className="font-mono text-[11px] uppercase tracking-[.24em] text-brass">{say(C.tiersKicker, locale)}</p>
        <h2 className="mt-3 font-display text-[clamp(2.1rem,4.4vw,4rem)] leading-[1] tracking-[-0.035em]">{say(C.tiersTitle, locale)}</h2>
        {ws.recommendation?.reason && (
          <p className="mt-5 flex max-w-2xl items-start gap-3 text-[15.5px] leading-relaxed text-ink-soft">
            <Orb size={26} />
            <span>
              <span className="font-medium text-ink">{say(C.recommended, locale)}: </span>
              {ws.recommendation.reason}
            </span>
          </p>
        )}
        <div className={`mt-12 grid gap-5 ${ws.packages.length > 2 ? "lg:grid-cols-3" : ws.packages.length === 2 ? "md:grid-cols-2" : "max-w-xl"}`}>
          {ORDER.filter((x) => byTier.has(x)).map((x, i) => (
            <Tier key={x} p={byTier.get(x)!} i={i} glow={hl?.tier === x} onOpen={() => setOpen(byTier.get(x)!.id)} />
          ))}
        </div>
        {missing.length > 0 && <p className="mt-6 text-[13.5px] text-muted">{missing.map((x) => say(C.noTier(t.tiers[x] ?? x), locale)).join(" ")}</p>}
        {ws.packages.some((p) => p.sandbox) && <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[.14em] text-muted">{say(C.sandbox, locale)}</p>}
      </div>
      {open && <PackageSheet id={open} conversationId={conversationId} onClose={() => setOpen(null)} onSwitch={setOpen} />}
    </section>
  );
}

function Tier({ p, i, glow, onOpen }: { p: WorkspacePackage; i: number; glow: boolean; onOpen: () => void }) {
  const { locale } = useLocale();
  const t = useT();
  const dark = p.recommended;
  const tone = { fits: "text-live", tight: "text-est", over_budget: "text-bad", unbounded: "text-muted" }[p.feasibility];
  return (
    <motion.article
      className={`relative flex flex-col overflow-hidden rounded-[26px] border p-7 transition-shadow duration-500 ${dark ? "border-night bg-night text-white" : "border-line bg-card"} ${glow ? "shadow-[0_0_0_3px_rgba(207,178,127,.6)]" : ""}`}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: i * 0.1, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className={`font-mono text-[11px] uppercase tracking-[.2em] ${dark ? "text-gold" : "text-brass"}`}>{t.tiers[p.tier]}</span>
        {dark && (
          <span className="flex items-center gap-1.5 rounded-full bg-gold py-0.5 pl-0.5 pr-2.5 font-mono text-[9.5px] uppercase tracking-[.1em] text-night">
            <Orb size={14} /> {say(C.recommended, locale)}
          </span>
        )}
      </div>
      <p className="mt-6 font-display text-[50px] leading-none tracking-[-0.03em] tnum">{money(p.total)}</p>
      <p className={`mt-2 text-[13px] ${dark ? "text-white/55" : "text-muted"}`}>
        {p.nights} {locale === "id" ? "malam" : "nights"} · <span className={dark ? "" : tone}>{t.feasibility[p.feasibility]}</span>
      </p>
      <div className={`mt-5 flex h-1 gap-px overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-ink/[.06]"}`} aria-hidden>
        {[
          [p.bar.live_pct, "bg-live"],
          [p.bar.estimate_pct, "bg-est"],
          [p.bar.buffer_pct, "bg-brass-line"],
          [p.bar.over_pct, "bg-bad"],
        ].map(([pct, c], k) => (Number(pct) > 0 ? <motion.span key={k} className={String(c)} initial={{ width: 0 }} whileInView={{ width: `${pct}%` }} viewport={{ once: true }} transition={{ delay: 0.3 + k * 0.15, duration: 1 }} /> : null))}
      </div>
      <p className={`mt-3 text-[13px] tnum ${p.shortfall.amount > 0 ? "text-bad" : dark ? "text-white/70" : "text-ink-soft"}`}>
        {p.shortfall.amount > 0 ? `${money(p.shortfall)} ${say(C.shortfall, locale)}` : p.budget ? `${money(p.remaining)} ${say(C.remaining, locale)}` : ""}
      </p>
      <dl className={`mt-6 space-y-3 border-t border-dashed pt-5 text-[13.5px] leading-snug ${dark ? "border-white/15 text-white/85" : "border-ink/15 text-ink-soft"}`}>
        {p.stay && (
          <div>
            <dt className={`font-mono text-[10px] uppercase tracking-[.14em] ${dark ? "text-white/40" : "text-muted"}`}>{t.categories.stay}</dt>
            <dd className="mt-0.5">{p.stay}</dd>
          </div>
        )}
        {p.flight && (
          <div>
            <dt className={`font-mono text-[10px] uppercase tracking-[.14em] ${dark ? "text-white/40" : "text-muted"}`}>{t.categories.flight}</dt>
            <dd className="mt-0.5">{p.flight}</dd>
          </div>
        )}
      </dl>
      <button onClick={onOpen} className={`mt-auto flex items-center justify-between rounded-full border px-5 py-3 text-[14px] transition ${dark ? "mt-7 border-white/20 hover:bg-gold hover:text-night" : "mt-7 border-ink/15 hover:bg-ink hover:text-paper"}`}>
        {say(C.details, locale)} <span>→</span>
      </button>
    </motion.article>
  );
}

// -------------------------------------------------------- simulation --

export function Simulate({ ws }: { ws: Workspace }) {
  const { locale } = useLocale();
  const { conversationId } = useConversation();
  const href = simHref(ws, conversationId);
  if (!href || ws.packages.length === 0) return null;
  return (
    <section className="relative overflow-hidden bg-night text-white">
      <Stage cur={media("v-haram-aerial")} paused={false} />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(15,14,11,.92),rgba(15,14,11,.45)_65%,rgba(15,14,11,.25))]" />
      <div className="relative mx-auto flex min-h-[70vh] max-w-[80rem] flex-col justify-center px-5 py-24 md:px-12">
        <p className="font-mono text-[11px] uppercase tracking-[.24em] text-gold">{say(C.simKicker, locale)}</p>
        <h2 className="mt-3 max-w-2xl font-display text-[clamp(2.4rem,5vw,4.8rem)] leading-[0.98] tracking-[-0.04em]">{say(C.simTitle, locale)}</h2>
        <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-white/75">{say(C.simLead, locale)}</p>
        <Link href={href} className="mt-9 flex w-max items-center gap-4 rounded-full bg-gold py-2 pl-2 pr-8 text-[17px] font-semibold text-night transition hover:bg-[#dcc394]">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-night text-gold">▶</span>
          {say(C.simulate, locale)}
        </Link>
      </div>
    </section>
  );
}

// ---------------------------------------------------------- the bar --

export function RihlaBar() {
  const { locale } = useLocale();
  const { sendText, cancel, busy } = useConversation();
  const { live, status, tools } = useWorkspace(useShallow((s) => ({ live: s.live, status: s.status, tools: s.tools })));
  const running = live && status === "running";
  const [text, setText] = useState("");
  const [shown, setShown] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const on = () => setShown(window.scrollY > window.innerHeight * 0.6);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const lastTool = [...tools].reverse().find((x) => !x.done)?.label;
  const send = () => {
    const v = text.trim();
    if (!v || busy) return;
    sendText(v);
    setText("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <AnimatePresence>
      {(shown || running) && (
        <motion.div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(.75rem,env(safe-area-inset-bottom))]" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} transition={{ type: "spring", damping: 26 }}>
          <div className="flex w-full max-w-[46rem] items-center gap-2 rounded-full border border-white/12 bg-night/92 p-1.5 pl-2 text-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.7)] backdrop-blur-xl">
            <Orb size={36} mode={running ? "thinking" : "idle"} />
            {running ? (
              <p className="min-w-0 flex-1 truncate px-2 text-[14px] text-gold">{lastTool ?? say(C.working, locale)}…</p>
            ) : (
              <input
                ref={input}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                placeholder={say(C.whisper, locale)}
                className="min-w-0 flex-1 bg-transparent px-2 text-[14.5px] outline-none placeholder:text-white/40"
              />
            )}
            {running ? (
              <button onClick={cancel} className="rounded-full border border-white/20 px-4 py-2 text-[13px] text-white/80 hover:border-white/50">
                {say(C.stop, locale)}
              </button>
            ) : (
              <button onClick={send} disabled={!text.trim() || busy} className="rounded-full bg-gold px-5 py-2 text-[13.5px] font-semibold text-night transition hover:bg-[#dcc394] disabled:opacity-40">
                {say(C.send, locale)}
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
