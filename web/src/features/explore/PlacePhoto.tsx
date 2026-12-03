"use client";
// The picture at the top of the detail card (any place, hotel or place to
// eat): the first of its spotlight pictures, labelled the same way, with a
// way back to the spotlight.
import { useT, useLocale } from "@/i18n";
import type { ExploreProfile } from "@/lib/api/client";
import { selectionOf, usePromoMedia } from "./usePromo";

export function PlacePhoto({ id, profile, onOpen }: { id: string; profile: ExploreProfile; onOpen: () => void }) {
  const t = useT();
  const { locale } = useLocale();
  const { media, loading } = usePromoMedia(selectionOf(id, profile));
  if (loading) return <div className="-mx-5 -mt-5 mb-4 aspect-[16/9] animate-pulse rounded-t-[20px] bg-white/[.06]" />;
  const cur = media[0];
  if (!cur) return null;
  const label = cur.dish ? t.explore.spot.dish(locale === "id" ? cur.dish.id : cur.dish.en) : t.explore.spot.source[cur.source];
  return (
    <figure className="relative -mx-5 -mt-5 mb-4 overflow-hidden rounded-t-[20px] bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cur.src} alt={label} className="aspect-[16/9] w-full object-cover" loading="lazy" />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night/90 via-transparent to-night/30" />
      <span
        className={`absolute left-3 top-3 rounded-full px-2.5 py-1 font-mono text-[9.5px] font-medium uppercase tracking-[.12em] backdrop-blur-md ${cur.source === "illustration" || cur.source === "render" ? "bg-night/70 text-white/80" : "bg-gold text-night"}`}
      >
        {label}
      </span>
      <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-2.5">
        {cur.author ? (
          <a href={cur.page} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-[10.5px] text-white/70 hover:text-white">
            {t.explore.spot.credit(cur.author, cur.license ?? "")} ↗
          </a>
        ) : (
          <span />
        )}
        <button onClick={onOpen} className="shrink-0 rounded-full border border-gold/60 bg-night/60 px-3 py-1 text-[11px] font-medium text-white backdrop-blur transition hover:bg-gold hover:text-night">
          ✦ {t.explore.spot.highlight}
          {media.length > 1 ? ` · ${media.length}` : ""}
        </button>
      </figcaption>
    </figure>
  );
}
