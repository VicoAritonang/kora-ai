"use client";
// Landing chapter for the Saudi market: the Umrah in its four rites (a real
// sequence, so it is numbered), the talbiyah in Arabic, and two ways on —
// the full guide or planning straight away.
import { motion } from "motion/react";
import Link from "next/link";
import { useLocale } from "@/i18n";
import { Arrow, Kicker, Reveal, buttonClass } from "@/components/ui";
import { guides, TALBIYAH } from "@/lib/guide";
import { useLaunchKora } from "@/features/orb/useLaunch";

export function UmrahChapter() {
  const { locale } = useLocale();
  const g = guides[locale];
  const launch = useLaunchKora();
  return (
    <section className="relative overflow-hidden bg-paper-deep py-28 md:py-40">
      <div className="mx-auto max-w-[88rem] px-5 md:px-10">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-end">
          <Reveal>
            <Kicker>{g.chapterKicker}</Kicker>
            <h2 className="font-display text-[clamp(2.5rem,5vw,4.8rem)] leading-[1] tracking-[-0.03em]">{g.chapterTitle}</h2>
            <p className="mt-6 max-w-xl text-[16px] leading-[1.75] text-muted">{g.chapterBody}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <figure className="border-l border-brass-line pl-6 md:pl-10">
              <p lang="ar" dir="rtl" className="font-arabic text-[clamp(1.35rem,2.4vw,2rem)] leading-[2] text-ink">
                {TALBIYAH}
              </p>
              <figcaption className="eyebrow mt-4 text-brass">{g.duas[0]!.when}</figcaption>
            </figure>
          </Reveal>
        </div>

        <ol className="mt-20 grid border-t border-ink/15 sm:grid-cols-2 lg:grid-cols-4">
          {g.steps.map((s, i) => (
            <motion.li
              key={s.n}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-10% 0px" }}
              transition={{ delay: i * 0.1, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex flex-col border-b border-ink/15 py-8 sm:pr-8 lg:border-b-0 lg:border-r lg:px-8 lg:first:pl-0 lg:last:border-r-0"
            >
              <p className="font-mono text-[11px] tracking-[.2em] text-brass">
                {String(s.n).padStart(2, "0")} · {s.name}
              </p>
              <p lang="ar" dir="rtl" className="mt-8 text-left font-arabic text-[44px] leading-none text-ink">
                {s.arabic}
              </p>
              <h3 className="mt-8 font-display text-[24px] leading-[1.15] tracking-[-0.02em]">{s.title}</h3>
              <p className="mt-3 text-[14.5px] leading-[1.7] text-muted">{s.body}</p>
            </motion.li>
          ))}
        </ol>

        <Reveal delay={0.2} className="mt-14 flex flex-wrap items-center gap-3">
          <button onClick={() => launch(g.ctaPrompt)} className={buttonClass("primary", "lg")}>
            {g.ctaButton} <Arrow />
          </button>
          <Link href="/guide" className={buttonClass("outline", "lg")}>
            {g.readGuide}
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
