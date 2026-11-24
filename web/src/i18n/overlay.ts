// Dictionary overlays for a market: rename the brand everywhere, then replace
// the copy that differs. Arrays and functions are replaced whole; plain
// objects merge key by key.
import { AGENT } from "@/lib/market";

type Fn = (...args: never[]) => unknown;

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Fn ? T[K] : T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function merge<T>(base: T, over: DeepPartial<T>): T {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = isPlain(v) && isPlain(out[k]) ? merge(out[k], v as DeepPartial<unknown>) : v;
  }
  return out as T;
}

/** Replaces the default brand name ("Kora") with the market's agent. */
export function rebrand<T>(v: T): T {
  if (AGENT === "Kora") return v;
  if (typeof v === "string") return v.replace(/Kora/g, AGENT) as T;
  if (typeof v === "function") return ((...args: unknown[]) => rebrand((v as (...a: unknown[]) => unknown)(...args))) as T;
  if (Array.isArray(v)) return v.map(rebrand) as T;
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rebrand(x)])) as T;
  return v;
}
