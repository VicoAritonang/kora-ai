"use client";
// "Is this real?": the same spot as the 3D map, in street photos. With a
// Google Maps Embed API key (NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY; the Embed
// API has no usage charge) the panorama opens inside the explorer, facing
// the way the 3D camera looks. Without one, the panel links to Street View
// and Google Maps at that spot (Maps URLs need no key). Either way the
// panel shows real, freely licensed photos taken near the spot (Wikimedia
// Commons, no key). No Google imagery or data is copied into the 3D scene.
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useT } from "@/i18n";
import type { World } from "./engine/World";
import { commonsPhotos } from "./commons";
import { useExplore } from "./store";

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY ?? "";

const ll = (lat: number, lon: number) => `${lat.toFixed(6)},${lon.toFixed(6)}`;
export const panoUrl = (lat: number, lon: number, heading: number) =>
  `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${ll(lat, lon)}&heading=${Math.round(heading)}&pitch=0&fov=80`;
export const mapsUrl = (lat: number, lon: number) => `https://www.google.com/maps/search/?api=1&query=${ll(lat, lon)}`;
const embedUrl = (lat: number, lon: number, heading: number) =>
  `https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(KEY)}&location=${ll(lat, lon)}&heading=${Math.round(heading)}&pitch=0&fov=80`;

const LINK = "rounded-full border border-white/20 px-3 py-1.5 text-xs font-medium text-white transition hover:border-gold hover:bg-gold hover:text-night";

/** Opens the street photos of a place on the map. */
export function StreetButton({ world, id, name }: { world: World; id: string; name?: string }) {
  const t = useT();
  return (
    <button
      className={LINK}
      onClick={() => {
        const p = world.latLonOf(id);
        if (p) useExplore.getState().set({ street: { ...p, heading: world.heading(), name } });
      }}
    >
      {t.explore.street.open} ↗
    </button>
  );
}

export function StreetPanel() {
  const t = useT();
  const { street, pick } = useExplore(useShallow((s) => ({ street: s.street, pick: s.streetPick })));
  if (pick && !street) {
    return (
      <motion.p
        className="pointer-events-none absolute left-1/2 top-[124px] z-20 -translate-x-1/2 rounded-full border border-gold/50 bg-night/80 px-4 py-2 text-sm text-white backdrop-blur-md"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {t.explore.street.pickHint}
      </motion.p>
    );
  }
  if (!street) return null;
  const close = () => useExplore.getState().set({ street: null });
  return (
    <motion.aside
      key={`${street.lat},${street.lon}`}
      className="absolute bottom-[96px] right-3 z-30 max-h-[calc(100vh-200px)] w-[min(420px,calc(100vw-24px))] overflow-y-auto rounded-[20px] border border-white/12 bg-night/85 shadow-2xl backdrop-blur-md md:bottom-6"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.16em] text-gold">{t.explore.street.title}</p>
          {street.name && <p className="mt-1 truncate font-display text-[20px] leading-tight">{street.name}</p>}
          <p className="mt-0.5 font-mono text-[11px] text-white/50">{t.explore.street.coords(street.lat, street.lon)}</p>
        </div>
        <button onClick={close} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label={t.close}>
          ✕
        </button>
      </div>
      {KEY && (
        <iframe
          title={t.explore.street.title}
          src={embedUrl(street.lat, street.lon, street.heading)}
          className="aspect-[16/10] w-full border-0 bg-black"
          loading="lazy"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}
      <CommonsGallery lat={street.lat} lon={street.lon} />
      <div className="flex flex-wrap items-center gap-1.5 px-5 pt-3">
        {/* The 3D camera's heading, as a compass needle. */}
        <span className="relative mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-gold/50" title={`${Math.round(street.heading)}°`}>
          <span className="absolute bottom-1/2 left-[calc(50%-1px)] h-3.5 w-[2px] origin-bottom bg-gold" style={{ transform: `rotate(${street.heading}deg)` }} />
          <span className="font-mono text-[8px] text-white/50">N</span>
        </span>
        <a className={`${LINK} border-gold/60 bg-gold/20`} href={panoUrl(street.lat, street.lon, street.heading)} target="_blank" rel="noopener noreferrer">
          {t.explore.street.openPano} ↗
        </a>
        <a className={LINK} href={mapsUrl(street.lat, street.lon)} target="_blank" rel="noopener noreferrer">
          {t.explore.street.openMaps} ↗
        </a>
      </div>
      <p className="px-5 pb-4 pt-3 text-[11px] leading-relaxed text-white/50">{t.explore.street.note}</p>
    </motion.aside>
  );
}

/** Real, freely licensed photos taken near the spot (Wikimedia Commons):
 * the chosen one large with its credit, the others as a strip. */
function CommonsGallery({ lat, lon }: { lat: number; lon: number }) {
  const t = useT();
  const [pick, setPick] = useState(0);
  const q = useQuery({
    // ~10 m buckets, so a nearby click reuses the answer.
    queryKey: ["commons", lat.toFixed(4), lon.toFixed(4)],
    queryFn: ({ signal }) => commonsPhotos(lat, lon, signal),
    staleTime: 3_600_000,
    retry: 1,
  });
  useEffect(() => setPick(0), [lat, lon]);
  const photos = (q.data ?? []).slice(0, 12);
  const cur = photos[Math.min(pick, photos.length - 1)];
  return (
    <section className="px-5 pt-1">
      <p className="mb-2 font-mono text-[10px] font-medium uppercase tracking-[.14em] text-white/55">{t.explore.street.photos}</p>
      {q.isLoading && <div className="aspect-[16/10] w-full animate-pulse rounded-2xl bg-white/[.06]" />}
      {q.isError && <p className="rounded-2xl bg-white/5 px-3 py-3 text-sm text-white/60">{t.explore.street.photosError}</p>}
      {q.isSuccess && !cur && <p className="rounded-2xl bg-white/5 px-3 py-3 text-sm text-white/60">{t.explore.street.photosNone}</p>}
      {cur && (
        <>
          <a href={cur.page} target="_blank" rel="noopener noreferrer" className="group relative block overflow-hidden rounded-2xl bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={cur.id} src={cur.large} srcSet={`${cur.thumb} 480w, ${cur.large} 1280w`} sizes="400px" alt={cur.title} className="aspect-[16/10] w-full object-cover transition duration-700 group-hover:scale-[1.02]" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-8 text-[11px] leading-snug text-white/85">
              <span className="line-clamp-1 font-medium text-white">{cur.title}</span>
              <span className="line-clamp-1">{t.explore.street.photoMeta(cur.author, cur.license, cur.distM)} ↗</span>
            </span>
          </a>
          {photos.length > 1 && (
            <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => setPick(i)}
                  aria-label={p.title}
                  aria-pressed={i === pick}
                  className={`h-12 w-[72px] shrink-0 overflow-hidden rounded-lg border transition ${i === pick ? "border-gold" : "border-transparent opacity-70 hover:opacity-100"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <p className="mt-1.5 text-[10.5px] leading-snug text-white/45">{t.explore.street.photosCredit}</p>
        </>
      )}
    </section>
  );
}
