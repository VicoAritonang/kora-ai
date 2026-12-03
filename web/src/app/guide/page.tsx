"use client";
// The Umrah guide (Saudi market): the four rites, the words said along the
// way, the miqats, the seasons, packing and adab — then the hand-off to
// Rihla. Content lives in lib/guide.ts. Set like a well-made book: a
// contents rail on the left, generous measure, Arabic given its own scale.
import { motion } from "motion/react";
import { useLocale } from "@/i18n";
import { Arrow, Kicker, Reveal, buttonClass } from "@/components/ui";
import { Backdrop } from "@/components/scene/Backdrop";
import { PageHero } from "@/components/scene/PageHero";
import { guides, TALBIYAH } from "@/lib/guide";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { useTimedNudge } from "@/features/orb/useNudge";

export default function GuidePage() {
  const { locale } = useLocale();
  const g = guides[locale];
  const launch = useLaunchKora();
  useTimedNudge({ id: "guide:page", text: g.ctaBody, chips: [{ label: g.ctaButton, onPick: () => launch(g.ctaPrompt) }] }, 7000);

  const toc = [
    ["rites", g.stepsTitle],
    ["duas", g.duasTitle],
    ["miqat", g.miqatTitle],
    ["seasons", g.seasonsTitle],
    ["pack", g.packTitle],
    ["adab", g.etiquetteTitle],
  ] as const;

  return (
    <>
      <PageHero
        variant="makkah"
        time="dawn"
        kicker={g.kicker}
        title={g.title}
        body={g.intro}
        aside={
          <p lang="ar" dir="rtl" className="max-w-sm text-right font-arabic text-[22px] leading-[2] text-white/80">
            {TALBIYAH}
          </p>
        }
      />

      <div className="grain bg-paper">
        <div className="mx-auto grid max-w-[88rem] gap-12 px-5 py-24 md:px-10 md:py-32 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-20">
          <nav className="hidden lg:block" aria-label={g.kicker}>
            <ol className="sticky top-28 space-y-3 border-l border-line pl-5">
              {toc.map(([id, label], i) => (
                <li key={id}>
                  <a href={`#${id}`} className="group flex gap-3 text-[13.5px] text-muted transition hover:text-ink">
                    <span className="font-mono text-[11px] text-brass">{String(i + 1).padStart(2, "0")}</span>
                    <span className="link-line">{label}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="min-w-0">
            <section id="rites" className="scroll-mt-28">
              <Kicker>{g.stepsTitle}</Kicker>
              <ol className="border-t border-ink/15">
                {g.steps.map((s, i) => (
                  <motion.li
                    key={s.n}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-10% 0px" }}
                    transition={{ delay: i * 0.05, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    className="grid gap-6 border-b border-ink/15 py-12 md:grid-cols-[140px_minmax(0,1fr)_auto] md:gap-10"
                  >
                    <p className="font-mono text-[11px] uppercase tracking-[.2em] text-brass">
                      {String(s.n).padStart(2, "0")} · {s.name}
                    </p>
                    <div>
                      <h3 className="font-display text-[clamp(1.75rem,2.8vw,2.5rem)] leading-[1.08] tracking-[-0.025em]">{s.title}</h3>
                      <p className="mt-4 max-w-2xl text-[16px] leading-[1.8] text-ink-soft">{s.body}</p>
                      <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                        {s.points.map((p) => (
                          <li key={p} className="flex gap-3 text-[14.5px] leading-relaxed text-muted">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rotate-45 bg-brass-line" aria-hidden />
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <p lang="ar" dir="rtl" className="order-first font-arabic text-[52px] leading-none text-ink md:order-none">
                      {s.arabic}
                    </p>
                  </motion.li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>

      <section id="duas" className="relative scroll-mt-20 overflow-hidden bg-night py-28 text-white md:py-36">
        <div className="mx-auto max-w-5xl px-5 md:px-10">
          <Reveal>
            <Kicker light>{g.duasTitle}</Kicker>
          </Reveal>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {g.duas.map((d, i) => (
              <Reveal key={d.when} delay={i * 0.06}>
                <figure className="py-12 md:py-16">
                  <figcaption className="font-mono text-[11px] uppercase tracking-[.18em] text-gold">{d.when}</figcaption>
                  <p lang="ar" dir="rtl" className="mt-8 font-arabic text-[clamp(1.6rem,3.2vw,2.5rem)] leading-[2] text-white">
                    {d.arabic}
                  </p>
                  <p className="mt-8 font-display text-[19px] italic leading-relaxed text-white/80">{d.latin}</p>
                  <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-white/55">{d.meaning}</p>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="grain bg-paper py-28 md:py-36">
        <div className="mx-auto grid max-w-[88rem] gap-20 px-5 md:px-10 lg:grid-cols-2">
          <Reveal>
            <div id="miqat" className="scroll-mt-28">
              <Kicker>{g.miqatTitle}</Kicker>
              <p className="max-w-lg text-[16px] leading-[1.75] text-muted">{g.miqatBody}</p>
              <table className="mt-10 w-full text-left">
                <tbody className="divide-y divide-line border-y border-line">
                  {g.miqats.map((m) => (
                    <tr key={m.name} className="align-top">
                      <th scope="row" className="w-[42%] py-5 pr-4 font-display text-[21px] font-normal leading-tight">
                        {m.name}
                        <span className="mt-1 block font-mono text-[10.5px] uppercase tracking-[.14em] text-brass">{m.place}</span>
                      </th>
                      <td className="py-5 text-[14.5px] leading-relaxed text-muted">{m.who}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div id="seasons" className="scroll-mt-28">
              <Kicker>{g.seasonsTitle}</Kicker>
              <ul className="divide-y divide-line border-y border-line">
                {g.seasons.map((s) => (
                  <li key={s.name} className="py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-display text-[21px] leading-tight">{s.name}</p>
                      <p className="font-mono text-[10.5px] uppercase tracking-[.14em] text-brass">{s.when}</p>
                    </div>
                    <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{s.note}</p>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="pattern-star bg-paper-deep py-28 md:py-36">
        <div className="mx-auto grid max-w-[88rem] gap-20 px-5 md:px-10 lg:grid-cols-2">
          <Reveal>
            <div id="pack" className="scroll-mt-28">
              <Kicker>{g.packTitle}</Kicker>
              <ul className="divide-y divide-ink/10 border-y border-ink/10">
                {g.pack.map((p) => (
                  <li key={p} className="flex items-start gap-4 py-4 text-[15px] leading-relaxed">
                    <span className="mt-1 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[4px] border border-brass text-brass" aria-hidden>
                      <svg width="10" height="8" viewBox="0 0 10 8">
                        <path d="M1 4l2.5 2.5L9 1" stroke="currentColor" strokeWidth="1.3" fill="none" />
                      </svg>
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div id="adab" className="scroll-mt-28">
              <Kicker>{g.etiquetteTitle}</Kicker>
              <ul className="divide-y divide-ink/10 border-y border-ink/10">
                {g.etiquette.map((p) => (
                  <li key={p} className="flex items-start gap-4 py-4 text-[15px] leading-relaxed">
                    <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-brass" aria-hidden />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
        <p className="mx-auto mt-20 max-w-3xl px-5 text-center text-[12.5px] leading-relaxed text-muted">{g.disclaimer}</p>
      </section>

      <section className="relative overflow-hidden bg-night py-36 text-white md:py-44">
        <Backdrop variant="madinah" time="night" />
        <div className="absolute inset-0 bg-night/50" />
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-5 text-center">
          <h2 className="font-display text-[clamp(2.6rem,6vw,5rem)] italic leading-[1] tracking-[-0.03em]">{g.ctaTitle}</h2>
          <p className="mt-6 text-[17px] leading-relaxed text-white/75">{g.ctaBody}</p>
          <button onClick={() => launch(g.ctaPrompt)} className={`${buttonClass("light", "lg")} mt-10`}>
            {g.ctaButton} <Arrow />
          </button>
        </div>
      </section>
    </>
  );
}
