"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";

export function Composer({ busy, onSend, onCancel, autoFocus = false, placeholder }: { busy: boolean; onSend: (s: string) => void; onCancel?: () => void; autoFocus?: boolean; placeholder?: string }) {
  const t = useT();
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [text]);
  const submit = () => {
    const s = text.trim();
    if (!s || busy) return;
    onSend(s);
    setText("");
  };
  return (
    <div className="border-t border-line bg-card/60 px-4 pb-3 pt-3">
      <div className="flex items-end gap-2 rounded-[16px] border border-line bg-card p-1.5 pl-4 transition focus-within:border-ink/35 focus-within:shadow-[0_0_0_4px_rgba(207,178,127,.18)]">
        <label htmlFor="composer" className="sr-only">
          {t.placeholder}
        </label>
        <textarea
          id="composer"
          ref={ref}
          value={text}
          maxLength={4000}
          rows={1}
          placeholder={placeholder ?? t.placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          className="max-h-[168px] min-h-[40px] flex-1 resize-none bg-transparent py-2.5 text-[15px] leading-snug outline-none placeholder:text-muted/70 focus-visible:outline-none"
        />
        {onCancel ? (
          <button onClick={onCancel} className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-medium transition hover:border-ink/40">
            <span className="h-2 w-2 rounded-[2px] bg-ink" aria-hidden />
            {t.cancel}
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={busy || !text.trim()}
            aria-label={t.send}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition hover:bg-brand-deep disabled:bg-ink/10 disabled:text-ink/30"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
              <path d="M8 13.5V2.5M3.5 7L8 2.5 12.5 7" stroke="currentColor" strokeWidth="1.5" fill="none" />
            </svg>
          </button>
        )}
      </div>
      <p className="mt-2 px-1 font-mono text-[10px] tracking-[.04em] text-muted/80">{t.orb.hint}</p>
    </div>
  );
}
