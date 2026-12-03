"use client";
// Resolves a selection (landmark, hotel, real place) into what its
// spotlight needs, and fetches the Commons photos around it once (shared by
// the spotlight and the detail card).
import { useQuery } from "@tanstack/react-query";
import type { ExploreHotel, ExplorePlace, ExplorePoi, ExploreProfile } from "@/lib/api/client";
import { commonsPhotos } from "./commons";
import { nameWords, promoMedia, type Media, type PromoSubject } from "./promo";

const FOOD = new Set(["restaurant", "fast_food", "cafe", "food_court"]);

export type Selection =
  | { type: "place"; place: ExplorePlace; subject: PromoSubject; lat: number; lon: number; radius: number }
  | { type: "hotel"; hotel: ExploreHotel; subject: PromoSubject; lat: number; lon: number; radius: number }
  | { type: "poi"; poi: ExplorePoi; subject: PromoSubject; lat: number; lon: number; radius: number };

export function selectionOf(id: string | null, profile: ExploreProfile): Selection | null {
  if (!id) return null;
  const place = profile.places.find((p) => p.id === id);
  if (place) {
    // Commons titles are mostly English.
    const name = place.name.en;
    // The Haram and the Prophet's Mosque are large: look further around.
    const radius = place.kind === "mosque" && place.id === profile.cities.find((c) => c.id === place.city)?.mosque ? 700 : place.kind === "city" ? 3000 : 450;
    return { type: "place", place, lat: place.lat, lon: place.lon, radius, subject: { kind: "landmark", id: place.id, name, city: place.city } };
  }
  const hotel = profile.hotels.find((h) => h.id === id);
  if (hotel)
    return { type: "hotel", hotel, lat: hotel.lat, lon: hotel.lon, radius: 400, subject: { kind: "hotel", id: hotel.id, name: hotel.name, city: hotel.city, images: hotel.supplier?.images } };
  const poi = profile.pois.find((p) => p.id === id);
  if (poi) {
    const food = FOOD.has(poi.kind);
    return {
      type: "poi",
      poi,
      lat: poi.lat,
      lon: poi.lon,
      radius: food ? 250 : 400,
      subject: { kind: food ? "food" : "place", id: poi.id, name: poi.name.en || poi.name.ar || "", city: poi.city, poiKind: poi.kind, cuisine: poi.cuisine, foodText: poi.food?.en },
    };
  }
  return null;
}

/** The pictures for a selection, with a loading flag. */
export function usePromoMedia(sel: Selection | null): { media: Media[]; loading: boolean } {
  const s = sel?.subject;
  const own = s?.kind === "hotel" && (s.images?.length ?? 0) > 0;
  // Places to eat and hotels only ask Commons when their name could match;
  // landmarks and public places always do (the surroundings are the point).
  const ask = !!s && !own && (s.kind === "landmark" || s.kind === "place" || nameWords(s.name).some((w) => w.length >= 4));
  const q = useQuery({
    queryKey: ["promo-photos", s?.id, sel?.radius],
    queryFn: ({ signal }) => commonsPhotos(sel!.lat, sel!.lon, signal, sel!.radius),
    enabled: ask,
    staleTime: 3_600_000,
    retry: 0,
  });
  if (!s) return { media: [], loading: false };
  return { media: promoMedia(s, q.data ?? null), loading: ask && q.isLoading };
}
