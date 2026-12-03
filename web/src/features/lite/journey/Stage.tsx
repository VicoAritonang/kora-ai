"use client";
// The picture, filling the screen. Three layers at most: the one leaving
// (fading out), the one on screen, and the next one, already loading
// underneath so it appears at once. A film plays only while it is on
// screen (and the tab is visible); a photograph drifts toward its focus.
// Only opacity and transform change: compositor work, no repaint.
import { useEffect, useRef, useState } from "react";
import { pick, type Media } from "../pack";

const MOVES: Record<string, string> = { in: "story-in", out: "story-out", left: "story-left", right: "story-right", up: "story-up" };

export const isSmall = () =>
  typeof window !== "undefined" &&
  (window.innerWidth < 900 || !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

type Layer = { m: Media; move?: string; role: "cur" | "next" | "prev" };

export function Stage({ cur, next, move, paused, dim = 0 }: { cur: Media; next?: Media; move?: string; paused: boolean; dim?: number }) {
  // The picture leaving is known during the render that changes it, so it
  // never unmounts for a frame (no flash between the two).
  const [shown, setShown] = useState<{ m: Media; move?: string }>({ m: cur, move });
  const [prev, setPrev] = useState<{ m: Media; move?: string } | null>(null);
  if (shown.m.id !== cur.id) {
    setPrev(shown);
    setShown({ m: cur, move });
  }
  useEffect(() => {
    if (!prev) return;
    const id = window.setTimeout(() => setPrev(null), 1300);
    return () => window.clearTimeout(id);
  }, [prev]);
  const small = isSmall();
  const layers: Layer[] = [];
  if (prev && prev.m.id !== cur.id) layers.push({ ...prev, role: "prev" });
  layers.push({ m: cur, move, role: "cur" });
  if (next && next.id !== cur.id && next.id !== prev?.m.id) layers.push({ m: next, role: "next" });
  return (
    // `isolate`: the layers' z-order stays inside the stage, under the
    // veils and words drawn after it.
    <div className="absolute inset-0 isolate overflow-hidden bg-night" aria-hidden>
      {layers.map((l) => (
        <Shot key={l.m.id} l={l} small={small} paused={paused} />
      ))}
      <div className="pointer-events-none absolute inset-0 bg-night transition-opacity duration-700" style={{ opacity: dim }} />
    </div>
  );
}

function Shot({ l, small, paused }: { l: Layer; small: boolean; paused: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  const { m, role } = l;
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const play = () => {
      if (role === "cur" && !paused && !document.hidden) void el.play().catch(() => undefined);
      else el.pause();
    };
    play();
    document.addEventListener("visibilitychange", play);
    return () => document.removeEventListener("visibilitychange", play);
  }, [role, paused]);
  const focus = m.focus ?? [50, 50];
  const style = {
    opacity: role === "cur" ? 1 : 0,
    zIndex: role === "cur" ? 2 : role === "prev" ? 1 : 0,
    transition: role === "next" ? "none" : "opacity 1.2s cubic-bezier(.4,0,.2,1)",
  };
  const cam = {
    ["--fx" as string]: `${focus[0]}%`,
    ["--fy" as string]: `${focus[1]}%`,
    ["--kb" as string]: m.kind === "video" ? "story-in" : MOVES[l.move ?? "in"],
    ["--kbd" as string]: m.kind === "video" ? "40s" : "16s",
    // The next layer waits, unmoving, until it is shown.
    animationPlayState: role === "next" || paused ? "paused" : "running",
  };
  return (
    <div className="absolute inset-0" style={style}>
      <div className="story-cam" style={cam}>
        {m.kind === "video" ? (
          <video ref={v} src={m.src} poster={m.poster} muted loop playsInline preload={role === "next" ? "auto" : "auto"} disablePictureInPicture />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pick(m, small)} alt="" decoding="async" fetchPriority={role === "cur" ? "high" : "low"} draggable={false} />
        )}
      </div>
    </div>
  );
}

/** Loads a picture ahead (hovered cards, the next stay). */
export function warm(m: Media | undefined) {
  if (!m || typeof window === "undefined") return;
  if (m.kind === "photo") {
    const i = new Image();
    i.decoding = "async";
    i.src = pick(m, isSmall());
  } else if (m.poster) {
    const i = new Image();
    i.src = m.poster;
  }
}
