"use client";
// Photographic backdrops for every page: stills rendered from Niyvaru's own
// 3D model of Makkah, Madinah and the Hijaz (OpenStreetMap + elevation), so
// what a traveller sees on a page is what they can walk in /explore.
// Colour-graded toward Kiswa black, with film grain and a slow drift.
// `progress` (0 dawn → 1 night) cross-fades the times of day, so a page can
// move the light as Rihla works or as the reader scrolls. Markets without
// renders (Japan) fall back to the drawn Scene.
import { motion, useTransform, type MotionValue } from "motion/react";
import { Scene, type SceneTime, type SceneVariant } from "./Scene";

type Stills = Record<SceneTime, string>;

// Jeddah is not modelled; it and the desert journeys use the Hijaz
// mountains around Makkah and Madinah (Jabal al-Nour, Uhud), never a city
// still that would pretend to be somewhere else.
const STILLS: Partial<Record<SceneVariant, Stills>> = {
  makkah: { dawn: "/media/makkah-dusk.webp", day: "/media/makkah-day.webp", dusk: "/media/makkah-dusk.webp", night: "/media/makkah-night.webp" },
  madinah: { dawn: "/media/madinah-dawn.webp", day: "/media/madinah-dawn.webp", dusk: "/media/madinah-dawn.webp", night: "/media/madinah-night.webp" },
  jeddah: { dawn: "/media/nour-dawn.webp", day: "/media/nour-dawn.webp", dusk: "/media/uhud-dusk.webp", night: "/media/uhud-dusk.webp" },
  desert: { dawn: "/media/nour-dawn.webp", day: "/media/nour-dawn.webp", dusk: "/media/uhud-dusk.webp", night: "/media/uhud-dusk.webp" },
};

const TIMES: SceneTime[] = ["dawn", "day", "dusk", "night"];

/** Where each still should sit in the frame (keeps the Haram/Nabawi in view). */
const FOCUS: Record<string, string> = {
  "/media/makkah-night.webp": "62% 50%",
  "/media/makkah-dusk.webp": "45% 50%",
  "/media/madinah-dawn.webp": "50% 55%",
};

export const stillFor = (v: SceneVariant, time: SceneTime = "dusk") => STILLS[v]?.[time];

type Props = {
  variant: SceneVariant;
  time?: SceneTime;
  progress?: MotionValue<number>;
  /** Slow Ken Burns drift (heroes). */
  drift?: boolean;
  /** Grade strength: "deep" for text-heavy heroes, "soft" for cards. */
  grade?: "deep" | "soft" | "none";
  className?: string;
  priority?: boolean;
  /** Passed to the drawn fallback. */
  compact?: boolean;
};

export function Backdrop({ variant, time = "dusk", progress, drift = false, grade = "deep", className = "", priority = false, compact = false }: Props) {
  const set = STILLS[variant];
  if (!set) {
    return (
      <div className={`absolute inset-0 ${className}`}>
        <Scene variant={variant} time={time} progress={progress} parallax={false} compact={compact} />
      </div>
    );
  }
  return (
    <div className={`film absolute inset-0 overflow-hidden bg-night ${className}`} aria-hidden>
      <div className={`absolute inset-0 ${drift ? "kenburns" : ""}`}>
        {progress ? (
          <>
            <Still src={set.day} />
            {TIMES.map((t, i) => (set[t] !== set.day ? <FadeStill key={t} src={set[t]} stop={i / 3} progress={progress} /> : null))}
          </>
        ) : (
          <Still src={set[time]} priority={priority} />
        )}
      </div>
      {grade !== "none" && (
        <>
          <div className={`absolute inset-0 ${grade === "deep" ? "bg-[radial-gradient(120%_90%_at_70%_35%,transparent_0%,rgba(15,14,11,.35)_55%,rgba(15,14,11,.85)_100%)]" : "bg-[radial-gradient(130%_100%_at_50%_30%,transparent_30%,rgba(15,14,11,.55)_100%)]"}`} />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,14,11,.0)_0%,rgba(15,14,11,.0)_55%,rgba(15,14,11,.55)_100%)]" />
          <div className="absolute inset-0 mix-blend-soft-light bg-[linear-gradient(160deg,rgba(207,178,127,.22),rgba(15,14,11,.15))]" />
        </>
      )}
    </div>
  );
}

function Still({ src, priority = false }: { src: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      decoding="async"
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      className="absolute inset-0 h-full w-full object-cover [filter:saturate(.82)_contrast(1.06)_brightness(.94)]"
      style={{ objectPosition: FOCUS[src] ?? "50% 50%" }}
    />
  );
}

function FadeStill({ src, stop, progress }: { src: string; stop: number; progress: MotionValue<number> }) {
  const opacity = useTransform(progress, (p) => Math.max(0, Math.min(1, 1.6 - Math.abs(p - stop) * 4.2)));
  return (
    <motion.div className="absolute inset-0" style={{ opacity }}>
      <Still src={src} />
    </motion.div>
  );
}
