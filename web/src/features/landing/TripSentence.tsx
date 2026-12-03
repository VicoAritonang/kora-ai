"use client";
// The living sentence: the trip written as one line of prose whose words are
// choices. The traveller composes it here; Rihla reads the same sentence
// back on the trip page (Stage › BriefPanel). Each token is a native <select>
// laid over the word, so it is keyboard- and phone-friendly for free.
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Fragment, useMemo, useState } from "react";
import { api, bootstrap } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";
import { Arrow } from "@/components/ui";
import { Orb } from "@/features/orb/Orb";
import { useOrb } from "@/features/orb/store";
import { useLaunchKora } from "@/features/orb/useLaunch";

type Opt = { value: string; label: string };

export function TripSentence({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const t = useT();
  const s = t.lux.sentence;
  const { locale } = useLocale();
  const launch = useLaunchKora();
  const launching = useOrb((x) => x.launching);
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: 3_600_000 });
  const me = useQuery({ queryKey: ["me"], queryFn: bootstrap, staleTime: 60_000 });

  const origins: Opt[] = useMemo(() => {
    const list = (meta.data?.origins ?? []).map((o) => ({ value: o.code, label: o.label }));
    return list.length ? list : s.fallbackOrigins.map((l) => ({ value: l, label: l }));
  }, [meta.data, s.fallbackOrigins]);

  const defaultOrigin = useMemo(() => {
    const home = me.data?.home_city_code;
    if (home && origins.some((o) => o.value === home)) return home;
    const want = new RegExp(s.defaultOriginMatch, "i");
    return (origins.find((o) => want.test(o.label)) ?? origins[0])?.value ?? "";
  }, [origins, me.data?.home_city_code, s.defaultOriginMatch]);

  const [pick, setPick] = useState<Record<string, string>>({});
  const opts: Record<string, Opt[]> = {
    origin: origins,
    party: s.party.map((l, i) => ({ value: String(i), label: l })),
    nights: s.nights.map((l, i) => ({ value: String(i), label: l })),
    when: s.when.map((l, i) => ({ value: String(i), label: l })),
    budget: s.budget.map((l, i) => ({ value: String(i), label: l })),
  };
  const defaults: Record<string, string> = { origin: defaultOrigin, party: String(s.defaults.party), nights: String(s.defaults.nights), when: String(s.defaults.when), budget: String(s.defaults.budget) };
  const val = (k: string) => pick[k] ?? defaults[k] ?? "";
  const label = (k: string) => opts[k]?.find((o) => o.value === val(k))?.label ?? "…";

  const parts = s.template.split(/(\{\w+\})/g).filter(Boolean);
  const sentence = parts.map((p) => (p.startsWith("{") ? label(p.slice(1, -1)) : p)).join("");
  const dark = tone === "dark";

  return (
    <div className={`relative rounded-[22px] border p-6 md:px-8 md:py-7 ${dark ? "glass-dark border-white/15 text-white" : "border-line bg-card text-ink shadow-[0_30px_60px_-40px_rgba(22,20,15,.5)]"}`}>
      <p className={`eyebrow mb-4 flex items-center gap-3 ${dark ? "text-gold" : "text-brass"}`}>
        <Orb size={20} mode={launching ? "thinking" : "idle"} />
        {s.kicker}
      </p>
      <p className="font-display text-[clamp(1.45rem,2.2vw,2.1rem)] leading-[1.3] tracking-[-0.02em]" lang={locale}>
        {parts.map((p, i) =>
          p.startsWith("{") ? (
            <Token key={i} name={p.slice(1, -1)} aria={s.aria[p.slice(1, -1) as keyof typeof s.aria] ?? p} value={val(p.slice(1, -1))} label={label(p.slice(1, -1))} options={opts[p.slice(1, -1)] ?? []} dark={dark} onChange={(v) => setPick((x) => ({ ...x, [p.slice(1, -1)]: v }))} />
          ) : (
            <Fragment key={i}>{p}</Fragment>
          ),
        )}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button
          onClick={() => launch(`${sentence} ${s.suffix}`)}
          disabled={launching}
          className={`group inline-flex h-[52px] items-center gap-3 rounded-full px-7 text-[15px] font-medium transition disabled:opacity-60 ${dark ? "bg-paper text-ink hover:bg-white" : "bg-ink text-paper hover:bg-brand-deep"}`}
        >
          {launching ? t.orb.launching : s.cta}
          <Arrow />
        </button>
        <button onClick={() => useOrb.getState().setOpen(true)} className={`link-line text-[14px] font-medium ${dark ? "text-white/70 hover:text-white" : "text-muted hover:text-ink"}`}>
          {s.own}
        </button>
      </div>
    </div>
  );
}

function Token({ name, aria, value, label, options, dark, onChange }: { name: string; aria: string; value: string; label: string; options: Opt[]; dark: boolean; onChange: (v: string) => void }) {
  return (
    <span className={`relative inline-flex items-baseline whitespace-nowrap rounded-md transition has-[select:focus-visible]:outline has-[select:focus-visible]:outline-1 has-[select:focus-visible]:outline-offset-4 ${dark ? "has-[select:focus-visible]:outline-gold" : "has-[select:focus-visible]:outline-brass"}`}>
      <motion.span key={label} initial={{ opacity: 0.3 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }} className={`italic decoration-1 underline-offset-[0.22em] ${dark ? "text-gold underline decoration-gold/50" : "text-brass underline decoration-brass-line"}`}>
        {label}
      </motion.span>
      <svg width="9" height="6" viewBox="0 0 9 6" className={`ml-1.5 self-center ${dark ? "text-gold/70" : "text-brass/70"}`} aria-hidden>
        <path d="M1 1l3.5 3.5L8 1" stroke="currentColor" strokeWidth="1.2" fill="none" />
      </svg>
      <select
        aria-label={aria}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="text-ink">
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}
