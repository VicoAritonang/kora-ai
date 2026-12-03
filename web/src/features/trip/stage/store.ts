"use client";
// The journey page as a film in five scenes. One scene is on screen at a
// time; moving between them closes the mashrabiya doors, changes the scene behind
// them, and opens them again (the scene's own intro plays as they part).
// Rihla (through JEV) and the traveller both move the film with `go`.
import { create } from "zustand";
import type { City, Group } from "@/features/lite/pack";

export type Scene = "brief" | "flights" | "stays" | "plan" | "packages";
export const SCENES: Scene[] = ["brief", "flights", "stays", "plan", "packages"];

/** What the mashrabiya does: rest on the edges (planning), close over everything
 * (between scenes), or stay out of sight. */
export type Sky = "frame" | "closed" | "open";

export type Focus = Group | "walk" | null;

type Opts = { city?: City; stay?: string | null; focus?: Focus; tier?: string | null; day?: number };

type State = {
  scene: Scene;
  sky: Sky;
  /** Bumps on every arrival, so a scene replays its intro. */
  take: number;
  city: City;
  /** The selected hotel (a Niyvaru stay id, or "name:<hotel>" for others). */
  stay: string | null;
  focus: Focus;
  tier: string | null;
  day: number;
  /** The traveller touched the scene: no automatic moves until the next. */
  held: boolean;
  /** A word from Rihla about the last move ("Membuka hotel…"). */
  cue: string | null;
  go: (scene: Scene, o?: Opts) => void;
  set: (o: Opts & { held?: boolean; cue?: string | null }) => void;
  reset: (scene: Scene) => void;
};

let timers: ReturnType<typeof setTimeout>[] = [];
const later = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));

export const CLOSE_MS = 850;

export const useStage = create<State>((set, get) => ({
  scene: "brief",
  sky: "frame",
  take: 0,
  city: "MAK",
  stay: null,
  focus: "food",
  tier: null,
  day: 0,
  held: false,
  cue: null,
  go: (scene, o = {}) => {
    const s = get();
    timers.forEach(clearTimeout);
    timers = [];
    if (scene === s.scene) {
      set({ ...o, held: false });
      return;
    }
    set({ sky: "closed" });
    later(CLOSE_MS, () => set({ scene, ...o, take: get().take + 1, held: false }));
    later(CLOSE_MS + 350, () => set({ sky: scene === "brief" ? "frame" : "open" }));
  },
  set: (o) => set(o),
  reset: (scene) => set({ scene, sky: scene === "brief" ? "frame" : "open", take: get().take + 1, stay: null, focus: "food", tier: null, day: 0, held: false, cue: null }),
}));
