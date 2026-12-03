"use client";
// Small accessible primitives (shadcn-style: the code lives in the repo).
// One visual language for every page: ink on marble, marble on Kiswa,
// brass for hairlines and highlights.
import { AnimatePresence, motion, type HTMLMotionProps } from "motion/react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useT } from "@/i18n";

type Variant = "primary" | "ghost" | "outline" | "danger" | "light" | "dark" | "glass";
type Size = "sm" | "md" | "lg";

export const buttonClass = (variant: Variant = "primary", size: Size = "md") => {
  const base =
    "group/btn inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[.01em] transition duration-300 ease-[cubic-bezier(.22,1,.36,1)] active:scale-[.98] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100";
  const s: Record<Size, string> = { sm: "h-9 px-4 text-[13px]", md: "h-11 px-5 text-[14px]", lg: "h-[52px] px-7 text-[15px]" };
  const v: Record<Variant, string> = {
    primary: "bg-ink text-paper hover:bg-brand-deep shadow-[0_10px_24px_-14px_rgba(22,20,15,.8)]",
    dark: "bg-ink text-paper hover:bg-brand-deep",
    ghost: "text-ink hover:bg-ink/[.05]",
    outline: "border border-ink/15 bg-transparent text-ink hover:border-ink/50",
    danger: "border border-bad/30 text-bad hover:bg-bad hover:text-white",
    light: "bg-paper text-ink hover:bg-white shadow-[0_10px_30px_-12px_rgba(0,0,0,.6)]",
    glass: "glass-dark border border-white/20 text-white hover:border-white/50",
  };
  return `${base} ${s[size]} ${v[variant]}`;
};

export function Button({ variant = "primary", size = "md", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={`${buttonClass(variant, size)} ${className}`} {...p} />;
}

/** A thin arrow that slides on hover of its nearest `group`. */
export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg width="16" height="10" viewBox="0 0 16 10" fill="none" aria-hidden className={`shrink-0 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:translate-x-1 group-hover/btn:translate-x-1 ${className}`}>
      <path d="M0 5h14.5M10.5 1l4 4-4 4" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function Badge({ tone = "neutral", children, className = "" }: { tone?: "neutral" | "live" | "est" | "bad" | "brand" | "ok" | "night"; children: ReactNode; className?: string }) {
  const t = {
    neutral: "border-ink/10 text-muted",
    live: "border-live/25 bg-live-soft text-live",
    est: "border-est/25 bg-est-soft text-est",
    bad: "border-bad/25 bg-bad-soft text-bad",
    brand: "border-brass-line/70 bg-card text-brass",
    ok: "border-live/25 bg-live-soft text-live",
    night: "border-transparent bg-night text-white",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-[3px] font-mono text-[10px] font-medium uppercase leading-none tracking-[.12em] ${t} ${className}`}>{children}</span>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-card shadow-[0_1px_0_rgba(22,20,15,.03),0_24px_48px_-36px_rgba(22,20,15,.35)] ${className}`}>{children}</div>;
}

export function Spinner({ label, light = false }: { label?: string; light?: boolean }) {
  return (
    <span role="status" className={`inline-flex items-center gap-2.5 text-sm ${light ? "text-white/75" : "text-muted"}`}>
      <span className="relative h-4 w-4" aria-hidden>
        <span className={`absolute inset-0 animate-spin rounded-full border ${light ? "border-white/25 border-t-gold" : "border-ink/15 border-t-brass"}`} />
      </span>
      {label}
    </span>
  );
}

/** Mono uppercase eyebrow with a brass hairline. */
export function Kicker({ children, light = false, className = "" }: { children: ReactNode; light?: boolean; className?: string }) {
  return (
    <p className={`eyebrow mb-5 inline-flex items-center gap-3 ${light ? "text-gold" : "text-brass"} ${className}`}>
      <span className={`h-px w-7 ${light ? "bg-gold/60" : "bg-brass-line"}`} />
      {children}
    </p>
  );
}

/** Fades and lifts its children into view once, when scrolled to. */
export function Reveal({ children, delay = 0, y = 24, className = "", ...rest }: { children: ReactNode; delay?: number; y?: number; className?: string } & Omit<HTMLMotionProps<"div">, "children">) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-10% 0px" }}
      transition={{ duration: 1, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function Switch({ checked, onChange, label, title, light = false }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; title?: string; light?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} title={title} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2.5 text-xs font-medium">
      <span className={`relative h-[18px] w-8 rounded-full border transition ${checked ? "border-gold bg-gold/90" : light ? "border-ink/20 bg-ink/10" : "border-white/30 bg-white/10"}`}>
        <motion.span layout className={`absolute top-[2px] h-3 w-3 rounded-full shadow ${checked ? "bg-night" : light ? "bg-ink/60" : "bg-white"}`} style={{ left: checked ? 16 : 2 }} />
      </span>
      {label}
    </button>
  );
}

export function CloseIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden>
      <path d="M1.5 1.5l11 11M12.5 1.5l-11 11" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** Right-side drawer with Escape to close and focus on open. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
          <motion.button
            className="absolute inset-0 bg-night/55 backdrop-blur-[3px]"
            aria-label={t.close}
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="relative flex h-full w-full max-w-[680px] flex-col bg-paper shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 34, stiffness: 280 }}
          >
            <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4 md:px-8">
              <h2 className="truncate font-display text-xl font-medium">{title}</h2>
              <button onClick={onClose} autoFocus aria-label={t.close} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-muted transition hover:border-ink/40 hover:text-ink">
                <CloseIcon />
              </button>
            </div>
            <div className="thin-scroll flex-1 overflow-y-auto px-6 py-6 md:px-8">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Underlined text tabs (the active one carries a brass rule). */
export function Tabs<T extends string>({ value, onChange, tabs, className = "" }: { value: T; onChange: (v: T) => void; tabs: { id: T; label: string }[]; className?: string }) {
  return (
    <div role="tablist" className={`mb-6 flex gap-7 border-b border-line ${className}`}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`relative -mb-px pb-3 pt-1 text-[14px] font-medium transition ${value === t.id ? "text-ink" : "text-muted hover:text-ink"}`}
        >
          {t.label}
          {value === t.id && <motion.span layoutId="tabs-rule" className="absolute inset-x-0 bottom-0 h-px bg-ink" transition={{ type: "spring", damping: 32, stiffness: 420 }} />}
        </button>
      ))}
    </div>
  );
}
