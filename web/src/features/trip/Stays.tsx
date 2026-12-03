"use client";
// Where the traveller sleeps, city by city, as Niyvaru presents its
// partner hotels: a full-bleed picture, the walk to the mosque as the
// headline number, what can be checked on arrival, and what lies within
// 1 km (mosques, tables, coffee), grouped. Each opens the explorer: the
// walk drawn on the map, or the area around the hotel.
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo } from "react";
import type { StayCard, Workspace } from "@/lib/api/client";
import { rupiah } from "@/lib/format";
import { useLocale, useT } from "@/i18n";
import { around, heroOf, say, still, type Stay } from "@/features/lite/pack";
import { GROUP_COLOR } from "@/features/lite/journey/Area";
import { useConversation } from "@/features/workspace/ConversationContext";
import { C } from "./copy";
import { exploreHref, partsOf, usedStays, type Part } from "./parse";

const CITY: Record<string, { en: string; id: string }> = { MAK: { en: "Makkah", id: "Makkah" }, MED: { en: "Madinah", id: "Madinah" } };
const FALLBACK: Record<string, string> = { MAK: "clock", MED: "med-umbrellas" };
/** Pictures of the surroundings for hotels without their own, varied. */
const AROUND: Record<string, string[]> = { MAK: ["clock", "clock-marwa", "mak-night", "haram-minarets", "kaaba-tower", "haram-gate"], MED: ["med-umbrellas", "med-piazza", "med-dusk", "med-arcade"] };
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function Stays({ ws }: { ws: Workspace }) {
  const { locale } = useLocale();
  const t = useT();
  const used = usedStays(ws);
  // The other offers Rihla weighed, each hotel pair once (two area
  // searches can return the same one) and none already in a package.
  const taken = new Set(used.map((s) => s.name));
  const others = ws.stays.items.filter((s) => s.used_by.length === 0 && !taken.has(s.name) && (taken.add(s.name), true)).slice(0, 6);
  if (used.length === 0 && others.length === 0) return null;

  return (
    <section className="grain relative bg-paper text-ink">
      <div className="mx-auto max-w-[80rem] px-5 py-20 md:px-12 md:py-28">
        <p className="font-mono text-[11px] uppercase tracking-[.24em] text-brass">{say(C.stayKicker, locale)}</p>
        <h2 className="mt-3 max-w-3xl font-display text-[clamp(2.1rem,4.4vw,4rem)] leading-[1] tracking-[-0.035em]">{say(C.stayTitle, locale)}</h2>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">{say(C.stayLead, locale)}</p>

        <div className="mt-14 space-y-20">
          {used.map((card) => (
            <Offer key={card.id} card={card} tiers={card.used_by.map((x) => t.tiers[x] ?? x).join(" · ")} recommended={!!ws.recommendation?.tier && card.used_by.includes(ws.recommendation.tier)} />
          ))}
        </div>

        {others.length > 0 && (
          <div className="mt-20">
            <p className="font-mono text-[10.5px] uppercase tracking-[.2em] text-muted">{say(C.otherStays, locale)}</p>
            <div className="mt-5 flex snap-x gap-4 overflow-x-auto pb-4 [&::-webkit-scrollbar]:hidden">
              {others.map((c) => (
                <Other key={c.id} card={c} />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Offer({ card, tiers, recommended }: { card: StayCard; tiers: string; recommended: boolean }) {
  const { locale } = useLocale();
  const parts = partsOf(card);
  return (
    <article>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-4">
        <p className="flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1 font-mono text-[10.5px] uppercase tracking-[.14em] ${recommended ? "bg-ink text-paper" : "border border-ink/20 text-ink-soft"}`}>{tiers}</span>
          {recommended && <span className="text-[13px] text-brass">★ {say(C.recommended, locale)}</span>}
        </p>
        <p className="font-display text-[22px] tnum">
          {rupiah(card.total_idr)} <span className="font-sans text-[12px] text-muted">· {parts.reduce((n, p) => n + p.nights, 0)} {locale === "id" ? "malam" : "nights"}</span>
        </p>
      </div>
      <div className={`grid gap-5 ${parts.length > 1 ? "lg:grid-cols-[1.35fr_1fr]" : ""}`}>
        {parts.map((p, i) => (
          <PartCard key={`${p.city}-${p.name}`} p={p} big={i === 0} card={card} />
        ))}
      </div>
    </article>
  );
}

function PartCard({ p, big, card }: { p: Part; big: boolean; card: StayCard }) {
  const { locale } = useLocale();
  const { conversationId } = useConversation();
  const s = p.stay;
  const pic = s ? heroOf(s) : FALLBACK[p.city]!;
  const truth = s ? s.media.find((m) => m.id === pic)?.truth : "nearby";
  const groups = useMemo(() => (s ? around(s, 1000) : []), [s]);
  // The supplier's distance when the hotel is not one of Niyvaru's (only the
  // Makkah half carries one).
  const metres = s?.walk.m ?? (p.city === "MAK" ? card.station_m : undefined);
  const mins = s?.walk.min ?? (metres ? Math.max(1, Math.ceil((metres * 1.25) / 75)) : undefined);

  return (
    <motion.div
      className={`group relative flex min-h-[34rem] flex-col overflow-hidden rounded-[28px] bg-night text-white ${big ? "" : "lg:min-h-0"}`}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-10% 0px" }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={still(pic)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[2.4s] ease-out group-hover:scale-[1.06]" />
      <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.96),rgba(15,14,11,.55)_50%,rgba(15,14,11,.1))]" />
      {truth && truth !== "own" && (
        <span className="absolute right-4 top-4 rounded-full bg-night/70 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[.14em] text-gold">{s ? (truth === "building" ? (locale === "id" ? "Gedungnya" : "The building") : locale === "id" ? "Sekitarnya" : "Nearby") : say(C.aroundOnly, locale)}</span>
      )}

      <div className="relative mt-auto p-6 md:p-8">
        <p className="font-mono text-[11px] uppercase tracking-[.2em] text-gold">
          {say(CITY[p.city], locale)} · {say(C.nightsHere(p.nights), locale)}
          {s && <span className="ml-2 text-white/50">· {say(C.partner, locale)}</span>}
        </p>
        <h3 className="mt-2 font-display text-[clamp(1.7rem,2.6vw,2.5rem)] leading-[1.02] tracking-[-0.025em]">{p.name}</h3>
        {s && <p className="mt-2 max-w-lg text-[14.5px] leading-relaxed text-white/75">{say(s.line, locale)}</p>}

        <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
          {mins !== undefined && (
            <div>
              <p className="font-display text-[56px] leading-none text-gold tnum">
                {mins}
                <span className="ml-1 font-sans text-[14px] text-white/70">{say(C.walk, locale)}</span>
              </p>
              <p className="mt-1 text-[12.5px] text-white/55">
                {metres ? `${metres} ${say(C.m, locale)}` : say(C.toMosque, locale)}
                {s ? ` · ${say(s.walk.side, locale)}` : ""}
              </p>
            </div>
          )}
          {s && (
            <ul className="max-w-sm space-y-1.5 text-[13px] leading-snug text-white/80">
              {s.promises.slice(0, big ? 3 : 2).map((x, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rotate-45 bg-gold" />
                  {say(x, locale)}
                </li>
              ))}
            </ul>
          )}
        </div>

        {groups.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-1.5">
            {groups.slice(0, big ? 6 : 4).map((g) => (
              <span key={g.group.key} className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] text-white/80 backdrop-blur">
                <span className="h-1.5 w-1.5 rotate-45" style={{ background: GROUP_COLOR[g.group.key] }} />
                {g.items.length} {say(g.group.one, locale).toLowerCase()} · {g.items[0]!.min}′
              </span>
            ))}
          </div>
        )}

        {s && (
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href={exploreHref("walk", s.id, conversationId)} className="flex items-center gap-2.5 rounded-full bg-gold py-1.5 pl-1.5 pr-5 text-[13.5px] font-semibold text-night transition hover:bg-[#dcc394]">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-night text-[12px] text-gold">➝</span>
              {say(C.seeWalk, locale)}
            </Link>
            <Link href={exploreHref("near", s.id, conversationId)} className="rounded-full border border-white/30 px-4 py-2.5 text-[13.5px] text-white/90 transition hover:border-gold">
              ◎ {say(C.seeAround, locale)}
            </Link>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function Other({ card }: { card: StayCard }) {
  const { locale } = useLocale();
  const { sendText, busy } = useConversation();
  const parts = partsOf(card);
  const s: Stay | undefined = parts.find((p) => p.stay)?.stay;
  const pool = AROUND[parts[0]!.city]!;
  const pic = s ? heroOf(s) : pool[hash(card.id) % pool.length]!;
  return (
    <div className="relative w-[17rem] shrink-0 snap-start overflow-hidden rounded-[22px] border border-line bg-card">
      <div className="relative h-36">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={still(pic)} alt="" loading="lazy" className="h-full w-full object-cover" />
        {card.station_m !== undefined && <span className="absolute bottom-2 left-2 rounded-full bg-night/80 px-2.5 py-1 font-mono text-[10.5px] text-gold">{card.station_m} m</span>}
      </div>
      <div className="p-4">
        <p className="line-clamp-2 text-[14px] font-medium leading-snug">{parts.map((p) => p.name).join(" · ")}</p>
        <p className="mt-1 text-[12px] text-muted">
          {card.stars ? "★".repeat(card.stars) : ""} {card.area ?? ""}
        </p>
        <div className="mt-3 flex items-center justify-between">
          <span className="font-display text-[18px] tnum">{rupiah(card.total_idr)}</span>
          <button disabled={busy} onClick={() => sendText(say(C.preferMsg(parts.map((p) => p.name).join(" + ")), locale))} className="rounded-full border border-ink/20 px-3 py-1 text-[12px] transition hover:bg-ink hover:text-paper disabled:opacity-40">
            {say(C.preferThis, locale)}
          </button>
        </div>
      </div>
    </div>
  );
}
