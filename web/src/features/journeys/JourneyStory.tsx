"use client";
// A journey told as one day passing: the still stays pinned while the
// chapters scroll over it, and the light moves from dawn to night with the
// reader's progress. The last chapter hands the journey to Rihla.
import { motion, useScroll, useSpring, useTransform } from "motion/react";
import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { useJourneys } from "./useJourneys";
import { useT } from "@/i18n";
import { Arrow, Kicker, buttonClass } from "@/components/ui";
import { Backdrop } from "@/components/scene/Backdrop";
import { Orb } from "@/features/orb/Orb";
import { useOrb } from "@/features/orb/store";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { useTimedNudge } from "@/features/orb/useNudge";
import { JourneyCard } from "./JourneyCard";
import { dayPlanHref, type Plan } from "@/features/explore/dayplan";
import { isSaudi } from "@/lib/market";

export function JourneyStory({ slug }: { slug: string }) {
  const t = useT();
  const journeys = useJourneys();
  const j = journeys.find((x) => x.slug === slug);
  const launch = useLaunchKora();
  const launching = useOrb((s) => s.launching);
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const time = useSpring(scrollYProgress, { stiffness: 60, damping: 20 });
  const bar = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);

  useTimedNudge(
    j
      ? {
          id: `journey:${j.slug}`,
          text: t.orb.nudges.journey(j.city),
          chips: [
            { label: t.orb.chips.plan, onPick: () => launch(j.prompt) },
            { label: t.orb.chips.cheaper, onPick: () => launch(j.prompt + t.prompts.cheaper) },
          ],
        }
      : null,
    7000,
  );

  if (!j) {
    return (
      <div className="grid min-h-screen place-items-center bg-night text-white">
        <div className="text-center">
          <p className="font-display text-4xl">{t.journey.notFound}</p>
          <Link href="/journeys" className={`${buttonClass("light")} mt-8`}>
            {t.journey.back}
          </Link>
        </div>
      </div>
    );
  }
  const others = journeys.filter((x) => x.slug !== j.slug).slice(0, 3);
  // Saudi journeys in the two holy cities open day by day on the 3D map.
  const plan: Plan | null =
    isSaudi && /makkah|madinah/i.test(j.city)
      ? { title: j.title, days: j.chapters.map((c) => ({ label: c.day, title: c.title, body: c.body, time: c.time, acts: c.places })) }
      : null;

  return (
    <>
      <div ref={ref} className="relative bg-night text-white">
        <div className="sticky top-0 h-screen overflow-hidden">
          <Backdrop variant={j.scene} progress={time} />
          <div className="absolute inset-0 bg-gradient-to-r from-night/80 via-night/30 to-transparent" />
          <motion.div className="absolute left-0 top-[68px] h-px bg-gold" style={{ width: bar }} />
        </div>

        <nav className="fixed right-5 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-4 md:flex" aria-label={t.journeyChapters}>
          {j.chapters.map((c, i) => (
            <a key={c.day} href={`#ch-${i}`} className="group flex items-center gap-3" aria-label={c.title}>
              <span className={`font-mono text-[10.5px] uppercase tracking-[.14em] transition ${active === i ? "text-white" : "text-transparent group-hover:text-white/60"}`}>{c.day}</span>
              <span className={`block h-px transition-all duration-500 ${active === i ? "w-8 bg-gold" : "w-4 bg-white/40"}`} />
            </a>
          ))}
        </nav>

        <div className="relative -mt-[100vh]">
          <section className="flex min-h-screen items-end pb-24">
            <div className="mx-auto w-full max-w-[88rem] px-5 md:px-10">
              <Link href="/journeys" className="group mb-10 flex w-fit items-center gap-2 text-[13px] font-medium text-white/65 transition hover:text-white">
                <Arrow className="rotate-180" />
                <span className="link-line">{t.journey.back}</span>
              </Link>
              <Kicker light>{j.kicker}</Kicker>
              <h1 className="max-w-[16ch] font-display text-[clamp(3rem,7.5vw,7.25rem)] leading-[.94] tracking-[-0.035em]">
                {j.title.split(" ").map((w, i) => (
                  <Fragment key={`${j.slug}-${i}`}>
                    {i > 0 && " "}
                    <motion.span className="inline-block" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06, duration: 1, ease: [0.22, 1, 0.36, 1] }}>
                      {w}
                    </motion.span>
                  </Fragment>
                ))}
              </h1>
              <motion.p className="mt-7 max-w-xl text-[18px] leading-[1.65] text-white/75" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 1 }}>
                {j.tagline}
              </motion.p>
              <motion.dl className="mt-12 grid max-w-3xl grid-cols-1 divide-white/15 border-y border-white/15 sm:grid-cols-3 sm:divide-x" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.9 }}>
                {[
                  [t.journey.season, j.season],
                  [t.canvas.trip.nights, t.journey.nights(j.nights)],
                  [t.journey.bestFor, j.bestFor],
                ].map(([k, v]) => (
                  <div key={k} className="py-4 sm:px-6 sm:first:pl-0">
                    <dt className="eyebrow !text-[10px] text-white/45">{k}</dt>
                    <dd className="mt-2 text-[15px]">{v}</dd>
                  </div>
                ))}
              </motion.dl>
              {plan && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1, duration: 0.9 }}>
                  <Link href={dayPlanHref(plan, 0)} className={`${buttonClass("glass")} mt-8`}>
                    {t.explore.day.cta} <Arrow />
                  </Link>
                </motion.div>
              )}
            </div>
          </section>

          {j.chapters.map((c, i) => (
            <motion.section key={c.day} id={`ch-${i}`} className="flex min-h-screen items-center py-24" onViewportEnter={() => setActive(i)} viewport={{ amount: 0.5 }}>
              <div className={`mx-auto flex w-full max-w-[88rem] px-5 md:px-10 ${i % 2 ? "md:justify-end" : ""}`}>
                <motion.article
                  className="glass-dark relative max-w-[34rem] rounded-[22px] border border-white/12 p-8 md:p-11"
                  initial={{ opacity: 0, y: 50 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className="font-mono text-[11px] uppercase tracking-[.18em] text-gold">
                    {c.day} <span className="text-white/30">· {String(i + 1).padStart(2, "0")}/{String(j.chapters.length).padStart(2, "0")}</span>
                  </p>
                  <h2 className="mt-5 font-display text-[clamp(2rem,3.2vw,2.9rem)] leading-[1.05] tracking-[-0.025em]">{c.title}</h2>
                  <p className="mt-5 text-[16px] leading-[1.75] text-white/75">{c.body}</p>
                  <p className="eyebrow mt-8 !text-[10px] text-white/40">{t.journey.places}</p>
                  <ul className="mt-3 divide-y divide-white/10 border-t border-white/10">
                    {c.places.map((p, k) => (
                      <motion.li key={p} className="flex items-center gap-4 py-3 text-[14.5px] text-white/85" initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.3 + k * 0.1 }}>
                        <span className="h-1.5 w-1.5 shrink-0 rotate-45 bg-gold" />
                        {p}
                      </motion.li>
                    ))}
                  </ul>
                  {plan && (
                    <Link
                      href={dayPlanHref(plan, i)}
                      className="mt-6 inline-flex items-center gap-2 rounded-full border border-gold/50 px-4 py-2 text-[13px] font-medium text-white transition hover:bg-gold hover:text-night"
                    >
                      {t.explore.day.ctaDay(c.day)} <Arrow />
                    </Link>
                  )}
                </motion.article>
              </div>
            </motion.section>
          ))}

          <section className="flex min-h-screen items-center py-24" onPointerEnter={() => setActive(-1)}>
            <div className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 text-center">
              <motion.div initial={{ scale: 0.7, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}>
                <Orb size={72} mode={launching ? "thinking" : "idle"} />
              </motion.div>
              <h2 className="mt-10 font-display text-[clamp(2.6rem,6vw,5rem)] italic leading-[1] tracking-[-0.03em]">{t.journey.plan}</h2>
              <p className="mt-6 max-w-lg text-[17px] leading-[1.7] text-white/70">{t.journey.planBody}</p>
              <div className="mt-10 flex flex-wrap justify-center gap-3">
                <button onClick={() => launch(j.prompt)} disabled={launching} className={buttonClass("light", "lg")}>
                  {launching ? t.orb.launching : t.orb.chips.plan} <Arrow />
                </button>
                <button onClick={() => launch(j.prompt + t.prompts.cheaper)} disabled={launching} className={buttonClass("glass", "lg")}>
                  {t.orb.chips.cheaper}
                </button>
              </div>
              <blockquote className="mx-auto mt-10 max-w-md border-l border-gold/50 pl-5 text-left text-[14px] italic leading-relaxed text-white/55">“{j.prompt}”</blockquote>
            </div>
          </section>
        </div>
      </div>

      <section className="grain bg-paper py-28">
        <div className="mx-auto max-w-[88rem] px-5 md:px-10">
          <div className="mb-14 flex items-end justify-between gap-6">
            <h2 className="font-display text-[clamp(2.2rem,4vw,3.6rem)] leading-none tracking-[-0.03em]">{t.journey.next}</h2>
            <Link href="/journeys" className={buttonClass("outline")}>
              {t.journey.back} <Arrow />
            </Link>
          </div>
          <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((o, i) => (
              <JourneyCard key={o.slug} j={o} index={i} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
