"use client";
// Package detail sheet: per-item breakdown (live vs estimate), the daily plan,
// assumptions, and the actions (select, re-check prices, reminder, feedback).
// Set like a statement: the total large, then a ledger grouped by category.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useState } from "react";
import { api, ApiError, type Package, type PackageItem } from "@/lib/api/client";
import { dateTime, isExpired, money } from "@/lib/format";
import { useT } from "@/i18n";
import { Badge, Button, Sheet, Spinner, Tabs } from "@/components/ui";
import { Timeline } from "@/features/itinerary/Timeline";

const feasTone = { fits: "ok", tight: "est", over_budget: "bad", unbounded: "neutral" } as const;
const catCode: Record<string, string> = { flight: "FLT", stay: "HTL", activity: "ACT", meal: "MEA", local_transport: "TRN", visa: "VSA", insurance: "INS", other: "OTH" };

function Row({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className={`tnum ${tone}`}>{value}</dd>
    </div>
  );
}

type Tab = "breakdown" | "itinerary" | "assumptions";

export function PackageSheet({ id, conversationId, onClose, onSwitch }: { id: string; conversationId?: string; onClose: () => void; onSwitch: (id: string) => void }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["package", id], queryFn: () => api.pkg(id) });
  const [tab, setTab] = useState<Tab>("breakdown");
  const [note, setNote] = useState<string | null>(null);
  const select = useMutation({
    mutationFn: () => api.selectPkg(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["package"] }),
  });
  const reprice = useMutation({
    mutationFn: () => api.reprice(id),
    onSuccess: (r) => {
      if (r.changes.some((c) => c.status === "unavailable")) setNote(t.priceUnavailable);
      else if (r.total_current.amount !== r.total_previous.amount) setNote(t.priceChanged(money(r.total_previous), money(r.total_current)));
      else setNote(t.priceSame);
      qc.invalidateQueries({ queryKey: ["package"] });
      if (r.new_package_id) onSwitch(r.new_package_id);
    },
    onError: (e) => setNote(e instanceof ApiError ? e.detail ?? e.message : t.errors.generic!),
  });
  const p = q.data;
  return (
    <Sheet open onClose={onClose} title={p?.title ?? "…"}>
      {!p ? (
        <Spinner />
      ) : (
        <>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-6 rounded-[20px] bg-night p-7 text-white">
            <p className="eyebrow text-gold">{t.tiers[p.tier]}</p>
            <p className="mt-4 font-display text-[56px] leading-none tracking-[-0.035em] tnum">{money(p.total)}</p>
            <div className="mt-5 flex flex-wrap gap-1.5">
              <Badge tone={feasTone[p.feasibility]}>{t.feasibility[p.feasibility]}</Badge>
              {p.status === "stale" && <Badge tone="est">{t.stale}</Badge>}
              {p.status === "selected" && <Badge tone="ok">✓ {t.selected}</Badge>}
            </div>
          </motion.div>
          {p.items?.some((i) => i.source.label.startsWith("Sandbox")) && <p className="mb-3 rounded-[12px] border border-est/20 bg-est-soft px-4 py-2.5 text-[12.5px] text-est">{t.sandboxBanner}</p>}
          {p.items?.some((i) => i.source.label.startsWith("DRAF")) && <p className="mb-3 rounded-[12px] border border-line bg-paper-deep px-4 py-2.5 text-[12.5px] text-muted">{t.draftNorms}</p>}
          <div className="mb-8 flex flex-wrap items-center gap-2">
            <Button onClick={() => select.mutate()} disabled={p.status !== "proposed" || select.isPending}>
              {p.status === "selected" ? `✓ ${t.selected}` : t.select}
            </Button>
            <Button variant="outline" onClick={() => reprice.mutate()} disabled={reprice.isPending}>
              {reprice.isPending ? t.repricing : t.reprice}
            </Button>
            {conversationId && <RemindButton conversationId={conversationId} />}
            <PackageFeedback id={p.id} />
          </div>
          {note && (
            <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-6 border-l border-brass pl-4 text-[14px]">
              {note}
            </motion.p>
          )}
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "breakdown", label: t.breakdown },
              { id: "itinerary", label: t.itinerary },
              { id: "assumptions", label: t.assumptions },
            ]}
          />
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            {tab === "breakdown" && <Breakdown p={p} />}
            {tab === "itinerary" && <Timeline days={p.days ?? []} items={p.items ?? []} />}
            {tab === "assumptions" && <Assumptions p={p} />}
          </motion.div>
          <p className="mt-10 text-[12px] leading-relaxed text-muted">{t.disclaimer}</p>
        </>
      )}
    </Sheet>
  );
}

function Breakdown({ p }: { p: Package }) {
  const t = useT();
  const items = p.items ?? [];
  const groups = new Map<string, PackageItem[]>();
  for (const it of items) {
    const g = groups.get(it.category) ?? [];
    g.push(it);
    groups.set(it.category, g);
  }
  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-1 gap-x-8 divide-y divide-line border-y border-line text-[14px] sm:grid-cols-2 sm:divide-y-0">
        <Row label={t.live} value={money(p.breakdown.live)} tone="text-live font-medium" />
        <Row label={t.estimate} value={money(p.breakdown.estimate)} tone="text-est font-medium" />
        <Row label={t.buffer} value={money(p.breakdown.buffer)} />
        {p.budget ? <Row label={t.accountExtra.budget} value={money(p.budget)} /> : <span />}
        {p.budget && p.feasibility !== "over_budget" && <Row label={t.remaining} value={money(p.breakdown.remaining)} />}
        {p.breakdown.shortfall.amount > 0 && <Row label={t.shortfall} value={money(p.breakdown.shortfall)} tone="text-bad font-medium" />}
      </dl>
      {[...groups.entries()].map(([cat, list], gi) => (
        // No money arithmetic in the client: totals come from the API only.
        <motion.section key={cat} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: gi * 0.05 }}>
          <div className="mb-1 flex items-baseline justify-between">
            <h3 className="flex items-baseline gap-3 font-display text-[22px] tracking-[-0.02em]">
              <span className="font-mono text-[10.5px] tracking-[.14em] text-brass">{catCode[cat] ?? "OTH"}</span>
              {t.categories[cat] ?? cat}
            </h3>
            <span className="font-mono text-[11px] text-muted">{t.accountExtra.items(list.length)}</span>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {list.map((it) => (
              <ItemRow key={it.id} it={it} pkgId={p.id} />
            ))}
          </ul>
        </motion.section>
      ))}
    </div>
  );
}

function ItemRow({ it, pkgId }: { it: PackageItem; pkgId: string }) {
  const t = useT();
  const expired = it.price_kind === "live" && isExpired(it.expires_at);
  const out = useMutation({
    mutationFn: () => api.outbound(pkgId, it.id),
    onSuccess: (r) => window.open(r.url, "_blank", "noopener,noreferrer"),
  });
  return (
    <li className="py-4 text-[14px]">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium">{it.title}</p>
          <p className="mt-1 font-mono text-[10.5px] leading-relaxed text-muted">
            {it.day_index !== null && it.day_index !== undefined ? `${t.day(it.day_index + 1)} · ` : ""}
            {it.unit_price.currency !== "IDR" && `${money(it.unit_price)} · `}
            {t.source}: {it.source.label} · {t.pricedAt} {dateTime(it.priced_at)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-[18px] tnum">{money(it.amount_idr)}</p>
          <div className="mt-1.5 flex justify-end gap-1">
            <Badge tone={it.price_kind === "live" ? "live" : "est"}>{it.price_kind === "live" ? t.live : t.estimate}</Badge>
            {expired && <Badge tone="bad">{t.expired}</Badge>}
          </div>
        </div>
      </div>
      {it.has_outbound && !expired && (
        <button className="mt-2 text-[12.5px] font-medium text-ink underline decoration-brass-line underline-offset-[3px] hover:decoration-ink" onClick={() => out.mutate()}>
          {t.openOffer} ↗
        </button>
      )}
    </li>
  );
}

function Assumptions({ p }: { p: Package }) {
  const t = useT();
  return (
    <div className="space-y-10 text-[14.5px]">
      {p.alternatives.length > 0 && (
        <section>
          <h3 className="mb-3 font-display text-[22px] tracking-[-0.02em]">{t.alternatives}</h3>
          <ol className="divide-y divide-line border-y border-line">
            {p.alternatives.map((a, i) => (
              <li key={a.kind} className="flex gap-4 py-3.5 leading-relaxed">
                <span className="font-mono text-[11px] text-brass">{String(i + 1).padStart(2, "0")}</span>
                {a.label}
              </li>
            ))}
          </ol>
        </section>
      )}
      <section>
        <h3 className="mb-3 font-display text-[22px] tracking-[-0.02em]">{t.assumptions}</h3>
        <ul className="divide-y divide-line border-y border-line">
          {p.assumptions.map((a, i) => (
            <li key={a.slot + i} className="flex gap-3 py-3.5 leading-relaxed text-ink-soft">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rotate-45 border border-brass" aria-hidden />
              {a.reason}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function RemindButton({ conversationId }: { conversationId: string }) {
  const t = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => api.createReminder(conversationId, "booking_window_open"),
    onSuccess: () => setMsg(t.reminded),
    onError: (e) => setMsg(e instanceof ApiError && e.status === 403 ? t.needLogin : t.errors.generic!),
  });
  return msg ? (
    <span className="self-center text-[12.5px] text-muted">{msg}</span>
  ) : (
    <Button variant="ghost" onClick={() => m.mutate()} disabled={m.isPending}>
      <svg width="13" height="14" viewBox="0 0 14 16" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
        <path d="M7 1.5a4.5 4.5 0 0 0-4.5 4.5v3.5L1 12h12l-1.5-2.5V6A4.5 4.5 0 0 0 7 1.5zM5.5 14a1.5 1.5 0 0 0 3 0" />
      </svg>
      {t.remind}
    </Button>
  );
}

function PackageFeedback({ id }: { id: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  const m = useMutation({ mutationFn: (r: 1 | -1) => api.feedback({ package_id: id, rating: r, reason: r === -1 ? "price_wrong" : undefined }), onSuccess: () => setDone(true) });
  if (done) return <span className="self-center text-[12.5px] text-muted">{t.thanks}</span>;
  const thumb = (down: boolean) => (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden style={down ? { transform: "rotate(180deg)" } : undefined}>
      <path d="M5 7v7H2.5V7H5zm0 0l3-5.5c1.2 0 2 .8 2 2V6h3.2c.9 0 1.5.8 1.3 1.7l-1.1 5c-.2.8-.8 1.3-1.6 1.3H5" strokeLinejoin="round" />
    </svg>
  );
  return (
    <span className="flex gap-1 self-center text-muted">
      <button className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-ink/5 hover:text-ink" aria-label={t.helpful} title={t.helpful} onClick={() => m.mutate(1)}>
        {thumb(false)}
      </button>
      <button className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-ink/5 hover:text-ink" aria-label={t.notHelpful} title={t.notHelpful} onClick={() => m.mutate(-1)}>
        {thumb(true)}
      </button>
    </span>
  );
}
