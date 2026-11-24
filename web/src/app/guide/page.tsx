"use client";
// The Umrah guide (Saudi market): the four steps, the words said along the
// way, the miqats, the seasons, packing and adab — then the hand-off to
// Rihla. Content lives in lib/guide.ts.
import { motion } from "motion/react";
import { useLocale } from "@/i18n";
import { Kicker, Reveal } from "@/components/ui";
import { Scene } from "@/components/scene/Scene";
import { guides } from "@/lib/guide";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { useTimedNudge } from "@/features/orb/useNudge";

export default function GuidePage() {
  const { locale } = useLocale();
  const g = guides[locale];
  const launch = useLaunchKora();
  useTimedNudge({ id: "guide:page", text: g.ctaBody, chips: [{ label: g.ctaButton, onPick: () => launch(g.ctaPrompt) }] }, 7000);

  return (
    <>
      <section className="relative h-[66vh] min-h-[480px] overflow-hidden bg-night text-white">
        <Scene variant="makkah" time="dawn" petals />
        <div className="absolute inset-0 bg-gradient-to-b from-night/40 via-night/10 to-paper" />
        <div className="relative mx-auto flex h-full max-w-7xl flex-col justify-center px-4 pt-16 md:px-8">
          <Reveal>
            <Kicker light>{g.kicker}</Kicker>
            <h1 className="max-w-3xl font-display text-[clamp(2.6rem,6.5vw,5.5rem)] font-semibold leading-[.95]">{g.title}</h1>
            <p className="mt-5 max-w-2xl text-white/85">{g.intro}</p>
          </Reveal>
        </div>
      </section>

      <section className="pattern-star bg-paper pb-24">
        <div className="mx-auto max-w-5xl px-4 md:px-8">
          <h2 className="mb-8 font-display text-3xl font-semibold md:text-4xl">{g.stepsTitle}</h2>
          <ol className="relative space-y-6 border-l-2 border-dashed border-gold/50 pl-6 md:pl-10">
            {g.steps.map((s, i) => (
              <motion.li
                key={s.n}
                initial={{ opacity: 0, x: 24 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-10% 0px" }}
                transition={{ delay: i * 0.08, duration: 0.6 }}
                className="relative rounded-[24px] border border-line bg-card p-6 shadow-[0_16px_30px_-24px_rgba(19,32,27,.4)] md:p-8"
              >
                <span className="absolute -left-[39px] top-7 grid h-7 w-7 place-items-center rounded-full bg-brand text-xs font-bold text-white md:-left-[55px]">{s.n}</span>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[.22em] text-gold">{s.name}</p>
                    <h3 className="font-display text-2xl font-semibold">{s.title}</h3>
                  </div>
                  <p lang="ar" dir="rtl" className="font-arabic text-3xl text-brand">
                    {s.arabic}
                  </p>
                </div>
                <p className="mt-3 leading-relaxed text-ink-soft">{s.body}</p>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {s.points.map((p) => (
                    <li key={p} className="flex gap-2 text-sm text-muted">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-gold" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      <section className="relative overflow-hidden bg-night py-24 text-white">
        <div className="mx-auto max-w-5xl px-4 md:px-8">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold md:text-4xl">{g.duasTitle}</h2>
          </Reveal>
          <div className="mt-10 space-y-6">
            {g.duas.map((d, i) => (
              <Reveal key={d.when} delay={i * 0.08}>
                <figure className="rounded-[24px] border border-white/10 bg-white/[.04] p-6 md:p-8">
                  <figcaption className="text-[11px] font-bold uppercase tracking-[.22em] text-gold">{d.when}</figcaption>
                  <p lang="ar" dir="rtl" className="mt-4 font-arabic text-[clamp(1.4rem,3vw,2.1rem)] leading-[1.9] text-white">
                    {d.arabic}
                  </p>
                  <p className="mt-4 italic text-white/80">{d.latin}</p>
                  <p className="mt-2 text-sm text-white/60">{d.meaning}</p>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-paper py-24">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 md:grid-cols-2 md:px-8">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold">{g.miqatTitle}</h2>
            <p className="mt-3 text-muted">{g.miqatBody}</p>
            <ul className="mt-6 divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-card">
              {g.miqats.map((m) => (
                <li key={m.name} className="px-5 py-4">
                  <p className="font-semibold">
                    {m.name} <span className="font-normal text-muted">· {m.place}</span>
                  </p>
                  <p className="text-sm text-muted">{m.who}</p>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1}>
            <h2 className="font-display text-3xl font-semibold">{g.seasonsTitle}</h2>
            <ul className="mt-6 space-y-3">
              {g.seasons.map((s) => (
                <li key={s.name} className="rounded-[20px] border border-line bg-card px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold">{s.name}</p>
                    <p className="text-xs font-bold uppercase tracking-wider text-brand">{s.when}</p>
                  </div>
                  <p className="mt-1 text-sm text-muted">{s.note}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="pattern-star bg-paper-deep py-24">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 md:grid-cols-2 md:px-8">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold">{g.packTitle}</h2>
            <ul className="mt-6 space-y-3">
              {g.pack.map((p) => (
                <li key={p} className="flex items-start gap-3 rounded-2xl bg-card px-4 py-3 shadow-sm">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 border-brand text-[10px] text-brand" aria-hidden>
                    ✓
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1}>
            <h2 className="font-display text-3xl font-semibold">{g.etiquetteTitle}</h2>
            <ul className="mt-6 space-y-3">
              {g.etiquette.map((p) => (
                <li key={p} className="flex items-start gap-3 rounded-2xl bg-card px-4 py-3 shadow-sm">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rotate-45 bg-gold" aria-hidden />
                  {p}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
        <p className="mx-auto mt-12 max-w-3xl px-4 text-center text-xs text-muted">{g.disclaimer}</p>
      </section>

      <section className="relative overflow-hidden bg-night py-28 text-white">
        <Scene variant="madinah" time="night" petals />
        <div className="absolute inset-0 bg-night/45" />
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <h2 className="font-display text-[clamp(2.4rem,6vw,4.5rem)] font-semibold italic leading-none">{g.ctaTitle}</h2>
          <p className="mt-5 text-lg text-white/80">{g.ctaBody}</p>
          <button onClick={() => launch(g.ctaPrompt)} className="mt-8 rounded-full bg-gold px-7 py-3.5 text-base font-semibold text-night transition hover:bg-white">
            {g.ctaButton}
          </button>
        </div>
      </section>
    </>
  );
}
