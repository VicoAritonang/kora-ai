// The pack's indexes and the few decisions made from it: everything is
// looked up by id in constant time, built once when the chunk loads.
import { media, MEDIA, pick } from "./media";
import { ALL_MOMENTS, chapters, holdOf, journey } from "./moments";
import { BAND_WORDS, bandFor, cityOf, FIT_WORDS, minutesFor, STAYS } from "./stays";
import { TABLES } from "./tables";
import type { Band, City, Fit, Hour, Media, Moment, Stay, Table, Tx } from "./types";

export type { Band, City, Fit, Hour, Media, Moment, Stay, Table, Tx };
export { alongside, around, bearing, compass, gateFor, GROUPS, metres, placeOf, STREET, walkMin } from "./nearby";
export type { Group, Landmark, Near, Spot, SpotKind } from "./nearby";
export { BAND_WORDS, FIT_WORDS, MEDIA, ALL_MOMENTS, bandFor, chapters, cityOf, holdOf, journey, media, minutesFor, pick, STAYS, TABLES };

const STAY = new Map(STAYS.map((s) => [s.id, s]));
const TABLE = new Map(TABLES.map((x) => [x.id, x]));
const BY_CITY: Record<City, Stay[]> = { MAK: STAYS.filter((s) => s.city === "MAK"), MED: STAYS.filter((s) => s.city === "MED") };

export const stayOf = (id: string | null | undefined) => (id ? STAY.get(id) : undefined);
export const tableOf = (id: string | null | undefined) => (id ? TABLE.get(id) : undefined);
export const staysIn = (c: City) => BY_CITY[c];

export const say = (x: Tx | undefined, locale: string) => (x ? (locale === "id" ? x.id : x.en) : "");

/** The first picture of a stay that shows the real place (never a stand-in). */
export const heroOf = (s: Stay) => (s.media.find((m) => m.truth !== "illustration") ?? s.media[0]!).id;

/** Rihla's three suggestions for a city: one for each feeling of the walk
 * (at the door, an easy walk, quieter), best class first; and the one it
 * would choose if nobody does. A traveller who said who is coming gets the
 * stay that suits them. */
export function suggest(city: City, who?: Fit): { three: Stay[]; pick: Stay } {
  const list = BY_CITY[city];
  const rank = (s: Stay) => (s.class === "luxury" ? 0 : 1) * 10 + (who && s.fit.includes(who) ? 0 : 1) * 5 + s.walk.min / 10;
  const best = (b: Band) => list.filter((s) => s.band === b).sort((a, z) => rank(a) - rank(z))[0];
  const three = (["door", "near", "calm"] as Band[]).map(best).filter((s): s is Stay => !!s);
  // Fill up to three when a city has no stay in one band.
  for (const s of [...list].sort((a, z) => rank(a) - rank(z))) if (three.length < 3 && !three.includes(s)) three.push(s);
  const pick = who ? (three.find((s) => s.fit.includes(who)) ?? three[0]!) : three[0]!;
  return { three, pick };
}

/** A moment's line with its blanks filled from the choices so far. */
export function lineOf(m: Moment, locale: string, ctx: { stay?: Stay; next?: City }): string {
  let s = say(m.line, locale);
  const st = ctx.stay;
  const tb = tableOf(m.table);
  const fill: Record<string, string> = {
    stay: st?.name ?? (locale === "id" ? "hotel Anda" : "your hotel"),
    min: String(st?.walk.min ?? (m.city === "MED" ? 5 : 5)),
    side: st ? say(st.walk.side, locale) : "",
    table: tb?.name ?? "",
    dish: tb ? say(tb.dish, locale).toLowerCase() : "",
    sar: tb ? `${tb.sar[0]}–${tb.sar[1]}` : "",
    tmin: String(tb?.walkMin ?? ""),
    to: ctx.next ? cityOf(ctx.next) : "",
  };
  s = s.replace(/\{(\w+)\}/g, (_, k: string) => fill[k] ?? "");
  return s;
}

/** The picture for a moment, given the stay chosen in its city. */
export function mediaOf(m: Moment, stay?: Stay): Media {
  if (m.table) {
    const tb = tableOf(m.table);
    if (tb) return media(tb.media[0]!.id);
  }
  if (m.mediaIfView && stay?.promises.some((p) => /Kaaba-view|mosque-view|look onto/i.test(p.en))) return media(m.mediaIfView);
  return media(m.media);
}

/** Whether a picture is a stand-in (so the screen labels it). */
export function isIllustration(id: string) {
  return id.startsWith("ill-") || id.startsWith("dish-");
}

/** The planner's first message, in the traveller's words. */
export function plannerPrompt(locale: string, p: { first: City; stays: Partial<Record<City, string>>; nights: Record<City, number>; who?: Fit }): string {
  const order: City[] = p.first === "MAK" ? ["MAK", "MED"] : ["MED", "MAK"];
  const total = p.nights.MAK + p.nights.MED;
  const parts = order.map((c) => {
    const s = stayOf(p.stays[c]);
    return locale === "id" ? `${cityOf(c)} ${p.nights[c]} malam${s ? ` di ${s.name}` : ""}` : `${cityOf(c)} ${p.nights[c]} nights${s ? ` at ${s.name}` : ""}`;
  });
  const who = p.who ? say(FIT_WORDS[p.who], locale).toLowerCase() : "";
  return locale === "id"
    ? `Saya ingin umrah ${total} malam: ${parts.join(", lalu ")}, pindah kota dengan kereta Haramain${who ? `, untuk ${who}` : ""}. Tolong cek ketersediaan kamar dan susun paketnya.`
    : `I'd like a ${total}-night Umrah: ${parts.join(", then ")}, travelling between the cities on the Haramain train${who ? `, for ${who}` : ""}. Please check rooms and build the packages.`;
}

/** Every id the pack points at exists (used by the tests). */
export function packProblems(): string[] {
  const out: string[] = [];
  for (const s of STAYS) {
    for (const m of s.media) if (!MEDIA.has(m.id)) out.push(`stay ${s.id}: media ${m.id}`);
    if (s.walk.min !== minutesFor(s.walk.m)) out.push(`stay ${s.id}: minutes`);
    if (!s.media.some((m) => m.truth !== "illustration")) out.push(`stay ${s.id}: no real picture`);
    if (s.promises.length < 2) out.push(`stay ${s.id}: promises`);
  }
  for (const x of TABLES) for (const m of x.media) if (!MEDIA.has(m.id)) out.push(`table ${x.id}: media ${m.id}`);
  for (const m of ALL_MOMENTS) {
    if (!MEDIA.has(m.media)) out.push(`moment ${m.id}: media ${m.media}`);
    if (m.mediaIfView && !MEDIA.has(m.mediaIfView)) out.push(`moment ${m.id}: mediaIfView ${m.mediaIfView}`);
    if (m.table && !TABLE.has(m.table)) out.push(`moment ${m.id}: table ${m.table}`);
  }
  const ids = new Set<string>();
  for (const x of [...STAYS, ...TABLES, ...ALL_MOMENTS]) {
    if (ids.has(x.id)) out.push(`duplicate id ${x.id}`);
    ids.add(x.id);
  }
  return out;
}

/** A picture for an <img>: a film's poster, a photo's small file. */
export const still = (id: string) => {
  const m = media(id);
  return m.kind === "video" ? (m.poster ?? m.sm) : m.sm;
};
