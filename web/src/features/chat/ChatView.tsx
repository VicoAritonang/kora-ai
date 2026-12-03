"use client";
// Chat inside Rihla's panel. Text and canvas actions go through the shared
// conversation context; live narration and tool progress come from the
// workspace store (NDJSON stream). Rihla writes on the page, unboxed, like a
// letter; the traveller's words sit in quiet marble pills.
import { useMutation, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { api, type Message } from "@/lib/api/client";
import { useShallow } from "zustand/react/shallow";
import { useWorkspace, type View } from "@/lib/workspace/store";
import { useT } from "@/i18n";
import { Arrow } from "@/components/ui";
import { Orb } from "@/features/orb/Orb";
import { useOrb } from "@/features/orb/store";
import { useConversation } from "@/features/workspace/ConversationContext";
import { AGENT } from "@/lib/market";
import { Composer } from "./Composer";

/** Moves the stage to a chapter; on phones also closes the panel so it shows. */
function useJump() {
  const setView = useWorkspace((s) => s.setView);
  return (v: View) => {
    setView(v);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) useOrb.getState().setOpen(false);
  };
}

export function ChatView() {
  const t = useT();
  const { conversationId, busy, error, sendText, cancel } = useConversation();
  const msgs = useQuery({ queryKey: ["messages", conversationId], queryFn: () => api.messages(conversationId) });
  const { live, status, narration, tools, phase, reconnecting, runError, pulse, focusReason, view } = useWorkspace(
    useShallow((s) => ({
      live: s.live,
      status: s.status,
      narration: s.narration,
      tools: s.tools,
      phase: s.ws?.phase?.label ?? null,
      reconnecting: s.reconnecting,
      runError: s.error,
      pulse: s.pulse,
      focusReason: s.focusReason,
      view: s.view,
    })),
  );
  const jump = useJump();
  const bottom = useRef<HTMLDivElement>(null);
  const items = msgs.data?.items ?? [];
  const running = live && status === "running";
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items.length, narration.length, tools.length]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AnimatePresence>
        {running && pulse > 0 && focusReason && (
          <motion.button
            key={pulse}
            onClick={() => jump(view)}
            className="mx-4 mt-3 flex items-center gap-2.5 rounded-full bg-night py-1.5 pl-1.5 pr-4 text-left text-xs font-medium text-white md:hidden"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <Orb size={20} mode="acting" />
            <span className="flex-1 truncate">{focusReason}</span>
            <span className="text-gold">{t.stage.see} →</span>
          </motion.button>
        )}
      </AnimatePresence>
      <div className="thin-scroll flex-1 overflow-y-auto px-5 py-5">
        {items.length === 0 && !busy && <Welcome onPick={sendText} />}
        {items.map((m, i) => (
          <MessageRow key={m.id} m={m} latest={i === items.length - 1} onOption={sendText} />
        ))}
        {running && (
          <motion.div className="my-5" aria-live="polite" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <Speaker mode="thinking" label={phase ?? t.lux.working} />
            <div className="mt-3 pl-[38px]">
              {reconnecting && <p className="mb-2 text-xs text-est">{t.errors.network}</p>}
              {tools.length > 0 && (
                <ul className="relative space-y-2.5 border-l border-line pl-4 text-[13.5px]">
                  <AnimatePresence initial={false}>
                    {tools.map((s, i) => (
                      <motion.li key={i} className="relative flex items-start gap-2.5" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}>
                        <span className={`absolute -left-[21.5px] top-[3px] grid h-[11px] w-[11px] place-items-center rounded-full border bg-paper ${s.done ? (s.ok ? "border-live bg-live" : "border-ink/25") : "border-brass"}`}>
                          {!s.done && <span className="h-[5px] w-[5px] animate-pulse rounded-full bg-brass" />}
                        </span>
                        <span className="min-w-0">
                          <span className={s.done ? "text-muted" : "font-medium text-ink"}>{s.label}</span>
                          {s.summary && <span className="mt-0.5 block font-mono text-[11px] text-muted">{s.summary}</span>}
                        </span>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
              {narration && (
                <div className="mt-4 text-ink">
                  <Markdown text={narration} />
                  <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-brass" />
                </div>
              )}
            </div>
          </motion.div>
        )}
        {live && status === "failed" && runError && <p className="my-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">{runError}</p>}
        {error && <p className="my-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
        <div ref={bottom} />
      </div>
      <Composer busy={busy} onSend={sendText} onCancel={running ? cancel : undefined} autoFocus />
    </div>
  );
}

/** Rihla's byline above what it says. */
function Speaker({ mode = "done", label }: { mode?: "done" | "thinking" | "idle"; label?: string | null }) {
  return (
    <div className="flex items-center gap-2.5">
      <Orb size={26} mode={mode} />
      <span className="font-display text-[15px] leading-none">{AGENT}</span>
      {label && <span className="eyebrow truncate !text-[10px] text-brass">{label}</span>}
    </div>
  );
}

function Welcome({ onPick }: { onPick: (s: string) => void }) {
  const t = useT();
  return (
    <div className="pb-4 pt-6">
      <Orb size={48} />
      <h2 className="mt-5 font-display text-[28px] leading-[1.1] tracking-[-0.025em]">{t.welcomeTitle}</h2>
      <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{t.welcomeBody}</p>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {t.examples.map((e) => (
          <li key={e}>
            <button onClick={() => onPick(e)} className="group flex w-full items-center justify-between gap-4 py-3.5 text-left text-[14.5px] text-ink-soft transition hover:text-ink">
              {e}
              <Arrow className="text-brass" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="prose-kora text-[15px]">
      {/* No raw HTML, no images (exfiltration), links only to http(s). */}
      <ReactMarkdown
        disallowedElements={["img", "script", "iframe"]}
        components={{
          a: ({ href, children }) =>
            href && /^https?:\/\//.test(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-ink underline decoration-brass-line decoration-1 underline-offset-[3px] hover:decoration-ink">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function MessageRow({ m, latest, onOption }: { m: Message; latest: boolean; onOption: (s: string) => void }) {
  const t = useT();
  const jump = useJump();
  const b = m.blocks ?? {};
  if (m.role === "user") {
    if (b.action) {
      return (
        <motion.div className="my-4 flex justify-end" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
          <span className="inline-flex max-w-[90%] items-center gap-2 rounded-full border border-brass-line bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink">
            <span className="h-1.5 w-1.5 rotate-45 bg-brass" aria-hidden />
            {b.action.label ?? m.content}
          </span>
        </motion.div>
      );
    }
    return (
      <motion.div className="my-4 flex justify-end" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
        <div className="max-w-[86%] whitespace-pre-wrap rounded-[18px] rounded-br-[6px] bg-paper-deep px-4 py-2.5 text-[15px] leading-relaxed text-ink">{m.content}</div>
      </motion.div>
    );
  }
  const notice = m.role === "notice";
  return (
    <motion.div className="my-5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Speaker mode={notice ? "idle" : "done"} />
      <div className={`mt-2.5 pl-[38px] ${notice ? "" : ""}`}>
        <div className={notice ? "rounded-xl border border-est/20 bg-est-soft px-4 py-3" : ""}>
          <Markdown text={m.content} />
        </div>
        {b.notices?.map((n) => (
          <p key={n} className="mt-3 rounded-xl border border-est/20 bg-est-soft px-3.5 py-2.5 text-xs leading-relaxed text-est">
            {n}
          </p>
        ))}
        {latest && b.clarification?.options && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {b.clarification.options.map((o) => (
              <button key={o} onClick={() => onOption(o)} className="rounded-full border border-ink/15 px-3.5 py-1.5 text-[13px] font-medium text-ink transition hover:border-ink hover:bg-ink hover:text-paper">
                {o}
              </button>
            ))}
          </div>
        )}
        {((b.packages?.length ?? 0) > 0 || (b.destinations?.length ?? 0) > 0) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {(b.packages?.length ?? 0) > 0 && (
              <button className="group inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-medium text-paper transition hover:bg-brand-deep" onClick={() => jump("packages")}>
                {t.canvas.views.packages} <Arrow />
              </button>
            )}
            {(b.destinations?.length ?? 0) > 0 && (
              <button className="group inline-flex h-9 items-center gap-2 rounded-full border border-ink/15 px-4 text-[13px] font-medium transition hover:border-ink" onClick={() => jump("destinations")}>
                {t.destinations} <Arrow />
              </button>
            )}
          </div>
        )}
        <Feedback messageId={m.id} />
      </div>
    </motion.div>
  );
}

function Thumb({ down = false }: { down?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden style={down ? { transform: "rotate(180deg)" } : undefined}>
      <path d="M5 7v7H2.5V7H5zm0 0l3-5.5c1.2 0 2 .8 2 2V6h3.2c.9 0 1.5.8 1.3 1.7l-1.1 5c-.2.8-.8 1.3-1.6 1.3H5" strokeLinejoin="round" />
    </svg>
  );
}

function Feedback({ messageId }: { messageId: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  const fb = useMutation({ mutationFn: (rating: 1 | -1) => api.feedback({ message_id: messageId, rating }), onSuccess: () => setDone(true) });
  if (done) return <p className="mt-3 font-mono text-[10.5px] text-muted">{t.thanks}</p>;
  return (
    <div className="mt-3 flex gap-1 text-muted/70">
      <button className="grid h-7 w-7 place-items-center rounded-full transition hover:bg-ink/5 hover:text-ink" aria-label={t.helpful} title={t.helpful} onClick={() => fb.mutate(1)}>
        <Thumb />
      </button>
      <button className="grid h-7 w-7 place-items-center rounded-full transition hover:bg-ink/5 hover:text-ink" aria-label={t.notHelpful} title={t.notHelpful} onClick={() => fb.mutate(-1)}>
        <Thumb down />
      </button>
    </div>
  );
}
