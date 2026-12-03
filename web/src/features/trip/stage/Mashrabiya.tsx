"use client";
// Mashrabiya: the carved screen of a Hijazi window, in Kiswa black and brass.
// While the trip is being planned a band of the lattice rests on every edge
// of the screen (a glint of light crawls across it, as through a real
// rawashin); between two scenes two lattice doors close over everything,
// Rihla's seal turns where they meet, and they part again on the next scene.
// The lattice is one tiny SVG tile (eight-pointed stars, khatam), repeated
// by CSS; only transforms and opacity are animated.
import { motion } from "motion/react";
import { Orb } from "@/features/orb/Orb";
import type { Sky } from "./store";

const GOLD = "#cfb27f";
const NIGHT = "#0f0e0b";

/** An eight-pointed star outline ({8/2}) at (cx, cy) with tip radius R. */
function star(cx: number, cy: number, R: number) {
  const inner = R * (Math.SQRT1_2 / Math.cos(Math.PI / 8));
  const pts: string[] = [];
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    const r = k % 2 === 0 ? R : inner;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(" ")}"/>`;
}

/** One tile of the star-and-cross lattice: stars on the corners meet tip to
 * tip at the edges, a cross opens between them, a small rosette in it.
 * Each star is drawn twice (outer strap and inner strap). */
function tile(s: number, stroke: number, alpha: number) {
  const R = s / 2;
  const corners: [number, number][] = [
    [0, 0],
    [s, 0],
    [0, s],
    [s, s],
  ];
  const stars = corners.map(([x, y]) => star(x, y, R) + star(x, y, R * 0.62)).join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">` +
    `<g fill="none" stroke="${GOLD}" stroke-opacity="${alpha}" stroke-width="${stroke}" stroke-linejoin="miter">${stars}` +
    `<circle cx="${R}" cy="${R}" r="${s * 0.07}"/>${star(R, R, s * 0.14)}</g>` +
    `<circle cx="${R}" cy="${R}" r="${s * 0.022}" fill="${GOLD}" fill-opacity="${alpha}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const LATTICE = tile(96, 1.1, 0.42);
const LATTICE_BRIGHT = tile(96, 1.3, 0.95);
const LATTICE_DOOR = tile(112, 1.2, 0.5);

// The band on the edges: solid at the frame, gone well before the content.
const EDGE_X = "min(15vw, 190px)";
const EDGE_Y = "min(14vh, 130px)";
const EDGES = [
  `linear-gradient(to right, #000, transparent ${EDGE_X}, transparent calc(100% - ${EDGE_X}), #000)`,
  `linear-gradient(to bottom, #000, transparent ${EDGE_Y}, transparent calc(100% - ${EDGE_Y}), #000)`,
].join(", ");
const masked = (image: string) => ({ maskImage: image, WebkitMaskImage: image });

export function Mashrabiya({ sky }: { sky: Sky }) {
  const closed = sky === "closed";
  const ease: [number, number, number, number] = closed ? [0.65, 0, 0.35, 1] : [0.22, 1, 0.36, 1];
  const dur = closed ? 0.85 : 1.3;
  return (
    <div className={`pointer-events-none fixed inset-0 overflow-hidden ${sky === "frame" ? "z-[35]" : "z-[45]"}`} aria-hidden>
      {/* The screen on the edges, while the trip is planned. */}
      <motion.div
        className="absolute inset-0"
        style={masked(EDGES)}
        initial={false}
        animate={{ opacity: sky === "frame" ? 1 : 0, scale: sky === "open" ? 1.08 : 1 }}
        transition={{ duration: sky === "frame" ? 1.2 : 0.5, ease: "easeInOut" }}
      >
        <div className="absolute inset-0" style={{ backgroundColor: "rgba(15,14,11,.82)", backgroundImage: LATTICE, backgroundPosition: "center" }} />
        {/* Light through the lattice: a brighter copy, shown only under a slow moving spot. */}
        <div
          className="mashrabiya-glint absolute inset-0"
          style={{
            backgroundImage: LATTICE_BRIGHT,
            backgroundPosition: "center",
            ...masked("radial-gradient(circle at center, #000 0, transparent 16%)"),
            maskSize: "300% 300%",
            WebkitMaskSize: "300% 300%",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        />
        {/* A brass double hairline where the screen meets the room. */}
        <div className="absolute inset-[10px] border border-gold/35 md:inset-[14px]" />
        <div className="absolute inset-[16px] border border-gold/15 md:inset-[22px]" />
      </motion.div>

      {/* The doors, between scenes. */}
      {(["left", "right"] as const).map((side) => (
        <motion.div
          key={side}
          className={`absolute inset-y-0 w-[calc(50%+1px)] ${side === "left" ? "left-0" : "right-0"}`}
          style={{
            backgroundColor: NIGHT,
            backgroundImage: LATTICE_DOOR,
            // Anchored on the meeting line, so the two halves read as one screen.
            backgroundPosition: side === "left" ? "right center" : "left center",
            willChange: "transform",
          }}
          initial={false}
          animate={{ x: closed ? "0%" : side === "left" ? "-102%" : "102%" }}
          transition={{ duration: dur, ease }}
        >
          {/* Frame and stile in brass. */}
          <div className={`absolute inset-y-[14px] border border-gold/30 ${side === "left" ? "left-[14px] right-[6px]" : "left-[6px] right-[14px]"}`} />
          <div className={`absolute inset-y-[22px] border border-gold/12 ${side === "left" ? "left-[22px] right-[12px]" : "left-[12px] right-[22px]"}`} />
          <div className={`absolute inset-y-0 w-[3px] bg-gradient-to-b from-gold/10 via-gold/60 to-gold/10 ${side === "left" ? "right-0" : "left-0"}`} />
          {/* Depth: the carved screen is darker toward the hinge. */}
          <div className={`absolute inset-0 ${side === "left" ? "bg-gradient-to-r" : "bg-gradient-to-l"} from-black/55 via-transparent to-transparent`} />
        </motion.div>
      ))}

      {/* Rihla's seal where the doors meet. */}
      <motion.div
        className="absolute inset-0 flex flex-col items-center justify-center"
        initial={false}
        animate={{ opacity: closed ? 1 : 0, scale: closed ? 1 : 0.85 }}
        transition={{ duration: closed ? 0.45 : 0.25, delay: closed ? 0.45 : 0 }}
      >
        <span className="grid h-[132px] w-[132px] place-items-center rounded-full border border-gold/40 bg-night shadow-[0_0_60px_rgba(207,178,127,.18)]">
          <span className="grid h-[116px] w-[116px] place-items-center rounded-full border border-gold/15">
            <Orb size={76} mode="thinking" />
          </span>
        </span>
        <span lang="ar" dir="rtl" className="mt-3 font-arabic text-[22px] leading-none text-gold/80">
          رحلة
        </span>
      </motion.div>
    </div>
  );
}
