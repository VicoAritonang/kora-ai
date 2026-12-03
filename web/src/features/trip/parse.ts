// Reading the planner's workspace in Niyvaru's terms: an Umrah stay offer
// names two hotels ("Makkah: A (5 nights) + Madinah: B (4 nights)"), which
// are matched to Niyvaru's own stays (photos, the walk, the promises); a
// flight card names its airports in its times ("2027-03-01 19:00 CGK").
import type { FlightCard, StayCard, Workspace } from "@/lib/api/client";
import { STAYS, type City, type Stay } from "@/features/lite/pack";
import { exploreHref as liteHref } from "@/features/explore/mode";
import { AIRPORTS } from "./airports";

export type Part = { city: City; name: string; nights: number; stay?: Stay };

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Niyvaru's stay for a supplier's hotel name, when it is one of ours
 * (in that city: some brands stand in both). */
export function stayByName(name: string, city?: City): Stay | undefined {
  const n = norm(name);
  if (n.length < 5) return undefined;
  const pool = city ? STAYS.filter((s) => s.city === city) : STAYS;
  return pool.find((s) => norm(s.name) === n) ?? pool.find((s) => n.includes(norm(s.name)) || norm(s.name).includes(n));
}

/** The hotels of a stay offer, city by city. */
export function partsOf(c: Pick<StayCard, "name">): Part[] {
  const out: Part[] = [];
  const re = /(Makkah|Madinah|Jeddah):\s*(.+?)\s*\((\d+) nights?\)/g;
  for (const m of c.name.matchAll(re)) {
    const city: City = m[1] === "Madinah" ? "MED" : "MAK";
    out.push({ city, name: m[2]!, nights: Number(m[3]), stay: stayByName(m[2]!, city) });
  }
  if (out.length === 0) out.push({ city: "MAK", name: c.name.replace(/\s*\(.*$/, ""), nights: 0, stay: stayByName(c.name) });
  return out;
}

/** "2027-03-01 19:00 CGK" → its parts. */
export function when(s?: string) {
  if (!s) return null;
  const [d, t, ap] = s.split(" ");
  return { date: d ?? "", time: t ?? "", airport: ap ?? "" };
}

export function airport(code?: string) {
  const a = code ? AIRPORTS[code.toUpperCase()] : undefined;
  return a ? { code: code!.toUpperCase(), city: a[0], lat: a[1], lon: a[2] } : null;
}

/** The origin airport of the trip: from the flights, else the trip state. */
export function originCode(w: Workspace | null): string | null {
  const f = w?.flights.items[0];
  const fromFlight = when(f?.depart)?.airport;
  if (fromFlight && AIRPORTS[fromFlight]) return fromFlight;
  const label = w?.trip.origin?.label ?? "";
  const m = label.match(/\(([A-Z]{3})\)/);
  if (m && AIRPORTS[m[1]!]) return m[1]!;
  const code = w?.trip.origin?.code;
  return code && AIRPORTS[code] ? code : null;
}

/** The stay offer a tier uses (the recommended one first). */
export function usedStays(w: Workspace): StayCard[] {
  const used = w.stays.items.filter((s) => s.used_by.length > 0);
  const rec = w.recommendation?.tier;
  return used.sort((a, b) => Number(b.used_by.includes(rec ?? "")) - Number(a.used_by.includes(rec ?? "")) || order(a) - order(b));
}
const TIER_ORDER: Record<string, number> = { hemat: 0, seimbang: 1, nyaman: 2 };
const order = (s: StayCard) => Math.min(...s.used_by.map((x) => TIER_ORDER[x] ?? 3));

export function usedFlights(w: Workspace): FlightCard[] {
  return [...w.flights.items].sort((a, b) => b.used_by.length - a.used_by.length || a.price_idr - b.price_idr);
}

/** The explorer, opened on this journey (Lite: the reel with these hotels). */
export function simHref(w: Workspace, conversationId: string, tier?: string): string | null {
  const rec = tier ?? w.recommendation?.tier;
  const card = w.stays.items.find((s) => rec && s.used_by.includes(rec)) ?? usedStays(w)[0];
  if (!card) return null;
  const parts = partsOf(card);
  const mak = parts.find((p) => p.city === "MAK");
  const med = parts.find((p) => p.city === "MED");
  const q = new URLSearchParams({ sim: "1", first: "MAK", from: conversationId });
  if (mak?.stay) q.set("mak", mak.stay.id);
  if (med?.stay) q.set("med", med.stay.id);
  if (mak?.nights) q.set("nm", String(mak.nights));
  if (med?.nights) q.set("nd", String(med.nights));
  const kinds = new Set(w.trip.special_requests.map((r) => r.kind));
  if (kinds.has("elderly") || kinds.has("accessibility")) q.set("who", "elders");
  else if (kinds.has("children")) q.set("who", "family");
  else if (w.trip.pax.adults === 2 && !w.trip.pax.children) q.set("who", "couple");
  return liteHref("lite", q);
}

export const exploreHref = (kind: "walk" | "near", stayId: string, conversationId: string) => liteHref("lite", { [kind]: stayId, from: conversationId });
