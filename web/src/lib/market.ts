// The product line this build serves (NEXT_PUBLIC_MARKET, baked in at build
// time): "saudi" — Umrah and Saudi travel from any airport, English first,
// prices shown in US dollars — or "japan" — Indonesia → Japan, rupiah.
// Everything market-specific in the web client is chosen here.
import type { SceneTime, SceneVariant } from "@/components/scene/Scene";

export type Market = "saudi" | "japan";

export const MARKET: Market = process.env.NEXT_PUBLIC_MARKET === "japan" ? "japan" : "saudi";
export const isSaudi = MARKET === "saudi";

/** Product brand (wordmark, titles, footer) and the AI companion's name. */
export const BRAND = isSaudi ? "Niyvaru" : "Kora";
export const AGENT = isSaudi ? "Rihla" : "Kora";

/** Destination codes with their display and native names. */
export const destinations: { code: string; name: string; native: string; scene: SceneVariant }[] = isSaudi
  ? [
      { code: "UMR", name: "Makkah & Madinah", native: "مكة · المدينة", scene: "makkah" },
      { code: "MAK", name: "Makkah", native: "مكة المكرمة", scene: "makkah" },
      { code: "MED", name: "Madinah", native: "المدينة المنورة", scene: "madinah" },
      { code: "JED", name: "Jeddah", native: "جدة", scene: "jeddah" },
    ]
  : [
      { code: "OSA", name: "Osaka", native: "大阪", scene: "osaka" },
      { code: "UKY", name: "Kyoto", native: "京都", scene: "kyoto" },
      { code: "TYO", name: "Tokyo", native: "東京", scene: "tokyo" },
    ];

/** The scene each page shows. */
export const scenes: {
  hero: { v: SceneVariant; name: string; native: string; time: SceneTime }[];
  board: SceneVariant;
  final: SceneVariant;
  journeys: SceneVariant;
  tickets: SceneVariant;
  trips: SceneVariant;
  empty: SceneVariant;
  fallback: SceneVariant;
} = isSaudi
  ? {
      hero: [
        { v: "makkah", name: "Makkah", native: "مكة المكرمة", time: "dusk" },
        { v: "madinah", name: "Madinah", native: "المدينة المنورة", time: "dawn" },
        { v: "jeddah", name: "Jeddah", native: "جدة", time: "night" },
      ],
      board: "desert",
      final: "madinah",
      journeys: "madinah",
      tickets: "makkah",
      trips: "makkah",
      empty: "desert",
      fallback: "desert",
    }
  : {
      hero: [
        { v: "osaka", name: "Osaka", native: "大阪", time: "dusk" },
        { v: "kyoto", name: "Kyoto", native: "京都", time: "dawn" },
        { v: "tokyo", name: "Tokyo", native: "東京", time: "night" },
      ],
      board: "fuji",
      final: "kyoto",
      journeys: "fuji",
      tickets: "tokyo",
      trips: "osaka",
      empty: "fuji",
      fallback: "fuji",
    };

/** Display currency default; the API's /meta overrides it at runtime. */
export const defaultDisplay = isSaudi ? { currency: "USD", idr_per_unit: 16400 } : { currency: "IDR", idr_per_unit: 1 };
