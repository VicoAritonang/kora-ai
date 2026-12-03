"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useT } from "@/i18n";
import { PageHero } from "@/components/scene/PageHero";
import { JourneyCard } from "@/features/journeys/JourneyCard";
import { useJourneys } from "@/features/journeys/useJourneys";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { useTimedNudge } from "@/features/orb/useNudge";
import { destinations, scenes } from "@/lib/market";

const filters = ["all", ...destinations.map((d) => d.code)];
const names: Record<string, string> = Object.fromEntries(destinations.map((d) => [d.code, d.name]));

export default function JourneysPage() {
  const t = useT();
  const launch = useLaunchKora();
  const journeys = useJourneys();
  const [f, setF] = useState<string>("all");
  const list = journeys.filter((j) => f === "all" || j.code === f);
  useTimedNudge(
    {
      id: "journeys:list",
      text: t.orb.nudges.journeys,
      chips: [
        { label: t.orb.chips.budget15, onPick: () => launch(t.examples[0]!) },
        { label: t.orb.chips.family, onPick: () => launch(journeys[3]!.prompt) },
      ],
    },
    6000,
  );
  return (
    <>
      <PageHero variant={scenes.journeys} time="night" kicker={t.journey.listKicker} title={t.journey.listTitle} body={t.journey.listBody} />
      <section className="grain bg-paper pb-36">
        <div className="glass sticky top-[68px] z-20 border-b border-line">
          <div className="no-scrollbar mx-auto flex max-w-[88rem] items-center gap-8 overflow-x-auto px-5 md:px-10" role="tablist" aria-label={t.journey.listKicker}>
            {filters.map((x) => (
              <button key={x} role="tab" aria-selected={f === x} onClick={() => setF(x)} className={`relative shrink-0 py-4 text-[14px] font-medium transition ${f === x ? "text-ink" : "text-muted hover:text-ink"}`}>
                {x === "all" ? t.journey.all : names[x]}
                <span className="ml-1.5 font-mono text-[10px] text-muted">{x === "all" ? journeys.length : journeys.filter((j) => j.code === x).length}</span>
                {f === x && <motion.span layoutId="journey-filter" className="absolute inset-x-0 bottom-0 h-px bg-ink" transition={{ type: "spring", damping: 30, stiffness: 380 }} />}
              </button>
            ))}
          </div>
        </div>
        <div className="mx-auto max-w-[88rem] px-5 pt-16 md:px-10">
          <motion.div layout className="grid gap-x-8 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {list.map((j, i) => (
                <motion.div key={j.slug} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                  <JourneyCard j={j} index={i} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>
    </>
  );
}
