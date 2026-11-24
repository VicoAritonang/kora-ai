"use client";
// Landing chapter for the Saudi market: the Umrah in four steps, the talbiyah
// in Arabic, and two ways on — the full guide or planning straight away.
import { motion } from "motion/react";
import Link from "next/link";
import { useLocale } from "@/i18n";
import { Kicker, Reveal } from "@/components/ui";
import { guides, TALBIYAH } from "@/lib/guide";
import { useLaunchKora } from "@/features/orb/useLaunch";

export function UmrahChapter() {
  const { locale } = useLocale();
  const g = guides[locale];
  const launch = useLaunchKora();
  return (
    <section className="pattern-star relative overflow-hidden bg-paper py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="grid gap-10 md:grid-cols-[1fr_1.1fr] md:items-end">
          <Reveal>
            <Kicker>{g.chapterKicker}</Kicker>
            <h2 className="font-display text-[clamp(2.2rem,5vw,4rem)] font-semibold leading-[1]">{g.chapterTitle}</h2>
            <p className="mt-4 max-w-xl text-muted">{g.chapterBody}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <figure className="rounded-[28px] border border-gold/30 bg-night px-6 py-6 text-center text-white shadow-[0_30px_60px_-35px_rgba(7,29,31,.6)]">
              <p lang="ar" dir="rtl" className="font-arabic text-[clamp(1.25rem,2.6vw,1.9rem)] leading-[1.9] text-gold">
                {TALBIYAH}
              </p>
              <figcaption className="mt-3 text-xs uppercase tracking-[.22em] text-white/55">{g.duas[0]!.when}</figcaption>
            </figure>
          </Reveal>
        </div>

        <ol className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {g.steps.map((s, i) => (
            <motion.li
              key={s.n}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10% 0px" }}
              transition={{ delay: i * 0.12, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="group relative flex flex-col overflow-hidden rounded-[26px] border border-line bg-card p-6 shadow-[0_18px_30px_-22px_rgba(19,32,27,.35)]"
            >
              <span className="absolute -right-6 -top-6 grid h-24 w-24 place-items-center rounded-full bg-brand-soft font-display text-4xl font-semibold text-brand/40" aria-hidden>
                {s.n}
              </span>
              <p lang="ar" dir="rtl" className="font-arabic text-3xl leading-tight text-brand">
                {s.arabic}
              </p>
              <p className="mt-2 text-[11px] font-bold uppercase tracking-[.22em] text-gold">{s.name}</p>
              <h3 className="mt-1 font-display text-xl font-semibold leading-snug">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
            </motion.li>
          ))}
        </ol>

        <Reveal delay={0.2} className="mt-10 flex flex-wrap items-center gap-3">
          <button onClick={() => launch(g.ctaPrompt)} className="rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white transition hover:bg-brand-deep">
            {g.ctaButton}
          </button>
          <Link href="/guide" className="rounded-full border border-ink/15 px-6 py-3 text-sm font-semibold transition hover:bg-ink hover:text-paper">
            {g.readGuide} →
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
