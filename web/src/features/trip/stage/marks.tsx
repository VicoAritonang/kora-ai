"use client";
// What the scenes draw on the city map: a walk that draws itself and a
// light that walks it, pins, a hotel with its photo, the 1 km ring.
import { useEffect, useMemo, useRef, useState } from "react";
import { pathOf, type Pt } from "./MapView";

/** Where along a polyline a fraction t (0..1) of its length falls. */
export function along(pts: Pt[], t: number): Pt {
  if (pts.length === 0) return [0, 0];
  if (pts.length === 1) return pts[0]!;
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
    segs.push(d);
    total += d;
  }
  let goal = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < segs.length; i++) {
    if (goal <= segs[i]! || i === segs.length - 1) {
      const k = segs[i]! ? goal / segs[i]! : 0;
      const a = pts[i]!;
      const b = pts[i + 1]!;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    goal -= segs[i]!;
  }
  return pts[pts.length - 1]!;
}

/** Progress 0..1 over `ms`, restarting when `run` changes. */
export function useProgress(run: string, ms: number, delay = 0) {
  const [t, setT] = useState(0);
  const start = useRef(0);
  useEffect(() => {
    setT(0);
    start.current = performance.now() + delay;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start.current) / ms));
      setT(k);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run, ms, delay]);
  return t;
}

/** A walk: a soft glow, a gold line drawing itself, a light walking it. */
export function WalkLine({ pts, run, ms = 5200, color = "#cfb27f" }: { pts: Pt[]; run: string; ms?: number; color?: string }) {
  const t = useProgress(run, ms, 500);
  const d = pathOf(pts);
  const shown = useMemo(() => {
    // The drawn part of the line, up to the walker.
    if (t >= 1 || pts.length < 2) return d;
    const out: Pt[] = [pts[0]!];
    let total = 0;
    const lens: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      lens.push(l);
      total += l;
    }
    let goal = t * total;
    for (let i = 1; i < pts.length; i++) {
      if (goal >= lens[i - 1]!) {
        out.push(pts[i]!);
        goal -= lens[i - 1]!;
      } else {
        const k = lens[i - 1]! ? goal / lens[i - 1]! : 0;
        out.push([pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * k, pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * k]);
        break;
      }
    }
    return pathOf(out);
  }, [t, pts, d]);
  const me = along(pts, t);
  return (
    <g>
      <path d={d} fill="none" stroke="rgba(255,246,228,.12)" strokeWidth="3" strokeDasharray="2 6" strokeLinecap="round" />
      <path d={shown} fill="none" stroke={color} strokeOpacity=".28" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" style={{ filter: "blur(5px)" }} />
      <path d={shown} fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={me[0]} cy={me[1]} r="12" fill={color} fillOpacity=".25">
        <animate attributeName="r" values="9;16;9" dur="1.4s" repeatCount="indefinite" />
      </circle>
      <circle cx={me[0]} cy={me[1]} r="5.5" fill="#fff6e4" stroke={color} strokeWidth="2" />
    </g>
  );
}

/** A labelled pin. */
export function Pin({ at, label, sub, color = "#cfb27f", big, n, onClick, side = "right" }: { at: Pt; label?: string; sub?: string; color?: string; big?: boolean; n?: number; onClick?: () => void; side?: "right" | "left" }) {
  const r = big ? 9 : 5.5;
  const dx = side === "right" ? r + 9 : -(r + 9);
  return (
    <g transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`} onClick={onClick} style={{ cursor: onClick ? "pointer" : undefined }}>
      {big && <circle r={r + 10} fill={color} fillOpacity=".18" />}
      <circle r={r} fill={n ? "#0f0e0b" : color} stroke={color} strokeWidth={n ? 2 : 1.5} />
      {n !== undefined && (
        <text y="4" textAnchor="middle" fontSize="11" fontWeight="600" fill={color} fontFamily="var(--font-mono)">
          {n}
        </text>
      )}
      {label && (
        <text x={dx} y={sub ? -2 : 4} textAnchor={side === "right" ? "start" : "end"} fontSize={big ? 15 : 12.5} fill="#fff6e4" fontFamily="var(--font-display)" style={{ paintOrder: "stroke", stroke: "#0c0c0e", strokeWidth: 4 }}>
          {label}
        </text>
      )}
      {sub && (
        <text x={dx} y={13} textAnchor={side === "right" ? "start" : "end"} fontSize="10" letterSpacing="1" fill={color} fontFamily="var(--font-mono)">
          {sub}
        </text>
      )}
    </g>
  );
}

/** A hotel, its photo in a gold ring. */
export function HotelPin({ at, img, label, sub, id }: { at: Pt; img: string; label: string; sub?: string; id: string }) {
  return (
    <g transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`}>
      <defs>
        <clipPath id={`hp-${id}`}>
          <circle r="26" cy="-44" />
        </clipPath>
      </defs>
      <circle r="18" fill="#cfb27f" fillOpacity=".2">
        <animate attributeName="r" values="10;22;10" dur="2.6s" repeatCount="indefinite" />
      </circle>
      <path d="M0,0 L-8,-22 A26,26 0 1 1 8,-22 Z" fill="#cfb27f" />
      <image href={img} x="-26" y="-70" width="52" height="52" preserveAspectRatio="xMidYMid slice" clipPath={`url(#hp-${id})`} />
      <circle r="26" cy="-44" fill="none" stroke="#cfb27f" strokeWidth="3" />
      <circle r="4" fill="#fff6e4" />
      <text x="36" y="-50" fontSize="16" fill="#fff6e4" fontFamily="var(--font-display)" style={{ paintOrder: "stroke", stroke: "#0c0c0e", strokeWidth: 5 }}>
        {label}
      </text>
      {sub && (
        <text x="36" y="-32" fontSize="10.5" letterSpacing="1.2" fill="#cfb27f" fontFamily="var(--font-mono)">
          {sub}
        </text>
      )}
    </g>
  );
}

/** The ring of a radius around a point. */
export function Ring({ at, r, label }: { at: Pt; r: number; label?: string }) {
  return (
    <g>
      <circle cx={at[0]} cy={at[1]} r={r} fill="rgba(207,178,127,.035)" stroke="rgba(207,178,127,.45)" strokeWidth="1.2" strokeDasharray="4 6" />
      {label && (
        <text x={at[0]} y={at[1] - r - 8} textAnchor="middle" fontSize="10.5" letterSpacing="2" fill="rgba(207,178,127,.8)" fontFamily="var(--font-mono)">
          {label}
        </text>
      )}
    </g>
  );
}
