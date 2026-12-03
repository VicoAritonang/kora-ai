"use client";
// Rihla's answer, as a letter rather than a chat bubble: the traveller's
// own words quoted small beside it, Rihla's reply set like a page of a
// fine travel journal (it writes itself while Rihla speaks), a question
// when Rihla needs one, and the changes that can be made in one touch.
// The conversation so far folds away underneath.
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { useShallow } from "zustand/react/shallow";
import { api, type Workspace } from "@/lib/api/client";
import { useWorkspace } from "@/lib/workspace/store";
import { useLocale } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { say } from "@/features/lite/pack";
import { useConversation } from "@/features/workspace/ConversationContext";
import { C } from "./copy";

export function Letter({ ws }: { ws: Workspace | null }) {
  const { locale } = useLocale();
  const { conversationId, sendText, sendAction, busy } = useConversation();
  const { narration, live, status } = useWorkspace(useShallow((s) => ({ narration: s.narration, live: s.live, status: s.status })));
  const msgs = useQuery({ queryKey: ["messages", conversationId], queryFn: () => api.messages(conversationId) });
  const items = msgs.data?.items ?? [];
  const lastUser = [...items].reverse().find((m) => m.role === "user");
  const lastRihla = [...items].reverse().find((m) => m.role === "assistant");
  const writing = live && status === "running";
  const text = writing ? narration : narration || lastRihla?.content || "";
  const ask = ws?.clarification?.question ? ws.clarification : null;
  const [history, setHistory] = useState(false);
  if (!text && !ask && !writing) return null;

  return (
    <section id="letter" className="grain relative scroll-mt-16 bg-paper text-ink">
      <div className="mx-auto grid max-w-[80rem] gap-10 px-5 py-20 md:grid-cols-[17rem_minmax(0,1fr)] md:gap-16 md:px-12 md:py-28">
        {/* The traveller's words, and the signature. */}
        <aside className="md:pt-3">
          <p className="font-mono text-[10.5px] uppercase tracking-[.22em] text-brass">{say(C.letterKicker, locale)}</p>
          {lastUser && (
            <figure className="mt-6 border-l border-brass-line pl-4">
              <figcaption className="font-mono text-[10px] uppercase tracking-[.18em] text-muted">{say(C.youWrote, locale)}</figcaption>
              <blockquote className="mt-2 line-clamp-[8] font-display text-[16px] italic leading-relaxed text-ink-soft">“{lastUser.content}”</blockquote>
            </figure>
          )}
          <div className="mt-8 flex items-center gap-3">
            <Orb size={40} mode={writing ? "thinking" : "idle"} />
            <span className="text-[13px] leading-snug text-muted">{say(C.signature, locale)}</span>
          </div>
        </aside>

        <div className="min-w-0">
          {/* The letter, as it is written. */}
          {text ? (
            <motion.div
              key={lastRihla?.id ?? "live"}
              className="letter max-w-[44rem] font-display text-[clamp(1.15rem,1.55vw,1.38rem)] leading-[1.75] text-ink-soft [&_p+p]:mt-6 [&_strong]:font-normal [&_strong]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_ol]:space-y-2 [&_ul]:space-y-2"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            >
              <ReactMarkdown>{text}</ReactMarkdown>
              {writing && <span className="story-caret text-brass">▍</span>}
            </motion.div>
          ) : (
            <p className="flex items-center gap-3 text-[15px] text-muted">
              <Orb size={22} mode="thinking" /> {say(C.working, locale)}…
            </p>
          )}

          {/* A question, when Rihla needs one. */}
          <AnimatePresence>
            {ask && !writing && (
              <motion.div className="mt-10 max-w-[44rem] rounded-[24px] bg-night p-6 text-white md:p-8" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <p className="flex items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[.2em] text-gold">
                  <Orb size={20} mode="acting" /> {say(C.asks, locale)}
                </p>
                <p className="mt-4 font-display text-[24px] leading-snug">{ask.question}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {(ask.options ?? []).map((o) => (
                    <button key={o} disabled={busy} onClick={() => sendText(o)} className="rounded-full border border-white/25 px-4 py-2 text-[14px] transition hover:border-gold hover:bg-gold hover:text-night disabled:opacity-50">
                      {o}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* One touch. */}
          {!writing && (ws?.suggestions.length ?? 0) > 0 && (
            <div className="mt-12 max-w-[44rem] border-t border-line pt-6">
              <p className="font-mono text-[10.5px] uppercase tracking-[.2em] text-muted">{say(C.oneTouch, locale)}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {ws!.suggestions.map((s, i) => (
                  <motion.button
                    key={s.id}
                    disabled={busy}
                    onClick={() => sendAction({ ...s.action, label: s.label })}
                    className="group inline-flex items-center gap-2 rounded-full border border-ink/15 bg-card px-4 py-2.5 text-[14px] transition hover:border-ink hover:bg-ink hover:text-paper disabled:opacity-40"
                    initial={{ opacity: 0, y: 8 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.06 }}
                  >
                    {s.label} <span className="transition-transform group-hover:translate-x-0.5">→</span>
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {/* The conversation so far. */}
          {items.length > 2 && (
            <div className="mt-10 max-w-[44rem]">
              <button onClick={() => setHistory(!history)} className="font-mono text-[10.5px] uppercase tracking-[.2em] text-muted hover:text-ink">
                {history ? "−" : "+"} {say(C.history, locale)} · {items.length}
              </button>
              <AnimatePresence>
                {history && (
                  <motion.ol className="mt-4 space-y-4 border-l border-line pl-5" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                    {items.slice(0, -1).map((m) => (
                      <li key={m.id} className="text-[14px] leading-relaxed">
                        <span className={`font-mono text-[10px] uppercase tracking-[.16em] ${m.role === "user" ? "text-brass" : "text-muted"}`}>{m.role === "user" ? say(C.youWrote, locale) : "Rihla"}</span>
                        <p className={`mt-1 line-clamp-4 ${m.role === "user" ? "italic text-ink" : "text-ink-soft"}`}>{m.content}</p>
                      </li>
                    ))}
                  </motion.ol>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
