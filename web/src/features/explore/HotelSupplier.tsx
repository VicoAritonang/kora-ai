"use client";
// The supplier part of a hotel card: what ETG lists for a map hotel (its
// own name, policies, amenities), live rates for the user's dates
// ("Retrieve hotelpage"), and a prebook that confirms one rate. Shown only
// on map hotels a supplier listing was mapped onto; other hotels keep the
// card they had. Mock data is labelled as such.
import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ApiError, api, type ExploreHotel, type ExplorePrebookResult, type ExploreRate, type ExploreRatesResult, type ExploreSupplierHotel } from "@/lib/api/client";
import { useLocale, useT } from "@/i18n";

const FIELD = "w-full rounded-xl border border-white/15 bg-white/5 px-2 py-1.5 text-xs text-white outline-none focus:border-gold [color-scheme:dark]";
const LABEL = "mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/50";

// Passport countries most pilgrims travel on; the browser's own is added.
const COUNTRIES = ["id", "my", "pk", "in", "bd", "eg", "tr", "ng", "dz", "ma", "gb", "us", "fr", "de", "sa", "ae"];

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}

function browserCountry(): string {
  if (typeof navigator === "undefined") return "id";
  const tag = navigator.language || "";
  const region = tag.split("-")[1]?.toLowerCase();
  // "en-GB" → gb; a bare language ("en", "id") says nothing about a
  // passport, so the default is the market's largest group of pilgrims.
  return region && /^[a-z]{2}$/.test(region) ? region : "id";
}

function money(n: number, currency: string, locale: string) {
  try {
    return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", { style: "currency", currency, maximumFractionDigits: n >= 1000 ? 0 : 2 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

function utcDate(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));
}

function errCode(e: unknown) {
  return e instanceof ApiError ? e.code : "other";
}

export function SupplierInfo({ supplier, hotelName }: { supplier: ExploreSupplierHotel; hotelName: string }) {
  const t = useT().hotelRates;
  const [open, setOpen] = useState(false);
  const mock = supplier.mode === "mock";
  return (
    <div className="mt-3 rounded-2xl border border-gold/25 bg-gold/[.06] p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[11px] font-bold text-gold">{t.listed("ETG · RateHawk")}</span>
        {mock && <span className="rounded-full bg-[#ff8a4c]/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#ffb38a]">{t.mock}</span>}
        {supplier.stars ? <span className="text-[11px] text-white/70">{"★".repeat(Math.round(supplier.stars))}</span> : null}
      </div>
      {supplier.name.toLowerCase() !== hotelName.toLowerCase() && <p className="mt-2 text-xs text-white/80">{t.listedAs(supplier.name)}</p>}
      <p className="mt-1 text-[11px] text-white/50">{t.matched(supplier.match.distance_m, supplier.match.score)}</p>
      {supplier.check_in && supplier.check_out && <p className="mt-2 text-xs text-white/80">{t.checkInOut(supplier.check_in, supplier.check_out)}</p>}
      {supplier.images && supplier.images.length > 0 && (
        <div className="mt-2 flex gap-1.5 overflow-x-auto">
          {supplier.images.slice(0, 6).map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded-lg object-cover" />
          ))}
        </div>
      )}
      {supplier.amenities && supplier.amenities.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {supplier.amenities.slice(0, open ? 16 : 6).map((a) => (
            <span key={a} className="rounded-full bg-white/8 px-2 py-0.5 text-[11px] text-white/75">{a}</span>
          ))}
        </div>
      )}
      {((supplier.policies?.length ?? 0) > 0 || supplier.extra_info) && (
        <button className="mt-2 text-[11px] font-medium text-gold underline-offset-2 hover:underline" onClick={() => setOpen(!open)}>
          {t.policies} {open ? "▴" : "▾"}
        </button>
      )}
      {open && (
        <ul className="mt-1 space-y-0.5 text-[11px] leading-relaxed text-white/70">
          {supplier.policies?.map((p) => <li key={p}>· {p}</li>)}
          {supplier.extra_info && <li className="text-white/80">· {supplier.extra_info}</li>}
        </ul>
      )}
      {mock && <p className="mt-2 text-[10px] leading-relaxed text-white/45">{t.mockNote}</p>}
    </div>
  );
}

export function HotelRates({ hotel }: { hotel: ExploreHotel }) {
  const t = useT().hotelRates;
  const { locale } = useLocale();
  const today = isoDay(new Date());
  const [checkIn, setCheckIn] = useState(addDays(today, 14));
  const [checkOut, setCheckOut] = useState(addDays(today, 17));
  const [adults, setAdults] = useState(2);
  const [ages, setAges] = useState<number[]>([]);
  const [rooms, setRooms] = useState(1);
  const [residency, setResidency] = useState(browserCountry);
  const [all, setAll] = useState(false);
  const countries = useMemo(() => (COUNTRIES.includes(residency) ? COUNTRIES : [residency, ...COUNTRIES]), [residency]);
  const regionName = useMemo(() => {
    try {
      const dn = new Intl.DisplayNames([locale === "id" ? "id" : "en"], { type: "region" });
      return (c: string) => dn.of(c.toUpperCase()) ?? c.toUpperCase();
    } catch {
      return (c: string) => c.toUpperCase();
    }
  }, [locale]);

  const rates = useMutation<ExploreRatesResult, unknown>({
    mutationFn: () => api.hotelRates(hotel.id, { check_in: checkIn, check_out: checkOut, adults, children: ages, rooms, residency }),
  });
  const prebook = useMutation<ExplorePrebookResult, unknown, ExploreRate>({
    mutationFn: (r) => api.hotelPrebook(hotel.id, r.book_hash, rates.data?.nights ?? 1),
  });
  const picked = prebook.variables;
  const res = rates.data;
  const shown = res ? (all ? res.rates : res.rates.slice(0, 5)) : [];

  const check = () => {
    prebook.reset();
    setAll(false);
    rates.mutate();
  };

  return (
    <div className="mt-3 rounded-2xl bg-white/5 p-3">
      <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.checkTitle}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label>
          <span className={LABEL}>{t.checkIn}</span>
          <input
            type="date"
            className={FIELD}
            min={today}
            value={checkIn}
            onChange={(e) => {
              const v = e.target.value;
              setCheckIn(v);
              if (v && checkOut <= v) setCheckOut(addDays(v, 1));
            }}
          />
        </label>
        <label>
          <span className={LABEL}>{t.checkOut}</span>
          <input type="date" className={FIELD} min={checkIn ? addDays(checkIn, 1) : today} max={checkIn ? addDays(checkIn, 30) : undefined} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
        </label>
        <label>
          <span className={LABEL}>{t.adults}</span>
          <select className={FIELD} value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label>
          <span className={LABEL}>{t.children}</span>
          <select className={FIELD} value={ages.length} onChange={(e) => setAges(Array.from({ length: Number(e.target.value) }, (_, i) => ages[i] ?? 8))}>
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {ages.map((a, i) => (
          <label key={i}>
            <span className={LABEL}>{t.childAge(i + 1)}</span>
            <select className={FIELD} value={a} onChange={(e) => setAges(ages.map((x, j) => (j === i ? Number(e.target.value) : x)))}>
              {Array.from({ length: 18 }, (_, n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        ))}
        <label>
          <span className={LABEL}>{t.rooms}</span>
          <select className={FIELD} value={rooms} onChange={(e) => setRooms(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label>
          <span className={LABEL}>{t.residency}</span>
          <select className={FIELD} value={residency} onChange={(e) => setResidency(e.target.value)}>
            {countries.map((c) => <option key={c} value={c}>{regionName(c)}</option>)}
          </select>
        </label>
      </div>
      <button
        className="mt-3 w-full rounded-full bg-gold px-3 py-2 text-xs font-bold text-night transition hover:brightness-110 disabled:opacity-60"
        disabled={rates.isPending || !checkIn || !checkOut || checkOut <= checkIn}
        onClick={check}
      >
        {rates.isPending ? t.checking : t.check}
      </button>

      {rates.isError && <p className="mt-2 text-xs text-[#ff9c8a]">{t.errors[errCode(rates.error)] ?? t.errors.other}</p>}

      {res && (
        <div className="mt-3">
          <p className="text-[11px] text-white/55">
            {t.nights(res.nights)} · {res.check_in} → {res.check_out}
            {res.mode === "mock" && <span className="ml-1 font-medium text-[#ffb38a]">({t.mock})</span>}
          </p>
          {res.rates.length === 0 && <p className="mt-2 text-xs text-white/75">{t.soldOut}</p>}
          <ul className="mt-2 space-y-2">
            {shown.map((r) => {
              const mine = picked?.book_hash === r.book_hash;
              return (
                <li key={r.book_hash} className={`rounded-xl border p-2.5 ${mine ? "border-gold/70 bg-gold/10" : "border-white/10 bg-night/40"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.room_name}</p>
                      <p className="text-[11px] text-white/65">{t.meals[r.meal] ?? r.meal}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-display text-base font-normal leading-tight">{money(r.total, r.currency, locale)}</p>
                      <p className="text-[10px] text-white/50">{t.total(res.nights, res.rooms)}</p>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-white/55">
                    {money(r.per_night, r.currency, locale)}
                    {t.perNight}
                  </p>
                  <p className={`mt-1 text-[11px] ${r.refundable ? "text-[#8fd3b4]" : "text-white/55"}`}>
                    {r.refundable && r.free_cancellation_before ? t.freeCancel(utcDate(r.free_cancellation_before, locale)) : t.nonRefundable}
                  </p>
                  {r.pay_at_hotel.map((x) => (
                    <p key={x.name} className="text-[11px] text-white/55">{t.payAtHotel(`${money(x.amount, x.currency, locale)} ${x.name}`)}</p>
                  ))}
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[11px] text-[#ffb38a]">{r.rooms_left && r.rooms_left <= 3 ? t.left(r.rooms_left) : ""}</span>
                    <button
                      className="rounded-full border border-white/25 px-3 py-1 text-[11px] font-medium transition hover:border-gold hover:bg-gold hover:text-night disabled:opacity-50"
                      disabled={prebook.isPending}
                      onClick={() => prebook.mutate(r)}
                    >
                      {prebook.isPending && mine ? t.confirming : t.select}
                    </button>
                  </div>
                  {mine && prebook.isError && <p className="mt-2 text-[11px] text-[#ff9c8a]">{t.errors[errCode(prebook.error)] ?? t.errors.other}</p>}
                  {mine && prebook.data && <Confirmed before={r} res={prebook.data} />}
                </li>
              );
            })}
          </ul>
          {!all && res.rates.length > shown.length && (
            <button className="mt-2 text-[11px] font-medium text-gold hover:underline" onClick={() => setAll(true)}>
              {t.showAll(res.rates.length)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Confirmed({ before, res }: { before: ExploreRate; res: ExplorePrebookResult }) {
  const t = useT().hotelRates;
  const { locale } = useLocale();
  return (
    <div className={`mt-2 rounded-lg p-2 text-[11px] leading-relaxed ${res.price_changed ? "bg-[#ff8a4c]/15 text-[#ffcfb5]" : "bg-[#8fd3b4]/12 text-[#bff3e4]"}`}>
      <p className="font-bold">{res.price_changed ? "⚠ " : "✓ "}{t.confirmed}: {money(res.rate.total, res.rate.currency, locale)}</p>
      <p className="mt-0.5">
        {res.price_changed ? t.priceUp(money(before.total, before.currency, locale), money(res.rate.total, res.rate.currency, locale), res.max_increase_pct) : t.confirmedNote}
      </p>
      <p className="mt-1 text-white/55">{t.bookingSoon}</p>
    </div>
  );
}
