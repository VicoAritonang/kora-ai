"use client";
// The opening of every secondary page: a graded still, a mono eyebrow, a
// Bodoni headline set low on the frame, and an optional aside on the right.
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Kicker } from "@/components/ui";
import { Backdrop } from "./Backdrop";
import type { SceneTime, SceneVariant } from "./Scene";

export function PageHero({
  variant,
  time = "dusk",
  kicker,
  title,
  body,
  aside,
  height = "tall",
  children,
}: {
  variant: SceneVariant;
  time?: SceneTime;
  kicker: string;
  title: string;
  body?: string;
  aside?: ReactNode;
  height?: "tall" | "short";
  children?: ReactNode;
}) {
  return (
    <section className={`relative overflow-hidden bg-night text-white ${height === "tall" ? "min-h-[78svh]" : "min-h-[58svh]"}`}>
      <motion.div className="absolute inset-0" initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.8, ease: [0.22, 1, 0.36, 1] }}>
        <Backdrop variant={variant} time={time} drift priority />
      </motion.div>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,14,11,.8)_0%,rgba(15,14,11,.35)_55%,rgba(15,14,11,.1)_100%)]" />
      <div className={`relative mx-auto flex max-w-[88rem] flex-col justify-end px-5 pb-14 pt-36 md:px-10 md:pb-20 ${height === "tall" ? "min-h-[78svh]" : "min-h-[58svh]"}`}>
        <div className="grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 1.1, ease: [0.22, 1, 0.36, 1] }}>
            <Kicker light>{kicker}</Kicker>
            <h1 className="max-w-[18ch] font-display text-[clamp(2.8rem,6.4vw,6.25rem)] leading-[.96] tracking-[-0.035em] [font-variation-settings:'opsz'_96]">{title}</h1>
            {body && <p className="mt-7 max-w-[36rem] text-[16px] leading-[1.75] text-white/72 md:text-[17px]">{body}</p>}
            {children}
          </motion.div>
          {aside && (
            <motion.div className="hidden lg:block" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8, duration: 1 }}>
              {aside}
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}
