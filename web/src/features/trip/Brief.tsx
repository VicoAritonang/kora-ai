"use client";
// The journey's first page: the trip as one sentence over a film of the
// Haram. Every part of it is a control: tap the city, the party, the
// nights, the month or the budget and its picker opens beneath; tap what
// Rihla should know (elderly parents, a wheelchair). Nothing is typed
// unless the traveller wants to: the sentence is the form, and Rihla's
// work shows under it while it prepares the journey.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Workspace } from "@/lib/api/client";
import { money } from "@/lib/format";
import { useLocale } from "@/i18n";
import { useShallow } from "zustand/react/shallow";
import { useWorkspace } from "@/lib/workspace/store";
import { Orb } from "@/features/orb/Orb";
import { media, say, type Tx } from "@/features/lite/pack";
import { Stage } from "@/features/lite/journey/Stage";
import { useConversation } from "@/features/workspace/ConversationContext";
import { AIRPORTS } from "./airports";
import { C, MONTHS, type Need } from "./copy";
import { originCode } from "./parse";

type Draft = { origin?: string; adults: number; children: number; nights?: number; month?: string; budget?: number; per: "total" | "pp"; needs: Need[] };
type Slot = "origin" | "pax" | "nights" | "month" | "budget";

const POPULAR = ["CGK", "SUB", "KUL", "SIN", "LHR", "IST", "DXB", "JFK", "KHI", "CAI"];
const NEED_OF: Record<string, Need> = { elderly: "elders", accessibility: "wheelchair", area: "near", children: "kids" };

function fromWorkspace(w: Workspace | null): Draft {
  const s = w?.trip;
  const win = s?.date_window;
  const month = win?.from ? win.from.slice(0, 7) : win?.month && win.year ? `${win.year}-${String(win.month).padStart(2, "0")}` : undefined;
  let budget: number | undefined;
  if (s?.budget) budget = s.budget.currency === "USD" ? Math.round(s.budget.amount / 100) : s.budget.currency === "IDR" ? Math.round(s.budget.amount / 16400 / 100) * 100 : undefined;
  const needs = [...new Set((s?.special_requests ?? []).map((r) => NEED_OF[r.kind]).filter((x): x is Need => !!x))];
  return {
    origin: originCode(w) ?? undefined,
    adults: s?.pax.adults || 2,
    children: s?.pax.children ?? 0,
    nights: s?.nights ?? undefined,
    month,
    budget,
    per: s?.budget_is_per_person ? "pp" : "total",
    needs,
  };
}

const usd = (n: number, locale: string) => `USD ${new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US").format(n)}`;
const monthLabel = (m: string | undefined, locale: string) => {
  if (!m) return null;
  const [y, mm] = m.split("-").map(Number);
  return `${say(MONTHS[(mm ?? 1) - 1], locale)} ${y}`;
};
const city = (code?: string) => (code ? (AIRPORTS[code]?.[0] ?? code) : undefined);

/** The message to Rihla, in the traveller's words. */
function compose(d: Draft, was: Draft | null, locale: string): string {
  const id = locale === "id";
  const pax = `${d.adults} ${id ? "orang dewasa" : d.adults === 1 ? "adult" : "adults"}${d.children ? `, ${d.children} ${id ? "anak" : "children"}` : ""}`;
  const budget = d.budget ? `${usd(d.budget, locale)} ${d.per === "pp" ? (id ? "per orang" : "per person") : id ? "total" : "in total"}` : null;
  const needs: Record<Need, Tx> = {
    elders: { en: "I am travelling with an elderly parent who cannot walk far, so the hotel must be close to Masjid al-Haram.", id: "Saya bersama orang tua yang sudah lansia dan sulit berjalan jauh, jadi hotel harus dekat Masjidil Haram." },
    wheelchair: { en: "One of us uses a wheelchair.", id: "Salah satu dari kami memakai kursi roda." },
    near: { en: "We would like a hotel within walking distance of the Haram.", id: "Kami ingin hotel yang bisa dicapai dengan berjalan kaki ke Haram." },
    kids: { en: "We are travelling with children.", id: "Kami membawa anak-anak." },
  };
  const where = d.origin ? `${city(d.origin)} (${d.origin})` : null;
  if (!was) {
    const parts = [
      id ? "Assalamu'alaikum. Saya ingin umrah" : "Assalamu'alaikum. I would like to perform Umrah",
      where ? (id ? ` dari ${where}` : ` from ${where}`) : "",
      id ? ` untuk ${pax}` : ` for ${pax}`,
      d.nights ? (id ? `, ${d.nights} malam` : `, ${d.nights} nights`) : "",
      d.month ? (id ? ` pada ${monthLabel(d.month, locale)}` : ` in ${monthLabel(d.month, locale)}`) : "",
      budget ? (id ? `, dengan anggaran ${budget}` : `, with a budget of ${budget}`) : "",
      ".",
    ];
    return [parts.join(""), ...d.needs.map((n) => say(needs[n], locale))].join(" ");
  }
  const changes: string[] = [];
  if (d.origin !== was.origin && where) changes.push(id ? `berangkat dari ${where}` : `departing from ${where}`);
  if (d.adults !== was.adults || d.children !== was.children) changes.push(pax);
  if (d.nights !== was.nights && d.nights) changes.push(id ? `${d.nights} malam` : `${d.nights} nights`);
  if (d.month !== was.month && d.month) changes.push(monthLabel(d.month, locale)!);
  if ((d.budget !== was.budget || d.per !== was.per) && budget) changes.push(id ? `anggaran ${budget}` : `budget ${budget}`);
  const added = d.needs.filter((n) => !was.needs.includes(n)).map((n) => say(needs[n], locale));
  const head = changes.length ? (id ? `Ubah rencana: ${changes.join(", ")}.` : `Change the plan: ${changes.join(", ")}.`) : "";
  return [head, ...added, id ? "Tolong susun ulang paketnya." : "Please rebuild the packages."].filter(Boolean).join(" ");
}

export function Brief({ ws, fresh, onSent, onReady }: { ws: Workspace | null; fresh: boolean; onSent?: () => void; onReady?: () => void }) {
  const { locale } = useLocale();
  const { sendText, sendAction, busy, error } = useConversation();
  const { status, tools, live, phaseLabel } = useWorkspace(useShallow((s) => ({ status: s.status, tools: s.tools, live: s.live, phaseLabel: s.ws?.phase?.label ?? null })));
  const base = useMemo(() => fromWorkspace(ws), [ws]);
  const [d, setD] = useState<Draft>(base);
  const [open, setOpen] = useState<Slot | null>(null);
  const version = ws?.trip.version ?? 0;
  // A new plan from Rihla replaces the draft.
  useEffect(() => setD(fromWorkspace(ws)), [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(d) !== JSON.stringify(base);
  const assumed = new Set((ws?.trip.assumptions ?? []).map((a) => a.slot));
  const running = live && status === "running";
  const missing = fresh ? (["origin", "nights", "month", "budget"] as Slot[]).filter((k) => !d[k as keyof Draft]) : [];

  const submit = () => {
    if (busy) return;
    setOpen(null);
    onSent?.();
    if (fresh) return sendText(compose(d, null, locale));
    // Only the party or the nights changed: an exact change, no words to parse.
    const onlyNumbers = d.origin === base.origin && d.month === base.month && d.budget === base.budget && d.per === base.per && d.needs.join() === base.needs.join();
    if (onlyNumbers) {
      const payload: Record<string, number> = {};
      if (d.nights !== base.nights && d.nights) payload.nights = d.nights;
      if (d.adults !== base.adults) payload.adults = d.adults;
      if (d.children !== base.children) payload.children = d.children;
      return sendAction({ type: "set_slot", payload, label: compose(d, base, locale) });
    }
    sendText(compose(d, base, locale));
  };

  // Opening a picker shows a value; that value is taken, so "Done" never
  // leaves the part empty.
  const toggle = (slot: Slot) => {
    if (open === slot) return setOpen(null);
    if (slot === "nights" && !d.nights) setD((x) => ({ ...x, nights: 9 }));
    if (slot === "budget" && !d.budget) setD((x) => ({ ...x, budget: 10000 }));
    setOpen(slot);
  };
  const tok = (slot: Slot, value: string | null, isAssumed = false) => (
    <Token value={value} on={open === slot} assumed={isAssumed} missing={missing.includes(slot)} onClick={() => toggle(slot)} />
  );
  const lastTool = [...tools].reverse().find((x) => !x.done)?.label ?? [...tools].reverse()[0]?.label;
  const pkgs = ws?.packages.length ?? 0;

  return (
    <section className="relative h-full overflow-hidden bg-night text-white">
      <Stage cur={media(fresh ? "v-kaaba-first" : "v-mataf-above")} paused={false} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_70%_at_20%_100%,rgba(15,14,11,.92),transparent_70%),linear-gradient(0deg,rgba(15,14,11,.9),rgba(15,14,11,.35)_55%,rgba(15,14,11,.55))]" />
      <div className="story-grain" />
      <div className="relative mx-auto flex h-full max-w-[80rem] flex-col justify-end overflow-y-auto px-5 pb-32 pt-36 md:px-14">
        <motion.p className="font-mono text-[11px] uppercase tracking-[.26em] text-gold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
          {say(fresh ? C.kickerNew : C.kicker, locale)}
        </motion.p>

        {/* The sentence. */}
        <motion.p
          className="mt-5 max-w-[62rem] font-display text-[clamp(1.9rem,3.9vw,3.6rem)] leading-[1.32] tracking-[-0.02em] [text-shadow:0_2px_30px_rgba(0,0,0,.55)]"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 1, ease: [0.22, 1, 0.36, 1] }}
        >
          {say(C.umrahFrom, locale)} {tok("origin", city(d.origin) ?? null, assumed.has("origin"))}, {say(C.for, locale)}{" "}
          {tok("pax", `${say(C.adults(d.adults), locale)}${d.children ? `, ${say(C.children(d.children), locale)}` : ""}`, assumed.has("pax"))},{" "}
          {tok("nights", d.nights ? say(C.nights(d.nights), locale) : null, assumed.has("nights"))} {say(C.nightsIn, locale)}{" "}
          {tok("month", monthLabel(d.month, locale), assumed.has("date_window"))}, {say(C.withBudget, locale)}{" "}
          {tok("budget", d.budget ? `${usd(d.budget, locale)} ${say(d.per === "pp" ? C.perPerson : C.total, locale)}` : ws?.trip.budget ? money(ws.trip.budget) : null, assumed.has("budget"))}.
        </motion.p>

        {/* What Rihla should know. */}
        <motion.div className="mt-6 flex flex-wrap items-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          <span className="mr-1 font-mono text-[10.5px] uppercase tracking-[.2em] text-white/50">{say(C.needsTitle, locale)}</span>
          {(Object.keys(C.needs) as Need[]).map((n) => {
            const on = d.needs.includes(n);
            return (
              <button
                key={n}
                onClick={() => setD({ ...d, needs: on ? d.needs.filter((x) => x !== n) : [...d.needs, n] })}
                className={`rounded-full border px-3.5 py-1.5 text-[13px] transition ${on ? "border-gold bg-gold text-night" : "border-white/25 bg-night/40 text-white/80 hover:border-gold"}`}
                aria-pressed={on}
              >
                {on ? "✓ " : "+ "}
                {say(C.needs[n], locale)}
              </button>
            );
          })}
        </motion.div>

        {/* The picker for the part tapped. */}
        <AnimatePresence>
          {open && (
            <motion.div
              key={open}
              className="mt-6 w-full max-w-[44rem] overflow-hidden rounded-[24px] border border-white/12 bg-night/90 p-5 shadow-[0_40px_80px_-40px_rgba(0,0,0,.9)] md:p-6"
              initial={{ opacity: 0, y: 14, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, y: 8, height: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              {open === "origin" && <OriginPicker value={d.origin} onPick={(c) => (setD({ ...d, origin: c }), setOpen(null))} />}
              {open === "pax" && <PaxPicker d={d} set={setD} />}
              {open === "nights" && <NightsPicker value={d.nights ?? 9} set={(n) => setD({ ...d, nights: n })} />}
              {open === "month" && <MonthPicker value={d.month} onPick={(m) => (setD({ ...d, month: m }), setOpen(null))} />}
              {open === "budget" && <BudgetPicker d={d} set={setD} />}
              {(open === "pax" || open === "nights" || open === "budget") && (
                <div className="mt-5 flex justify-end">
                  <button onClick={() => setOpen(null)} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white/80 hover:border-gold hover:text-white">
                    {say(C.done, locale)}
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Go, or Rihla at work. */}
        <div className="mt-8 flex min-h-[56px] flex-wrap items-center gap-4">
          <AnimatePresence mode="wait">
            {(fresh || dirty) && !running ? (
              <motion.div key="go" className="flex flex-wrap items-center gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <button onClick={submit} disabled={busy || (fresh && missing.length > 0)} className="group flex items-center gap-3 rounded-full bg-gold py-2 pl-2 pr-7 text-[16px] font-semibold text-night transition hover:bg-[#dcc394] disabled:opacity-60">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-night">
                    <Orb mode={busy ? "thinking" : "idle"} size={32} />
                  </span>
                  {say(fresh ? C.start : C.update, locale)} →
                </button>
                {!fresh && (
                  <button onClick={() => (setD(base), setOpen(null))} className="rounded-full border border-white/25 px-5 py-3 text-[14px] text-white/80 hover:border-white/60">
                    {say(C.cancel, locale)}
                  </button>
                )}
                {fresh && missing.length > 0 && (
                  <span className="text-[13px] text-white/60">
                    {say(C.missing, locale)}: {missing.map((m) => say(SLOT_WORDS[m], locale)).join(", ")}
                  </span>
                )}
              </motion.div>
            ) : running ? (
              <motion.div key="work" className="flex max-w-xl items-center gap-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Orb mode="thinking" size={44} />
                <div className="min-w-0">
                  <p className="text-[15px] text-white">{say(C.working, locale)}</p>
                  <AnimatePresence mode="wait">
                    <motion.p key={lastTool ?? phaseLabel ?? ""} className="truncate text-[13px] text-gold" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
                      {lastTool ?? phaseLabel ?? "…"}
                    </motion.p>
                  </AnimatePresence>
                  <span className="mt-2 block h-px w-64 overflow-hidden bg-white/15">
                    <span className="block h-full w-1/3 bg-gold" style={{ animation: "niy-slide 1.6s ease-in-out infinite" }} />
                  </span>
                </div>
              </motion.div>
            ) : pkgs > 0 ? (
              <motion.button key="ready" onClick={() => onReady?.()} className="flex items-center gap-3 rounded-full border border-gold/50 bg-night/60 py-1.5 pl-1.5 pr-5 text-[14px] text-white/90 hover:border-gold" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Orb mode="done" size={30} />
                {say(C.ready(pkgs), locale)} →
              </motion.button>
            ) : null}
          </AnimatePresence>
          {(error || status === "failed") && <p className="text-[13px] text-[#e8a597]">{error ?? say(C.failed, locale)}</p>}
        </div>
      </div>
    </section>
  );
}

const SLOT_WORDS: Record<Slot, Tx> = {
  origin: { en: "where you fly from", id: "kota asal" },
  pax: { en: "who is coming", id: "siapa yang ikut" },
  nights: { en: "how long", id: "lama tinggal" },
  month: { en: "when", id: "bulan" },
  budget: { en: "the budget", id: "anggaran" },
};

function Token({ value, on, assumed, missing, onClick }: { value: string | null; on: boolean; assumed: boolean; missing: boolean; onClick: () => void }) {
  const { locale } = useLocale();
  return (
    <motion.button
      key={value ?? "_"}
      onClick={onClick}
      className={`relative inline rounded-[6px] px-1 italic transition-colors ${on ? "bg-gold/25 text-white" : "hover:bg-white/10"} ${value ? "text-white" : "text-gold"} ${missing ? "niy-breathe" : ""} underline decoration-1 underline-offset-[10px] ${assumed ? "decoration-dashed decoration-gold/70" : value ? "decoration-gold" : "decoration-gold/60 decoration-dotted"}`}
      initial={{ backgroundColor: "rgba(207,178,127,.45)" }}
      animate={{ backgroundColor: on ? "rgba(207,178,127,.25)" : "rgba(207,178,127,0)" }}
      transition={{ duration: 1.4 }}
    >
      {value ?? `${say(C.choose, locale)}…`}
    </motion.button>
  );
}

// ------------------------------------------------------------ pickers --

function OriginPicker({ value, onPick }: { value?: string; onPick: (code: string) => void }) {
  const { locale } = useLocale();
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return Object.entries(AIRPORTS)
      .filter(([code, a]) => code.toLowerCase().startsWith(s) || a[0].toLowerCase().includes(s))
      .slice(0, 8);
  }, [q]);
  return (
    <div>
      <input
        ref={input}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && hits[0] && onPick(hits[0][0])}
        placeholder={say(C.originSearch, locale)}
        className="w-full border-b border-white/20 bg-transparent pb-3 font-display text-[28px] text-white outline-none placeholder:text-white/30 focus:border-gold"
      />
      {hits.length > 0 ? (
        <ul className="mt-3 divide-y divide-white/8">
          {hits.map(([code, a]) => (
            <li key={code}>
              <button onClick={() => onPick(code)} className="flex w-full items-center justify-between py-2.5 text-left text-[15px] text-white/85 hover:text-gold">
                {a[0]}
                <span className="font-mono text-[12px] text-white/45">{code}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4">
          <p className="font-mono text-[10px] uppercase tracking-[.2em] text-white/45">{say(C.popular, locale)}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {POPULAR.map((c) => (
              <button key={c} onClick={() => onPick(c)} className={`rounded-full border px-3.5 py-1.5 text-[13px] ${value === c ? "border-gold bg-gold text-night" : "border-white/20 text-white/80 hover:border-gold"}`}>
                {AIRPORTS[c]?.[0]} <span className="font-mono text-[11px] opacity-60">{c}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stepper({ label, value, min, max, set }: { label: string; value: number; min: number; max: number; set: (n: number) => void }) {
  const b = "grid h-11 w-11 place-items-center rounded-full border border-white/20 text-[20px] text-white/85 transition hover:border-gold disabled:opacity-30";
  return (
    <div className="flex items-center justify-between gap-6">
      <span className="text-[15px] text-white/80">{label}</span>
      <span className="flex items-center gap-3">
        <button className={b} onClick={() => set(Math.max(min, value - 1))} disabled={value <= min} aria-label="−">
          −
        </button>
        <AnimatePresence mode="popLayout">
          <motion.span key={value} className="w-10 text-center font-display text-[32px] tnum" initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }}>
            {value}
          </motion.span>
        </AnimatePresence>
        <button className={b} onClick={() => set(Math.min(max, value + 1))} disabled={value >= max} aria-label="+">
          +
        </button>
      </span>
    </div>
  );
}

function PaxPicker({ d, set }: { d: Draft; set: (d: Draft) => void }) {
  const { locale } = useLocale();
  return (
    <div className="space-y-4">
      <Stepper label={say(C.adultsLabel, locale)} value={d.adults} min={1} max={9} set={(n) => set({ ...d, adults: n })} />
      <Stepper label={say(C.childrenLabel, locale)} value={d.children} min={0} max={6} set={(n) => set({ ...d, children: n })} />
    </div>
  );
}

/** The split the planner uses: Makkah first, a little longer. */
const split = (n: number) => {
  const mak = Math.ceil(n * 0.55);
  return [mak, n - mak] as const;
};

function NightsPicker({ value, set }: { value: number; set: (n: number) => void }) {
  const { locale } = useLocale();
  const [mak, med] = split(value);
  return (
    <div>
      <div className="flex items-end justify-between">
        <p className="font-display text-[48px] leading-none tnum">{say(C.nights(value), locale)}</p>
        <p className="text-[13px] text-white/60">{say(C.split(mak, med), locale)}</p>
      </div>
      <input type="range" min={5} max={21} value={value} onChange={(e) => set(Number(e.target.value))} className="mt-5 w-full accent-[#cfb27f]" />
      {/* The two cities as a bar. */}
      <div className="mt-3 flex h-2 gap-1 overflow-hidden rounded-full">
        <motion.span className="rounded-full bg-gold" animate={{ flexGrow: mak }} style={{ flexBasis: 0 }} />
        <motion.span className="rounded-full bg-[#9fb98f]" animate={{ flexGrow: Math.max(med, 0.01) }} style={{ flexBasis: 0 }} />
      </div>
    </div>
  );
}

function MonthPicker({ value, onPick }: { value?: string; onPick: (m: string) => void }) {
  const { locale } = useLocale();
  const months = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() + 1 + i, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    });
  }, []);
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {months.map((m) => (
        <button key={m} onClick={() => onPick(m)} className={`rounded-[14px] border px-3 py-3 text-left transition ${value === m ? "border-gold bg-gold text-night" : "border-white/15 text-white/85 hover:border-gold"}`}>
          <span className="block text-[14px] font-medium">{say(MONTHS[Number(m.slice(5)) - 1], locale)}</span>
          <span className="font-mono text-[11px] opacity-60">{m.slice(0, 4)}</span>
        </button>
      ))}
    </div>
  );
}

function BudgetPicker({ d, set }: { d: Draft; set: (d: Draft) => void }) {
  const { locale } = useLocale();
  const v = d.budget ?? 10000;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="font-display text-[44px] leading-none tnum">{usd(v, locale)}</p>
        <div className="flex rounded-full border border-white/15 p-0.5 text-[12.5px]">
          {(["total", "pp"] as const).map((p) => (
            <button key={p} onClick={() => set({ ...d, budget: v, per: p })} className={`rounded-full px-3 py-1 ${d.per === p ? "bg-gold text-night" : "text-white/70"}`}>
              {say(p === "pp" ? C.perPerson : C.total, locale)}
            </button>
          ))}
        </div>
      </div>
      <input type="range" min={2000} max={40000} step={500} value={v} onChange={(e) => set({ ...d, budget: Number(e.target.value) })} className="mt-5 w-full accent-[#cfb27f]" />
      <p className="mt-3 text-[13px] leading-relaxed text-white/55">{say(C.budgetHint, locale)}</p>
    </div>
  );
}
