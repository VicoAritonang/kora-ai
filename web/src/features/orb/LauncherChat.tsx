"use client";
// Rihla's panel on story pages: no conversation yet. The first message
// creates one and moves the traveller into its live workspace.
import { motion } from "motion/react";
import Link from "next/link";
import { useT } from "@/i18n";
import { Arrow } from "@/components/ui";
import { Composer } from "@/features/chat/Composer";
import { Orb } from "./Orb";
import { useOrb } from "./store";
import { useLaunchKora } from "./useLaunch";

export function LauncherChat() {
  const t = useT();
  const launch = useLaunchKora();
  const { launching, launchError } = useOrb();
  return (
    <>
      <div className="thin-scroll flex-1 overflow-y-auto px-6 pb-6 pt-10">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
          <Orb mode={launching ? "thinking" : "idle"} size={52} />
          <h2 className="mt-6 font-display text-[30px] leading-[1.08] tracking-[-0.025em]">{launching ? t.orb.launching : t.welcomeTitle}</h2>
          <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{t.welcomeBody}</p>
        </motion.div>
        {!launching && (
          <div className="mt-8">
            <p className="eyebrow mb-1 text-muted">{t.lux.tryAsking}</p>
            <ul className="divide-y divide-line border-y border-line">
              {t.examples.map((e, i) => (
                <motion.li key={e} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.06 }}>
                  <button onClick={() => launch(e)} className="group flex w-full items-center justify-between gap-4 py-3.5 text-left text-[14.5px] text-ink-soft transition hover:text-ink">
                    <span>{e}</span>
                    <Arrow className="text-brass" />
                  </button>
                </motion.li>
              ))}
            </ul>
          </div>
        )}
        {launchError && <p className="mt-5 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">{launchError}</p>}
        <Link href="/trips" onClick={() => useOrb.getState().setOpen(false)} className="group mt-8 inline-flex items-center gap-2 text-[13px] font-medium text-muted transition hover:text-ink">
          <span className="link-line">{t.orb.myTrips}</span>
          <Arrow />
        </Link>
      </div>
      <Composer busy={launching} onSend={launch} autoFocus />
    </>
  );
}
