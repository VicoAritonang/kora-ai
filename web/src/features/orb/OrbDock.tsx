"use client";
// Rihla's dock: the floating seal, its proactive note, and the concierge
// panel it opens. `panel` is the chat body: a launcher on story pages, the
// live ChatView in a conversation workspace. The element marked
// data-orb-anchor is where focus "comets" start when Rihla moves the page.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { useLocale, useT } from "@/i18n";
import { CloseIcon } from "@/components/ui";
import { Orb } from "./Orb";
import { useOrb, type OrbMode } from "./store";
import { AGENT } from "@/lib/market";

export function OrbDock({ mode, caption, panel }: { mode: OrbMode; caption?: string | null; panel: ReactNode }) {
  const t = useT();
  const { open, setOpen, toggle, nudge, dismissNudge } = useOrb();
  const shown: OrbMode = mode === "idle" && nudge ? "nudge" : mode;
  const { locale } = useLocale();
  // A nudge is written in the language it was shown in; drop it on a switch
  // (without marking it seen) so the page can show it again, translated.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    useOrb.setState({ nudge: null });
  }, [locale]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && useOrb.getState().open) setOpen(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen, toggle]);

  const working = mode === "thinking" || mode === "acting";

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.aside
            key="panel"
            aria-label={t.orb.panel}
            className="fixed inset-x-0 bottom-0 top-[68px] z-50 flex flex-col overflow-hidden border-line bg-paper shadow-[0_40px_100px_-30px_rgba(15,14,11,.55)] md:inset-x-auto md:bottom-4 md:right-4 md:top-[84px] md:w-[430px] md:rounded-[22px] md:border"
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            style={{ transformOrigin: "bottom right" }}
          >
            <header className="flex items-center gap-3.5 border-b border-line bg-card/70 px-5 py-3.5">
              <span data-orb-anchor>
                <Orb mode={shown} size={38} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[21px] leading-none tracking-[-0.02em]">{AGENT}</p>
                <AnimatePresence mode="wait">
                  <motion.p
                    key={caption ?? "ready"}
                    className={`mt-1.5 flex items-center gap-1.5 truncate font-mono text-[10.5px] uppercase tracking-[.12em] ${working ? "text-brass" : "text-muted"}`}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                  >
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${working ? "animate-pulse bg-brass" : "bg-live"}`} />
                    <span className="truncate">{caption ?? t.orb.ready}</span>
                  </motion.p>
                </AnimatePresence>
              </div>
              <kbd className="hidden rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted md:inline">Ctrl K</kbd>
              <button onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-full border border-line text-muted transition hover:border-ink/40 hover:text-ink" aria-label={t.close}>
                <CloseIcon />
              </button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col">{panel}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!open && nudge && (
          <motion.div
            key={nudge.id}
            role="status"
            className="fixed bottom-[92px] right-4 z-50 w-[min(340px,calc(100vw-32px))] md:bottom-[104px] md:right-6"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", damping: 26, stiffness: 280 }}
            style={{ transformOrigin: "bottom right" }}
          >
            <div className="relative rounded-[18px] border border-line bg-card p-5 shadow-[0_30px_70px_-28px_rgba(15,14,11,.5)]">
              <button onClick={dismissNudge} className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full text-muted transition hover:bg-ink/5 hover:text-ink" aria-label={t.close}>
                <CloseIcon size={10} />
              </button>
              <p className="eyebrow mb-2.5 flex items-center gap-2 text-brass">
                <span className="h-px w-5 bg-brass-line" />
                {AGENT}
              </p>
              <Typed text={nudge.text} />
              {nudge.chips && nudge.chips.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {nudge.chips.map((c, i) => (
                    <motion.button
                      key={c.label}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.5 + i * 0.08 }}
                      onClick={() => {
                        dismissNudge();
                        c.onPick();
                      }}
                      className="rounded-full border border-ink/15 px-3 py-1.5 text-left text-[12.5px] font-medium text-ink transition hover:border-ink hover:bg-ink hover:text-paper"
                    >
                      {c.label}
                    </motion.button>
                  ))}
                </div>
              )}
              <button onClick={() => setOpen(true)} className="group mt-4 inline-flex items-center gap-2 text-[12.5px] font-medium text-muted transition hover:text-ink">
                <span className="link-line">{t.orb.reply}</span>
                <svg width="12" height="8" viewBox="0 0 16 10" fill="none" aria-hidden className="transition group-hover:translate-x-0.5">
                  <path d="M0 5h14.5M10.5 1l4 4-4 4" stroke="currentColor" strokeWidth="1.3" />
                </svg>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!open && (
          <motion.div
            key="fab"
            className="fixed bottom-4 right-4 z-50 flex items-center gap-2.5 md:bottom-6 md:right-6"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
          >
            <AnimatePresence>
              {caption && (mode === "thinking" || mode === "acting" || mode === "done") && (
                <motion.span
                  key={caption}
                  className="hidden max-w-[280px] truncate rounded-full border border-line bg-card px-4 py-2.5 font-mono text-[11px] uppercase tracking-[.1em] text-ink shadow-lg sm:block"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                >
                  {caption}
                </motion.span>
              )}
            </AnimatePresence>
            <motion.button
              data-orb-anchor
              onClick={() => setOpen(true)}
              aria-label={t.orb.open}
              title={t.orb.open}
              className="rounded-full ring-1 ring-gold/30 ring-offset-4 ring-offset-transparent"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.95 }}
              animate={shown === "nudge" ? { y: [0, -5, 0] } : { y: 0 }}
              transition={shown === "nudge" ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" } : undefined}
            >
              <Orb mode={shown} size={58} />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** Reveals the note word by word, as if Rihla is speaking. */
function Typed({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <p className="pr-5 text-[15px] leading-[1.6] text-ink">
      {words.map((w, i) => (
        <motion.span key={i} initial={{ opacity: 0, filter: "blur(3px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={{ delay: i * 0.03, duration: 0.35 }}>
          {w}{" "}
        </motion.span>
      ))}
    </p>
  );
}
