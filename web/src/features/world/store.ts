"use client";
// The 2D world's state: where the traveller is (the welcome, the city map,
// or inside a place), the hour, the map's layers, and the places they have
// stepped into (stamps in their journal, kept on this device). The trip
// draft itself lives in the story store, shared with the guided story.
import { create } from "zustand";
import type { TimeOfDay } from "@/features/story/types";

export type Phase = "welcome" | "atlas" | "room";
export type WorldCity = "MAK" | "MED";

const KEY = "niyvaru.world.stamps";

function loadStamps(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 80) : [];
  } catch {
    return [];
  }
}

function saveStamps(s: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: stamps last for this visit */
  }
}

type State = {
  phase: Phase;
  city: WorldCity;
  time: TimeOfDay;
  /** The view on screen inside a place. */
  view: string | null;
  /** The place chosen on the map (its card is open). */
  pick: string | null;
  /** A hotel or place to eat chosen on the map. */
  spot: string | null;
  stamps: string[];
  /** A stamp being pressed right now (its animation). */
  pressing: string | null;
  sound: boolean;
  hotels: boolean;
  food: boolean;
  journal: boolean;
  guided: boolean;
  /** The train between the cities, while it plays. */
  train: WorldCity | null;
  /** Where the next scene opens from (the arch iris), in screen percent. */
  iris: [string, string] | null;
  /** The ambient tour: rooms shown one after another, and where it is. */
  tour: string[] | null;
  tourAt: number;
  set: (p: Partial<State>) => void;
  stamp: (place: string) => void;
  hydrate: () => void;
};

export const useWorld = create<State>((set, get) => ({
  phase: "welcome",
  city: "MED",
  time: "dusk",
  view: null,
  pick: null,
  spot: null,
  stamps: [],
  pressing: null,
  sound: false,
  hotels: true,
  food: false,
  journal: false,
  guided: false,
  train: null,
  iris: null,
  tour: null,
  tourAt: 0,
  set: (p) => set(p),
  stamp: (place) => {
    const s = get().stamps;
    if (s.includes(place)) return;
    const next = [...s, place];
    saveStamps(next);
    set({ stamps: next, pressing: place });
  },
  hydrate: () => set({ stamps: loadStamps() }),
}));
