// Two ways to draw the same world. "full" is the explorer as designed (a
// desktop graphics card: shadows, bloom, reflections, the crowd at the
// Prophet's Mosque, 60 fps). "lite" is for an ordinary laptop without a
// discrete GPU: one disc of the city around the main mosque (about half the
// radius of full; what lies beyond lives in the cards), its heroes in full
// (the Prophet's Mosque, the Haram, the Kaaba, the clock tower), see
// focus.ts, with the costly extras off and frames drawn only as often as
// they are needed.
export type Quality = "full" | "lite";

export type QualityPreset = {
  /** Upper bound for devicePixelRatio. */
  pixelRatio: number;
  antialias: boolean;
  powerPreference: "high-performance" | "low-power";
  shadows: boolean;
  shadowMap: number;
  bloom: boolean;
  /** Sky reflections on marble, gold and domes (PMREM). */
  reflections: boolean;
  /** Pilgrims animated on the GPU around the Prophet's Mosque. */
  crowd: number;
  /** Frames per second while something moves (0 = every display frame). */
  activeFps: number;
  /** Frames per second while nothing moves (0 = every display frame). */
  idleFps: number;
  /** Terrain: coarse segments, and the fine city cell scaled by this. */
  coarseSegments: number;
  coreCellScale: number;
  /** How far the haze ends past what is looked at (m), and the zoom-out limit. */
  fogFar: number;
  maxDist: number;
};

export const QUALITY: Record<Quality, QualityPreset> = {
  full: {
    pixelRatio: 1.5, antialias: true, powerPreference: "high-performance", shadows: true, shadowMap: 4096, bloom: true, reflections: true,
    crowd: 3200, activeFps: 0, idleFps: 0, coarseSegments: 256, coreCellScale: 1, fogFar: 7500, maxDist: 9000,
  },
  lite: {
    pixelRatio: 1, antialias: false, powerPreference: "low-power", shadows: false, shadowMap: 0, bloom: false, reflections: false,
    // In Makkah and Madinah the terrain is the disc alone, at full's street
    // cell; these apply where there is no disc.
    crowd: 0, activeFps: 30, idleFps: 10, coarseSegments: 128, coreCellScale: 2.2, fogFar: 3500, maxDist: 6000,
  },
};

const KEY = "niyvaru.explore.quality";

/** The traveller's own choice, if they made one. */
export function savedQuality(): Quality | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "full" || v === "lite" ? v : null;
  } catch {
    return null;
  }
}

export function saveQuality(q: Quality) {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}

// Graphics that share memory with the processor (laptops, phones), and
// software renderers. A discrete card is named for what it is.
const INTEGRATED = /intel|uhd|iris|radeon\(tm\) graphics|radeon graphics|vega \d|mali|adreno|powervr|apple|swiftshader|llvmpipe|software|microsoft basic/i;
const DISCRETE = /nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc(\(tm\))? a\d/i;

/** What the graphics chip is called, when the browser says. */
export function gpuName(): string {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return "";
  }
}

/** A sensible first choice: full on a discrete graphics card, lite on
 * everything else (an unknown chip is treated as a laptop). */
export function detectQuality(name = gpuName(), touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches): Quality {
  if (touch) return "lite";
  if (DISCRETE.test(name)) return "full";
  if (INTEGRATED.test(name)) return "lite";
  return "lite";
}

export function initialQuality(): Quality {
  return savedQuality() ?? detectQuality();
}
