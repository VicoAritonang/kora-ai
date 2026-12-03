// The planner's workspace, read as the film needs it: the hotels of each
// city (from the Umrah bundles), the hotels of a package, Rihla's subtitles
// per scene, and a short summary of the plan for JEV.
import type { StayCard, Workspace } from "@/lib/api/client";
import type { City, Stay } from "@/features/lite/pack";
import { partsOf } from "../parse";
import type { Scene } from "./store";

export type Hotel = {
  key: string;
  city: City;
  name: string;
  stay?: Stay;
  nights: number;
  /** Tiers whose package sleeps here. */
  tiers: string[];
  /** The cheapest bundle with this hotel (IDR, the whole stay). */
  from: number;
  card: StayCard;
};

const TIER_ORDER: Record<string, number> = { hemat: 0, seimbang: 1, nyaman: 2 };

export const hotelKey = (h: { stay?: Stay; name: string }) => h.stay?.id ?? `name:${h.name}`;

/** The hotels of a city, those the packages use first (the recommended
 * one leading), then the others the planner saw, cheapest first. */
export function hotelsOf(ws: Workspace, city: City): Hotel[] {
  const rec = ws.recommendation?.tier ?? "";
  const by = new Map<string, Hotel>();
  for (const card of ws.stays.items) {
    for (const p of partsOf(card)) {
      if (p.city !== city) continue;
      const key = hotelKey(p);
      const h = by.get(key);
      if (!h) by.set(key, { key, city, name: p.stay?.name ?? p.name, stay: p.stay, nights: p.nights, tiers: [...card.used_by], from: card.total_idr, card });
      else {
        h.tiers = [...new Set([...h.tiers, ...card.used_by])];
        if (card.used_by.length > 0 || card.total_idr < h.from) {
          h.from = Math.min(h.from, card.total_idr);
          if (card.used_by.length > 0) h.card = card;
        }
      }
    }
  }
  const rank = (h: Hotel) => (h.tiers.includes(rec) ? -1 : h.tiers.length ? Math.min(...h.tiers.map((x) => TIER_ORDER[x] ?? 3)) : 9);
  return [...by.values()].sort((a, b) => rank(a) - rank(b) || Number(!!b.stay) - Number(!!a.stay) || a.from - b.from).slice(0, 14);
}

/** The hotels a package sleeps in, by city. */
export function tierHotels(ws: Workspace, tier: string): Partial<Record<City, Hotel>> {
  const out: Partial<Record<City, Hotel>> = {};
  for (const city of ["MAK", "MED"] as City[]) {
    const h = hotelsOf(ws, city).find((x) => x.tiers.includes(tier));
    if (h) out[city] = h;
  }
  return out;
}

export type Captions = Partial<Record<"summary" | Scene, string>>;

const TAGS: Record<string, "summary" | Scene> = { summary: "summary", flights: "flights", stays: "stays", plan: "plan", packages: "packages" };

/** Rihla's subtitles: "[flights] …" paragraphs, one per scene. Older or
 * template narrations without tags give their first paragraph as the
 * summary. */
export function captions(text: string): Captions {
  const out: Captions = {};
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  for (const p of paras) {
    const m = p.match(/^\[(\w+)\]\s*/);
    const key = m ? TAGS[m[1]!.toLowerCase()] : undefined;
    const body = m ? p.slice(m[0].length) : p;
    if (key) out[key] = out[key] ? `${out[key]} ${body}` : body;
    else if (!out.summary) out.summary = body;
  }
  return out;
}

/** What the page shows, in a few lines, for JEV. */
export function planContext(ws: Workspace | null): string {
  if (!ws) return "";
  const lines: string[] = [];
  for (const p of ws.packages) lines.push(`${p.tier}: ${p.stay} · ${p.flight}`);
  if (ws.recommendation?.tier) lines.push(`recommended: ${ws.recommendation.tier}`);
  if (ws.itinerary.length) lines.push(`days: ${ws.itinerary.map((d) => d.title).join(" | ")}`);
  return lines.join("\n").slice(0, 1400);
}
