"use client";
import { motion } from "motion/react";
import Link from "next/link";
import type { Journey } from "@/lib/journeys";
import { useT } from "@/i18n";
import { Arrow } from "@/components/ui";
import { Backdrop } from "@/components/scene/Backdrop";

/** Editorial journey card: a tall still, then the story set beneath it. */
export function JourneyCard({ j, index = 0, tone = "light" }: { j: Journey; index?: number; tone?: "light" | "dark" }) {
  const t = useT();
  const dark = tone === "dark";
  return (
    <motion.article
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-8% 0px" }}
      transition={{ duration: 1, delay: (index % 3) * 0.12, ease: [0.22, 1, 0.36, 1] }}
    >
      <Link href={`/journeys/${j.slug}`} className="group block">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[18px] bg-night">
          <div className="absolute inset-0 transition duration-[1.6s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.05]">
            <Backdrop variant={j.scene} time={j.chapters[0]?.time ?? "dusk"} grade="soft" compact />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-night/70 via-transparent to-night/20" />
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-5">
            <span className="eyebrow !text-[10px] text-white/85">{j.kicker}</span>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
            <div className="flex flex-wrap gap-1.5">
              {j.mood.slice(0, 3).map((m) => (
                <span key={m} className="rounded-full border border-white/25 bg-night/20 px-2.5 py-1 text-[11px] text-white/85 backdrop-blur-sm">
                  {m}
                </span>
              ))}
            </div>
            <span className="grid h-10 w-10 shrink-0 translate-y-2 place-items-center rounded-full bg-paper text-ink opacity-0 transition duration-500 group-hover:translate-y-0 group-hover:opacity-100">
              <Arrow />
            </span>
          </div>
        </div>
        <div className="mt-6">
          <p className={`font-mono text-[11px] uppercase tracking-[.16em] ${dark ? "text-gold" : "text-brass"}`}>
            {t.journey.season} · {j.season}
          </p>
          <h3 className={`mt-3 font-display text-[28px] leading-[1.08] tracking-[-0.025em] ${dark ? "text-white" : "text-ink"}`}>{j.title}</h3>
          <p className={`mt-3 line-clamp-2 text-[15px] leading-relaxed ${dark ? "text-white/60" : "text-muted"}`}>{j.tagline}</p>
          <span className={`mt-4 inline-flex items-center gap-2 text-[13.5px] font-medium ${dark ? "text-white" : "text-ink"}`}>
            <span className="link-line">{t.journey.read}</span>
            <Arrow />
          </span>
        </div>
      </Link>
    </motion.article>
  );
}
