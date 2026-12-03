"use client";
// The world's visual language: an illuminated travel folio. The mihrab arch
// frames every picture (doors, pins, thumbnails, the iris between scenes);
// an eight-pointed girih star (the Rihla seal's two squares) draws itself
// as ornament; Bodoni rises out of masks and overflows the frame; Arabic
// sits behind like a watermark. Everything here animates transform and
// opacity only, except the iris mask, which runs for under a second.
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** The pointed arch, in object-bounding-box units (0..1). */
export const ARCH_D = "M0,1 L0,0.44 C0,0.2 0.2,0.07 0.5,0 C0.8,0.07 1,0.2 1,0.44 L1,1 Z";

const ARCH_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 140' preserveAspectRatio='none'><path d='M0,140 L0,61.6 C0,28 20,9.8 50,0 C80,9.8 100,28 100,61.6 L100,140 Z' fill='black'/></svg>`)}`;

/** Shared SVG definitions (arch clip, girih pattern, ink). Render once. */
export function Defs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <clipPath id="w-arch" clipPathUnits="objectBoundingBox">
          <path d={ARCH_D} />
        </clipPath>
        <pattern id="w-girih" width="56" height="56" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#cfb27f" strokeWidth="0.7">
            <rect x="18" y="18" width="20" height="20" />
            <rect x="18" y="18" width="20" height="20" transform="rotate(45 28 28)" />
            <path d="M28 0 V14 M28 42 V56 M0 28 H14 M42 28 H56 M0 0 L11 11 M56 0 L45 11 M0 56 L11 45 M56 56 L45 45" />
          </g>
        </pattern>
        <filter id="w-ink" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="d" />
          <feComponentTransfer in="n" result="speck">
            <feFuncA type="discrete" tableValues="0 0 0 1 1" />
          </feComponentTransfer>
          <feComposite in="d" in2="speck" operator="out" />
        </filter>
      </defs>
    </svg>
  );
}

/** A picture (or anything) inside the arch. */
export function Arch({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`${/\b(absolute|fixed)\b/.test(className) ? "" : "relative "}overflow-hidden ${className}`} style={{ clipPath: "url(#w-arch)", ...style }}>
      {children}
    </div>
  );
}

/** An arch outline in brass (for frames and pulses). */
export function ArchLine({ className = "", width = 1.2, draw = false, delay = 0 }: { className?: string; width?: number; draw?: boolean; delay?: number }) {
  return (
    <svg viewBox="0 0 100 140" preserveAspectRatio="none" className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible ${className}`} aria-hidden>
      <motion.path
        d="M0.6,139.4 L0.6,61.6 C0.6,28.3 20.4,10.4 50,0.7 C79.6,10.4 99.4,28.3 99.4,61.6 L99.4,139.4"
        fill="none"
        stroke="currentColor"
        strokeWidth={width}
        vectorEffect={draw ? undefined : "non-scaling-stroke"}
        initial={draw ? { pathLength: 0 } : false}
        animate={draw ? { pathLength: 1 } : undefined}
        transition={{ duration: 1.6, delay, ease: [0.65, 0, 0.35, 1] }}
      />
    </svg>
  );
}

/** The eight-pointed star, drawing itself. */
export function Star({ size = 40, className = "", delay = 0, spin = false }: { size?: number; className?: string; delay?: number; spin?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.svg width={size} height={size} viewBox="-12 -12 24 24" className={className} aria-hidden animate={spin && !reduce ? { rotate: 360 } : undefined} transition={spin ? { duration: 60, repeat: Infinity, ease: "linear" } : undefined}>
      {[0, 45].map((r, i) => (
        <motion.rect
          key={r}
          x="-7"
          y="-7"
          width="14"
          height="14"
          transform={`rotate(${r})`}
          fill="none"
          stroke="currentColor"
          strokeWidth="0.8"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 1.4, delay: delay + i * 0.25, ease: [0.65, 0, 0.35, 1] }}
        />
      ))}
      <motion.circle r="2" fill="currentColor" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: delay + 1, type: "spring" }} />
    </motion.svg>
  );
}

/** A corner of girih ornament that draws itself in. */
export function Corner({ className = "", flip = "", delay = 0 }: { className?: string; flip?: string; delay?: number }) {
  return (
    <svg viewBox="0 0 120 120" className={`pointer-events-none absolute h-24 w-24 text-gold md:h-32 md:w-32 ${className}`} style={{ transform: flip }} aria-hidden>
      {["M2 118 V2 H118", "M12 118 V12 H118", "M2 60 L30 32 L60 60 L32 88 Z", "M30 32 V2 M30 32 H2", "M44 16 L56 4 M16 44 L4 56"].map((d, i) => (
        <motion.path key={d} d={d} fill="none" stroke="currentColor" strokeWidth={i < 2 ? 0.9 : 0.7} opacity={i < 2 ? 0.8 : 0.55} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.8, delay: delay + i * 0.18, ease: [0.65, 0, 0.35, 1] }} />
      ))}
    </svg>
  );
}

/** Words rising out of a mask, one after another. */
export function Rise({ text, delay = 0, stagger = 0.07, className = "", wordClass = "" }: { text: string; delay?: number; stagger?: number; className?: string; wordClass?: string }) {
  const words = text.split(" ");
  return (
    <span className={className}>
      {words.map((w, i) => (
        <span key={`${w}-${i}`} className="inline-block overflow-hidden pb-[0.14em] align-bottom" style={{ marginRight: i < words.length - 1 ? "0.24em" : 0 }}>
          <motion.span className={`inline-block ${wordClass}`} initial={{ y: "115%", rotate: 4 }} animate={{ y: "0%", rotate: 0 }} transition={{ delay: delay + i * stagger, duration: 1.05, ease: [0.22, 1, 0.36, 1] }}>
            {w}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/** A band of names running past, endlessly (duplicated once). */
export function Marquee({ items, className = "", speed = 60 }: { items: string[]; className?: string; speed?: number }) {
  const row = (
    <div className="flex shrink-0 items-center">
      {items.map((x, i) => (
        <span key={i} className="flex items-center">
          <span className="px-5">{x}</span>
          <span className="text-gold/60">✦</span>
        </span>
      ))}
    </div>
  );
  return (
    <div className={`pointer-events-none overflow-hidden whitespace-nowrap ${className}`} aria-hidden>
      <div className="flex w-max" style={{ animation: `world-marquee ${speed}s linear infinite` }}>
        {row}
        {row}
      </div>
    </div>
  );
}

/** A number that counts up to its value. */
export function Count({ value, ms = 1100, format = (n: number) => String(Math.round(n)) }: { value: number; ms?: number; format?: (n: number) => string }) {
  const [n, setN] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return setN(value);
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setN(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, reduce]);
  return <span className="tnum">{format(n)}</span>;
}

/** The arch iris: what is inside opens out of a small arch to the whole
 * screen, from `at` (screen percent). Without `at`, it simply shows. The
 * wrapper stays the same element afterwards, so nothing inside remounts. */
export function Iris({ children, at, className = "" }: { children: ReactNode; at: [string, string] | null; className?: string }) {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(!at || !!reduce);
  const mask: CSSProperties = done
    ? { WebkitMaskImage: "none", maskImage: "none" }
    : {
        WebkitMaskImage: `url("${ARCH_SVG}")`,
        maskImage: `url("${ARCH_SVG}")`,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: `${at![0]} ${at![1]}`,
        maskPosition: `${at![0]} ${at![1]}`,
      };
  return (
    <motion.div
      className={className}
      style={mask}
      initial={done ? false : ({ WebkitMaskSize: "12vmin 17vmin", maskSize: "12vmin 17vmin" } as never)}
      animate={done ? undefined : ({ WebkitMaskSize: "360vmax 504vmax", maskSize: "360vmax 504vmax" } as never)}
      transition={{ duration: 1.3, ease: [0.76, 0, 0.24, 1] }}
      onAnimationComplete={() => setDone(true)}
    >
      {children}
    </motion.div>
  );
}

/** A ring that follows the pointer and names what a click will do
 * (data-cursor on any element). Fine pointers only. */
export function Cursor() {
  const ring = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState("");
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: fine)").matches) return;
    setOn(true);
    let x = -100;
    let y = -100;
    let cx = x;
    let cy = y;
    let raf = 0;
    let last = "";
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      const el = (e.target as HTMLElement | null)?.closest?.("[data-cursor]") as HTMLElement | null;
      const l = el?.dataset.cursor ?? "";
      if (l !== last) {
        last = l;
        setLabel(l);
      }
    };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      cx += (x - cx) * 0.22;
      cy += (y - cy) * 0.22;
      if (ring.current) ring.current.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    };
    window.addEventListener("pointermove", move, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);
  if (!on) return null;
  return (
    <div ref={ring} className="pointer-events-none fixed left-0 top-0 z-[70]" aria-hidden>
      <div className={`-translate-x-1/2 -translate-y-1/2 rounded-full border transition-all duration-300 ${label ? "h-16 w-16 border-gold bg-gold/15" : "h-7 w-7 border-white/40"}`} />
      {label && <span className="absolute left-6 top-5 whitespace-nowrap rounded-full bg-gold px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[.14em] text-night">{label}</span>}
    </div>
  );
}
