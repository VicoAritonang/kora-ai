"use client";
// The landing page, told in a few unhurried chapters: the hero (the Haram at
// night, rendered from Niyvaru's own 3D model, and the trip sentence), the
// 3D explorer, curated journeys, how Rihla works, the Umrah in four rites,
// honest numbers, and the final ask. Rihla speaks up as chapters come into
// view.
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useT } from "@/i18n";
import { Arrow, Kicker, Reveal, buttonClass } from "@/components/ui";
import { Backdrop } from "@/components/scene/Backdrop";
import { Scene } from "@/components/scene/Scene";
import { AGENT, isSaudi, scenes } from "@/lib/market";
import { UmrahChapter } from "@/features/guide/UmrahChapter";
import { Orb } from "@/features/orb/Orb";
import { useOrb } from "@/features/orb/store";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { useSectionNudge, useTimedNudge } from "@/features/orb/useNudge";
import { JourneyCard } from "@/features/journeys/JourneyCard";
import { useJourneys } from "@/features/journeys/useJourneys";
import { DepartureBoard } from "@/features/tickets/DepartureBoard";
import { TripSentence } from "./TripSentence";

export function Landing() {
  return (
    <>
      <Hero />
      {isSaudi && <ExploreChapter />}
      <JourneysChapter />
      <HowItWorks />
      {isSaudi ? <UmrahChapter /> : <BoardChapter />}
      <HonestyChapter />
      <FinalChapter />
    </>
  );
}

// ------------------------------------------------------------------- hero --
function Hero() {
  const t = useT();
  const launch = useLaunchKora();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const fade = useTransform(scrollYProgress, [0, 0.6], [1, 0]);
  const lift = useTransform(scrollYProgress, [0, 1], [0, -80]);
  const sink = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const hero = scenes.hero[0]!;

  useTimedNudge(
    {
      id: "landing:hero",
      text: t.orb.nudges.hero,
      chips: [
        { label: t.orb.chips.budget15, onPick: () => launch(t.examples[0]!) },
        { label: t.orb.chips.budget25, onPick: () => launch(t.prompts.budget25) },
      ],
    },
    6500,
  );

  return (
    <section ref={ref} className="relative min-h-[100svh] overflow-hidden bg-night text-white">
      <motion.div className="absolute inset-0" style={{ y: sink }}>
        <motion.div className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}>
          <Backdrop variant={hero.v} time={isSaudi ? "night" : hero.time} drift priority />
        </motion.div>
      </motion.div>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,14,11,.82)_0%,rgba(15,14,11,.45)_45%,rgba(15,14,11,.1)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-night" />

      <motion.div style={{ opacity: fade, y: lift }} className="relative mx-auto flex min-h-[100svh] max-w-[88rem] flex-col px-5 pb-8 pt-28 md:px-10 md:pt-[124px]">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 1 }}>
          <Kicker light>{t.landing.heroKicker}</Kicker>
        </motion.div>
        <h1 className="max-w-[15ch] font-display text-[clamp(3rem,5.7vw,6.4rem)] font-normal leading-[.95] tracking-[-0.035em] [font-variation-settings:'opsz'_96]">
          {t.landing.heroTitle.map((line, k) => (
            <span key={k} className="block overflow-hidden pb-[.06em]">
              <motion.span
                className={`block ${k === t.landing.heroTitle.length - 1 ? "italic text-gold" : ""}`}
                initial={{ y: "105%" }}
                animate={{ y: 0 }}
                transition={{ delay: 0.35 + k * 0.12, duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>
        <motion.p className="mt-6 max-w-[40rem] text-[16px] leading-[1.7] text-white/75" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 1 }}>
          {t.landing.heroBody}
        </motion.p>

        <div className="mt-auto grid items-end gap-8 pt-8 lg:grid-cols-[minmax(0,46rem)_1fr]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 1, ease: [0.22, 1, 0.36, 1] }}>
            {isSaudi ? (
              <TripSentence />
            ) : (
              <div className="flex flex-wrap gap-3">
                <button onClick={() => useOrb.getState().setOpen(true)} className={buttonClass("light", "lg")}>
                  {t.landing.start} <Arrow />
                </button>
                <a href="#journeys" className={buttonClass("glass", "lg")}>
                  {t.landing.explore}
                </a>
              </div>
            )}
          </motion.div>
          {isSaudi && (
            <motion.figure className="hidden justify-self-end pb-24 pr-2 text-right lg:block" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6, duration: 1 }}>
              <p lang="ar" dir="rtl" className="font-arabic text-[44px] leading-none text-white/85">
                {hero.native}
              </p>
              <figcaption className="mt-4 space-y-1.5 font-mono text-[10.5px] uppercase tracking-[.16em] text-white/50">
                <p>{t.lux.heroCaption}</p>
                <p className="text-white/35">21.4225° N · 39.8262° E</p>
                <Link href="/explore?city=MAK&time=night" className="group mt-3 inline-flex items-center gap-2 text-gold transition hover:text-white">
                  <span className="link-line">{t.lux.heroWalk}</span> <Arrow />
                </Link>
              </figcaption>
            </motion.figure>
          )}
        </div>
      </motion.div>
    </section>
  );
}

// ------------------------------------------------------------ 3D chapter --
/** Saudi only: the door to the 3D explorer, for travellers still dreaming. */
function ExploreChapter() {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  useSectionNudge(ref, { id: "landing:explore", text: t.explore.nudge });
  const facts = t.lux.exploreFacts;
  return (
    <section ref={ref} className="relative bg-night pb-28 pt-10 text-white md:pb-40">
      <div className="mx-auto grid max-w-[88rem] gap-14 px-5 md:px-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-20">
        <Reveal>
          <Kicker light>{t.explore.chapter.kicker}</Kicker>
          <h2 className="font-display text-[clamp(2.5rem,4.8vw,4.6rem)] leading-[1] tracking-[-0.03em]">{t.explore.chapter.title}</h2>
          <p className="mt-6 max-w-md text-[16px] leading-[1.75] text-white/70">{t.explore.chapter.body}</p>
          <dl className="mt-10 divide-y divide-white/10 border-y border-white/10">
            {facts.map(([n, l]) => (
              <div key={l} className="flex items-baseline justify-between gap-6 py-4">
                <dt className="text-[14px] text-white/60">{l}</dt>
                <dd className="font-display text-[28px] leading-none tnum">{n}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/explore" className={buttonClass("light", "lg")}>
              {t.explore.chapter.cta} <Arrow />
            </Link>
            <Link href="/explore?city=MED&tour=madinah" className={buttonClass("glass", "lg")}>
              {t.explore.tourStart}
            </Link>
          </div>
        </Reveal>
        <Reveal delay={0.15}>
          <Link href="/explore?city=MED" className="group relative block aspect-[4/3] overflow-hidden rounded-[22px] ring-1 ring-white/10">
            <div className="absolute inset-0 transition duration-[1.6s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.04]">
              <Backdrop variant="madinah" time="dawn" grade="soft" />
            </div>
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6 md:p-8">
              <div>
                <p lang="ar" dir="rtl" className="font-arabic text-3xl text-white/90">
                  المسجد النبوي
                </p>
                <p className="mt-1 font-mono text-[10.5px] uppercase tracking-[.16em] text-white/60">{t.lux.exploreCaption}</p>
              </div>
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10 backdrop-blur transition group-hover:bg-paper group-hover:text-ink">
                <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden>
                  <path d="M1 1l12 7-12 7z" fill="currentColor" />
                </svg>
              </span>
            </div>
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

// --------------------------------------------------------------- journeys --
function JourneysChapter() {
  const t = useT();
  const journeys = useJourneys();
  const launch = useLaunchKora();
  const ref = useRef<HTMLElement>(null);
  useSectionNudge(ref, {
    id: "landing:journeys",
    text: t.orb.nudges.journeys,
    chips: [
      { label: t.prompts.osaka5, onPick: () => launch(journeys[0]!.prompt) },
      { label: t.prompts.kyotoAutumn, onPick: () => launch(journeys[1]!.prompt) },
    ],
  });
  return (
    <section id="journeys" ref={ref} className="grain scroll-mt-16 bg-paper py-28 md:py-40">
      <div className="mx-auto max-w-[88rem] px-5 md:px-10">
        <div className="mb-14 grid gap-8 md:mb-20 md:grid-cols-[1fr_auto] md:items-end">
          <Reveal className="max-w-3xl">
            <Kicker>{t.landing.ch1}</Kicker>
            <h2 className="font-display text-[clamp(2.5rem,5vw,4.8rem)] leading-[1] tracking-[-0.03em]">{t.landing.ch1Title}</h2>
            <p className="mt-6 max-w-xl text-[16px] leading-[1.75] text-muted">{t.landing.ch1Body}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <Link href="/journeys" className={buttonClass("outline", "md")}>
              {t.landing.seeAll} <Arrow />
            </Link>
          </Reveal>
        </div>
        <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {journeys.slice(0, 3).map((j, i) => (
            <JourneyCard key={j.slug} j={j} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}

// ----------------------------------------------------------- how it works --
function HowItWorks() {
  const t = useT();
  const [step, setStep] = useState(0);
  return (
    <section className="relative bg-night text-white">
      <div className="mx-auto max-w-[88rem] px-5 pt-28 md:px-10 md:pt-40">
        <Reveal className="max-w-3xl">
          <Kicker light>{t.landing.ch2}</Kicker>
          <h2 className="font-display text-[clamp(2.5rem,5vw,4.8rem)] leading-[1] tracking-[-0.03em]">{t.landing.ch2Title}</h2>
        </Reveal>
      </div>
      <div className="mx-auto grid max-w-[88rem] gap-10 px-5 md:grid-cols-2 md:px-10">
        <div className="sticky top-16 z-10 flex h-[54vh] items-center bg-night py-4 md:top-0 md:h-screen md:bg-transparent">
          <StepVisual step={step} />
        </div>
        <ol className="relative z-0 pb-[16vh]">
          {t.landing.steps.map((s, i) => (
            <motion.li key={s.title} className="flex min-h-[70vh] items-center md:min-h-screen" onViewportEnter={() => setStep(i)} viewport={{ amount: 0.6 }}>
              <div className={`transition duration-700 ${step === i ? "opacity-100" : "opacity-25"}`}>
                <p className="font-mono text-[12px] tracking-[.2em] text-gold">
                  {String(i + 1).padStart(2, "0")} <span className="text-white/30">/ {String(t.landing.steps.length).padStart(2, "0")}</span>
                </p>
                <h3 className="mt-5 font-display text-[clamp(2rem,3.4vw,3.2rem)] leading-[1.04] tracking-[-0.025em]">{s.title}</h3>
                <p className="mt-5 max-w-md text-[17px] leading-[1.75] text-white/65">{s.body}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const mockTiers = [
  { id: "hemat", bar: [46, 34, 10] },
  { id: "seimbang", bar: [52, 30, 10] },
  { id: "nyaman", bar: [58, 28, 10] },
];

function StepVisual({ step }: { step: number }) {
  const t = useT();
  return (
    <div className="relative w-full overflow-hidden rounded-[22px] border border-white/10 bg-night-soft p-5 shadow-[0_50px_90px_-40px_rgba(0,0,0,.9)] md:p-7">
      <div className="mb-6 flex items-center justify-between border-b border-white/10 pb-4">
        <span className="flex items-center gap-2.5">
          <Orb size={22} mode={step === 1 ? "thinking" : step === 3 ? "acting" : "idle"} />
          <span className="font-display text-[16px]">{AGENT}</span>
        </span>
        <span className="eyebrow !text-[10px] text-white/35">{t.landing.illustration}</span>
      </div>
      <div className="relative h-[34vh] md:h-[380px]">
        <AnimatePresence mode="wait">
          <motion.div key={step} className="absolute inset-0" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
            {step === 0 && <MockChat />}
            {step === 1 && <MockSearch />}
            {step === 2 && <MockPackages highlight={false} />}
            {step === 3 && <MockPackages highlight />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function MockChat() {
  const t = useT();
  const chips = t.mock.chips;
  return (
    <div className="flex h-full flex-col justify-center gap-7">
      <motion.div className="ml-auto max-w-[85%] rounded-[18px] rounded-br-[6px] bg-paper px-5 py-3.5 text-[15px] text-ink" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        {t.mock.chat}
      </motion.div>
      <div>
        <p className="eyebrow mb-3 !text-[10px] text-white/40">{t.lux.understood}</p>
        <div className="flex flex-wrap gap-2">
          {chips.map((c, i) => (
            <motion.span
              key={c}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + i * 0.22, duration: 0.5 }}
              className={`rounded-full px-3.5 py-1.5 font-mono text-[11.5px] ${i === chips.length - 1 ? "border border-dashed border-gold/60 text-gold" : "border border-white/15 text-white/90"}`}
            >
              {c}
            </motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

function MockSearch() {
  const t = useT();
  const rows = t.mock.flights;
  return (
    <div className="flex h-full flex-col justify-center">
      <p className="eyebrow mb-4 !text-[10px] text-gold">{t.mock.searching}</p>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {rows.map(([code, name, info], i) => (
          <motion.li key={code} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.3, duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="flex items-center gap-4 py-3.5">
            <span className="w-9 font-mono text-[12px] text-gold">{code}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px]">{name}</p>
              <p className="font-mono text-[11px] text-white/45">
                {t.mock.route} · {info}
              </p>
            </div>
            <span className="rounded-full border border-[#6fbf9c]/40 px-2 py-0.5 font-mono text-[9.5px] tracking-[.14em] text-[#8fd3b4]">LIVE</span>
          </motion.li>
        ))}
        <motion.li initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.2, duration: 0.6 }} className="flex items-center gap-4 py-3.5">
          <span className="w-9 font-mono text-[12px] text-gold">HTL</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px]">{t.mock.hotelName}</p>
            <p className="font-mono text-[11px] text-white/45">{t.mock.hotel}</p>
          </div>
        </motion.li>
      </ul>
    </div>
  );
}

function MockPackages({ highlight }: { highlight: boolean }) {
  const t = useT();
  return (
    <div className="relative grid h-full grid-cols-3 items-end gap-3">
      {mockTiers.map((p, i) => {
        const on = highlight && p.id === "seimbang";
        return (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: highlight && !on ? 0.4 : 1, y: 0, scale: on ? 1.04 : 1 }}
            transition={{ delay: highlight ? 0.8 : i * 0.15, type: "spring", damping: 20 }}
            className={`relative flex h-[86%] flex-col rounded-[16px] border p-4 ${on ? "border-gold bg-paper text-ink" : "border-white/12 bg-white/[.03]"}`}
          >
            {on && (
              <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[.12em] text-night">
                {t.mock.pick}
              </motion.span>
            )}
            <p className={`eyebrow !text-[9.5px] ${on ? "text-brass" : "text-white/50"}`}>{t.tiers[p.id]}</p>
            <p className="mt-3 font-display text-[22px] leading-none tnum md:text-[28px]">{t.mock.totals[i]}</p>
            <div className={`mt-auto flex h-1 overflow-hidden rounded-full ${on ? "bg-ink/10" : "bg-white/10"}`}>
              <motion.span className="bg-[#6fbf9c]" initial={{ width: 0 }} animate={{ width: `${p.bar[0]}%` }} transition={{ delay: 0.4 + i * 0.15, duration: 0.9 }} />
              <motion.span className="bg-[#d9a55c]" initial={{ width: 0 }} animate={{ width: `${p.bar[1]}%` }} transition={{ delay: 0.6 + i * 0.15, duration: 0.9 }} />
              <motion.span className="bg-gold/60" initial={{ width: 0 }} animate={{ width: `${p.bar[2]}%` }} transition={{ delay: 0.8 + i * 0.15, duration: 0.9 }} />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------- board (Japan market) --
function BoardChapter() {
  const t = useT();
  const launch = useLaunchKora();
  const ref = useRef<HTMLElement>(null);
  useSectionNudge(ref, {
    id: "landing:board",
    text: t.orb.nudges.board,
    chips: [{ label: t.orb.chips.checkTickets, onPick: () => launch(t.prompts.march) }],
  });
  return (
    <section ref={ref} className="relative overflow-hidden bg-night pb-28 pt-8 text-white md:pb-36">
      <div className="absolute inset-x-0 bottom-0 h-[60%] opacity-40">
        <Scene variant={scenes.board} time="night" parallax={false} />
      </div>
      <div className="relative mx-auto max-w-[88rem] px-5 md:px-10">
        <Reveal className="mb-10 max-w-2xl">
          <Kicker light>{t.landing.ch3}</Kicker>
          <h2 className="font-display text-[clamp(2.4rem,5vw,4.4rem)] leading-[1] tracking-[-0.03em]">{t.landing.ch3Title}</h2>
          <p className="mt-5 text-white/65">{t.landing.ch3Body}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <DepartureBoard limit={6} />
        </Reveal>
        <Reveal delay={0.2} className="mt-8">
          <Link href="/tickets" className={buttonClass("light", "md")}>
            {t.landing.seeTickets} <Arrow />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

// --------------------------------------------------------------- honesty --
function HonestyChapter() {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  useSectionNudge(ref, { id: "landing:honest", text: t.orb.nudges.honest });
  const bars = [
    { k: "live", w: 52, c: "bg-live" },
    { k: "est", w: 30, c: "bg-est" },
    { k: "buf", w: 10, c: "bg-brass-line" },
  ];
  return (
    <section ref={ref} className="grain bg-paper py-28 md:py-40">
      <div className="mx-auto grid max-w-[88rem] gap-16 px-5 md:px-10 lg:grid-cols-[1fr_1fr] lg:gap-24">
        <Reveal>
          <Kicker>{t.landing.ch4}</Kicker>
          <h2 className="font-display text-[clamp(2.5rem,5vw,4.8rem)] leading-[1] tracking-[-0.03em]">{t.landing.ch4Title}</h2>
          <p className="mt-6 max-w-lg text-[17px] leading-[1.75] text-muted">{t.landing.ch4Body}</p>
        </Reveal>
        <Reveal delay={0.15} className="self-center">
          <figure className="rounded-[22px] border border-line bg-card p-7 shadow-[0_40px_80px_-50px_rgba(22,20,15,.45)] md:p-10">
            <div className="flex items-baseline justify-between border-b border-line pb-5">
              <p className="eyebrow text-muted">
                {t.mock.packageLabel} · {t.landing.illustration}
              </p>
              <p className="font-display text-[40px] leading-none tnum">{t.mock.totals[1]}</p>
            </div>
            <div className="mt-7 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
              {bars.map((b, i) => (
                <motion.span key={b.k} className={`${b.c} rounded-full`} initial={{ width: 0 }} whileInView={{ width: `${b.w}%` }} viewport={{ once: true }} transition={{ delay: 0.3 + i * 0.25, duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
              ))}
            </div>
            <ul className="mt-8 divide-y divide-line">
              {t.landing.legend.map(([k, label, body], i) => (
                <motion.li key={k} className="flex gap-4 py-4 first:pt-0 last:pb-0" initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.6 + i * 0.15 }}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rotate-45 ${bars[i]!.c}`} />
                  <div>
                    <p className="text-[15px] font-medium">{label}</p>
                    <p className="mt-1 text-[14px] leading-relaxed text-muted">{body}</p>
                  </div>
                </motion.li>
              ))}
            </ul>
          </figure>
        </Reveal>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ final --
function FinalChapter() {
  const t = useT();
  const launch = useLaunchKora();
  const [text, setText] = useState("");
  const launching = useOrb((s) => s.launching);
  return (
    <section className="relative overflow-hidden bg-night py-36 text-white md:py-48">
      <Backdrop variant={scenes.final} time="night" />
      <div className="absolute inset-0 bg-night/55" />
      <div className="relative mx-auto flex max-w-3xl flex-col items-center px-5 text-center">
        <Reveal>
          <Orb size={64} mode={launching ? "thinking" : "idle"} />
        </Reveal>
        <Reveal delay={0.1}>
          <h2 className="mt-10 font-display text-[clamp(2.8rem,6.5vw,6rem)] italic leading-[.98] tracking-[-0.035em]">{t.landing.finalTitle}</h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-6 text-[17px] text-white/70">{t.landing.finalBody}</p>
        </Reveal>
        <Reveal delay={0.3} className="mt-10 w-full">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) launch(text);
            }}
            className="glass-dark flex items-center gap-2 rounded-full border border-white/20 p-1.5 pl-6 transition focus-within:border-gold/70"
          >
            <label htmlFor="final-ask" className="sr-only">
              {t.placeholder}
            </label>
            <input id="final-ask" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.placeholder} maxLength={4000} className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-white outline-none placeholder:text-white/40 focus-visible:outline-none" />
            <button type="submit" disabled={launching || !text.trim()} className="group inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-paper px-6 text-[14px] font-medium text-ink transition hover:bg-white disabled:opacity-40">
              {t.send} <Arrow />
            </button>
          </form>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {t.examples.map((e) => (
              <button key={e} onClick={() => launch(e)} className="rounded-full border border-white/15 px-4 py-2 text-[13px] text-white/75 transition hover:border-gold hover:text-white">
                {e}
              </button>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
