// Formatting only — no money arithmetic happens in the client
// (ENGINEERING_STANDARDS §1.2). The one exception is the display conversion:
// the server computes every total in IDR and names a display currency with a
// fixed rate (/meta "display"); IDR amounts are shown in that currency at
// that rate, exactly as the narrator and the verifier write them.
import type { Money } from "@/lib/api/client";
import { defaultDisplay } from "@/lib/market";

const minor: Record<string, number> = { IDR: 0, JPY: 0, KRW: 0 };

// The UI language picks the number/date locale (set by I18nProvider).
let current = "id-ID";
export function setFormatLocale(locale: string) {
  current = locale;
}
export const formatLocale = () => current;

export type Display = { currency: string; idr_per_unit: number };
let display: Display = defaultDisplay;

/** Sets the display currency from the API's /meta. */
export function setDisplay(d: Display | null | undefined) {
  if (d && d.currency && d.idr_per_unit > 0) display = d;
}
export const displayCurrency = () => display.currency;

export function money(m: Money | null | undefined, locale = current): string {
  if (!m) return "—";
  if (m.currency === "IDR" && display.currency !== "IDR") {
    // Whole display units, rounded half up — the server's locale.Units.
    const units = Math.round(m.amount / display.idr_per_unit);
    return fmt(units, display.currency, 0, locale);
  }
  const exp = minor[m.currency] ?? 2;
  return fmt(m.amount / 10 ** exp, m.currency, exp, locale);
}

function fmt(value: number, currency: string, maxDigits: number, locale: string) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    // "Rp 17,850,000" / "$1,250" in English rather than "IDR …" / "US$ …".
    currencyDisplay: locale.startsWith("en") || currency === "USD" ? "narrowSymbol" : "symbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  }).format(value);
}

/** An IDR amount from the server, shown in the display currency. */
export function rupiah(amount: number | null | undefined, locale = current): string {
  if (amount === null || amount === undefined) return "—";
  return money({ amount, currency: "IDR" }, locale);
}

export function date(iso: string | null | undefined, locale = current): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(d);
}

export function dayDate(iso: string | null | undefined, locale = current): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(d);
}

export function dateTime(iso: string | null | undefined, locale = current): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function isExpired(iso: string | null | undefined): boolean {
  return !!iso && new Date(iso).getTime() < Date.now();
}
