"use client";
import type { OrbMode } from "./store";

/** Rihla's seal: a Kiswa-black medallion with a brass eight-pointed star.
 * The squares drift when idle, turn against each other while Rihla thinks,
 * brighten with rings while it acts, and the centre turns green when done.
 * (Named Orb for history; every caller keeps the same props.) */
export function Orb({ mode = "idle", size = 60, className = "" }: { mode?: OrbMode; size?: number; className?: string }) {
  const working = mode === "thinking" || mode === "acting";
  // Thin hairlines at large sizes, heavier strokes so the star survives at 12–20 px.
  const sw = size < 20 ? 2.6 : size < 32 ? 1.8 : size < 56 ? 1.2 : 0.9;
  const core = size < 20 ? 2.6 : 2;
  return (
    <span className={`seal inline-block shrink-0 ${className}`} data-mode={mode} style={{ width: size, height: size }} aria-hidden>
      <span className="seal-glow" />
      <span className="seal-disc" />
      {/* The squares are HTML layers (not SVG groups) so their spin is
          composited and never freezes while the page is busy. */}
      <span className="seal-sq seal-a">
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinejoin="miter">
          <rect x="11.5" y="11.5" width="17" height="17" />
        </svg>
      </span>
      <span className="seal-sq seal-b">
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinejoin="miter">
          <rect x="11.5" y="11.5" width="17" height="17" transform="rotate(45 20 20)" />
        </svg>
      </span>
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth={sw}>
        {size >= 40 && <circle cx="20" cy="20" r="15.6" strokeWidth={0.5} opacity={0.45} />}
        <circle className="seal-core" cx="20" cy="20" r={core} stroke="none" />
      </svg>
      {working && (
        <>
          <span className="seal-ring" />
          <span className="seal-ring" />
        </>
      )}
    </span>
  );
}
