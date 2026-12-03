// /explore comes in two separate experiences, each on its own route:
//   /explore/full  the 3D map (three.js). Its drawing quality is a separate
//                  setting inside it (engine/quality.ts: "full" for a desktop
//                  graphics card, "lite" for an ordinary laptop).
//   /explore/lite  the 2D journey (film/photo reel, guided story, 2D map
//                  world). It never loads three.js.
// /explore itself only chooses one and redirects, keeping the query string.
import { detectQuality } from "./engine/quality";

export type ExploreMode = "full" | "lite";

const KEY = "niyvaru.explore.mode";
// Before the split, this key held the experience ("full" = 3D, "lite" = 2D).
const LEGACY = "niyvaru.explore.quality";

/** The traveller's own choice of experience, if they made one. */
export function savedMode(): ExploreMode | null {
  try {
    const v = localStorage.getItem(KEY) ?? (localStorage.getItem(LEGACY) === "full" ? "full" : null);
    return v === "full" || v === "lite" ? v : null;
  } catch {
    return null;
  }
}

export function saveMode(m: ExploreMode) {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}

/** First visit: 3D on a discrete graphics card, the 2D journey elsewhere. */
export function initialMode(): ExploreMode {
  return savedMode() ?? (detectQuality() === "full" ? "full" : "lite");
}

/** Links that only the 2D journey understands (from a trip page, the old map world). */
const LITE_ONLY = ["sim", "walk", "near", "v"];

/** Where /explore?<params> should go. */
export function modeFor(params: URLSearchParams, mode: ExploreMode = initialMode()): ExploreMode {
  return LITE_ONLY.some((k) => params.has(k)) ? "lite" : mode;
}

/** The URL of one experience, with an optional query. */
export function exploreHref(mode: ExploreMode, query?: string | URLSearchParams | Record<string, string>): string {
  const q = query === undefined ? "" : new URLSearchParams(query).toString();
  return `/explore/${mode}${q ? `?${q}` : ""}`;
}
