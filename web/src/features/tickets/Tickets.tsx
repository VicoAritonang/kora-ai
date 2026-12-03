"use client";
// Boarding-pass and hotel-card visuals, shared by the trip stage (real
// cards from a Rihla run) and the tickets page (sandbox reference fares).
// Printed-matter details: mono data, Bodoni place names, a perforated stub.
import { isSaudi } from "@/lib/market";
import { motion } from "motion/react";
import type { ReactNode } from "react";

type Action = { label: string; onClick: () => void; disabled?: boolean };

export type FlightTicketProps = {
  code?: string;
  carrier: string;
  from: string;
  to: string;
  depart?: string;
  arrive?: string;
  date?: string;
  nextDay?: boolean;
  stops: string;
  duration?: string;
  baggage: string;
  price: string;
  priceNote: string;
  badges?: ReactNode;
  stamp?: string | null;
  glow?: boolean;
  action?: Action;
  index?: number;
};

const enter = (i = 0) => ({
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-5% 0px" },
  transition: { delay: i * 0.06, duration: 0.8, ease: [0.22, 1, 0.36, 1] as const },
});

export function FlightTicket(p: FlightTicketProps) {
  return (
    <motion.article {...enter(p.index)} className={`group relative transition-transform duration-500 hover:-translate-y-1 ${p.glow ? "drop-shadow-[0_18px_30px_rgba(46,106,84,.22)]" : "drop-shadow-[0_18px_28px_rgba(22,20,15,.1)]"}`}>
      <div className={`ticket flex overflow-hidden rounded-[18px] bg-card ${p.glow ? "ring-1 ring-live/40" : ""}`} style={{ ["--cut" as string]: "calc(100% - 156px)" }}>
        <div className="relative min-w-0 flex-1 p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            {p.code && <span className="grid h-6 min-w-8 place-items-center rounded-[5px] bg-ink px-1.5 font-mono text-[11px] font-medium text-paper">{p.code}</span>}
            <p className="truncate text-[14px] font-medium">{p.carrier}</p>
            {p.date && <span className="ml-auto hidden shrink-0 font-mono text-[11px] text-muted sm:inline">{p.date}</span>}
          </div>
          <div className="mt-5 grid grid-cols-[auto_1fr_auto] items-center gap-4">
            <div className="min-w-0">
              <p className="truncate font-display text-[30px] leading-none tracking-[-0.02em] sm:text-[36px]">{p.from}</p>
              {p.depart && <p className="mt-2 font-mono text-[13px] tnum text-muted">{p.depart}</p>}
            </div>
            <div className="relative h-6 min-w-[60px]">
              <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-ink/20" />
              <motion.span
                className="absolute top-1/2 -translate-y-1/2 bg-card px-1 text-brass"
                initial={{ left: "0%" }}
                whileInView={{ left: "calc(100% - 24px)" }}
                viewport={{ once: true }}
                transition={{ delay: 0.3 + (p.index ?? 0) * 0.06, duration: 1.6, ease: [0.65, 0, 0.35, 1] }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" transform="rotate(90 12 12)" />
                </svg>
              </motion.span>
              <span className="absolute inset-x-0 top-full mt-1 text-center font-mono text-[9.5px] uppercase tracking-[.14em] text-muted">{p.stops}</span>
            </div>
            <div className="min-w-0 text-right">
              <p className="truncate font-display text-[30px] leading-none tracking-[-0.02em] sm:text-[36px]">{p.to}</p>
              {p.arrive && (
                <p className="mt-2 font-mono text-[13px] tnum text-muted">
                  {p.arrive}
                  {p.nextDay && <sup className="ml-0.5 text-brass">+1</sup>}
                </p>
              )}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-3 font-mono text-[10.5px] uppercase tracking-[.1em] text-muted">
            {p.duration && <span>{p.duration}</span>}
            <span>{p.baggage}</span>
            {p.stamp && (
              <motion.span
                initial={{ scale: 1.6, opacity: 0, rotate: -12 }}
                whileInView={{ scale: 1, opacity: 1, rotate: -3 }}
                viewport={{ once: true }}
                transition={{ delay: 0.6, type: "spring", damping: 12 }}
                className="ml-auto rounded-[4px] border border-live px-2 py-0.5 text-[9.5px] font-medium tracking-[.16em] text-live"
              >
                {p.stamp}
              </motion.span>
            )}
          </div>
        </div>
        <div className="flex w-[156px] shrink-0 flex-col justify-between border-l border-dashed border-ink/15 bg-paper-deep/50 p-5">
          <div>
            <p className="font-mono text-[9.5px] uppercase leading-snug tracking-[.14em] text-muted">{p.priceNote}</p>
            <p className="mt-2 font-display text-[22px] leading-tight tnum">{p.price}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">{p.badges}</div>
          {p.action && (
            <button onClick={p.action.onClick} disabled={p.action.disabled} className="mt-3 rounded-full bg-ink px-3 py-2 text-[11.5px] font-medium leading-tight text-paper transition hover:bg-brand-deep disabled:opacity-40">
              {p.action.label}
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

export type StayTicketProps = {
  name: string;
  area?: string;
  stars?: number;
  rating?: number;
  station?: string;
  price: string;
  priceNote: string;
  total?: string;
  badges?: ReactNode;
  stamp?: string | null;
  glow?: boolean;
  action?: Action;
  index?: number;
};

export function StayTicket(p: StayTicketProps) {
  return (
    <motion.article
      {...enter(p.index)}
      className={`relative flex h-full flex-col overflow-hidden rounded-[18px] border bg-card p-6 transition-transform duration-500 hover:-translate-y-1 ${p.glow ? "border-live/40 shadow-[0_0_0_4px_rgba(46,106,84,.08)]" : "border-line shadow-[0_24px_40px_-34px_rgba(22,20,15,.4)]"}`}
    >
      {p.stamp && <span className="absolute right-5 top-0 rounded-b-[6px] bg-live px-2 py-1 font-mono text-[9.5px] uppercase tracking-[.14em] text-white">{p.stamp}</span>}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate font-mono text-[10.5px] uppercase tracking-[.14em] text-brass">{p.area}</p>
          <h4 className="mt-3 font-display text-[23px] leading-[1.12] tracking-[-0.02em]">{p.name}</h4>
          {!!p.stars && (
            <p className="mt-3 flex gap-1" aria-label={`${p.stars}★`}>
              {Array.from({ length: p.stars }, (_, i) => (
                <span key={i} className="h-1.5 w-1.5 rotate-45 bg-brass" />
              ))}
            </p>
          )}
        </div>
        {p.rating ? (
          <span className="shrink-0 rounded-[6px] border border-ink/15 px-2 py-1 font-mono text-[13px] tnum">{p.rating.toFixed(1)}</span>
        ) : null}
      </div>
      {p.station && (
        <p className="mt-5 flex items-center gap-2 text-[13px] text-ink-soft">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.1" className="text-brass" aria-hidden>
            {isSaudi ? <path d="M3 14V8.5C3 6 5.5 4.5 8 3c2.5 1.5 5 3 5 5.5V14M1.5 14h13M8 3V1M6 14v-3a2 2 0 0 1 4 0v3" /> : <path d="M4 1.5h8v9H4zM4 7h8M5.5 13.5L4 15M10.5 13.5L12 15M6 10.5v3M10 10.5v3" />}
          </svg>
          {p.station}
        </p>
      )}
      <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
        <div className="min-w-0 pt-5">
          <p className="font-display text-[22px] leading-none tnum">
            {p.price}
            <span className="ml-1.5 font-sans text-[12px] text-muted">{p.priceNote}</span>
          </p>
          {p.total && <p className="mt-1.5 font-mono text-[11px] tnum text-muted">{p.total}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-1">{p.badges}</div>
          {p.action && (
            <button onClick={p.action.onClick} disabled={p.action.disabled} className="rounded-full border border-ink/15 px-3 py-1.5 text-[11.5px] font-medium transition hover:border-ink hover:bg-ink hover:text-paper disabled:opacity-40">
              {p.action.label}
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

export function TicketSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-[140px] rounded-[18px]" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </div>
  );
}
