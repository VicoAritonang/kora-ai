"use client";
// Explorer state shared by the HUD: the scene, what is selected, what the
// companion is saying and suggesting, the last map action's facts (for the
// summary card), and the guided tour or 3D walk in progress.
import { create } from "zustand";
import type { ExploreAction, ExploreSuggestion } from "@/lib/api/client";
import type { TimeOfDay } from "./engine/sky";
import type { BuildStage } from "./engine/World";
import type { DayRoute, Plan } from "./dayplan";
import type { Quality } from "./engine/quality";

export type CityId = "MAK" | "MED" | "HJZ";
export type Line = { role: "user" | "companion"; text: string };

type State = {
  city: CityId;
  building: boolean;
  /** What the city build is doing (for the loading veil). */
  stage: BuildStage | null;
  time: TimeOfDay;
  selected: string | null;
  speech: string;
  thinking: boolean;
  history: Line[];
  suggestions: ExploreSuggestion[];
  handoff: { prompt: string; label: string } | null;
  card: ExploreAction | null;
  tour: { id: string; step: number; total: number } | null;
  walk: string | null;
  /** A trip shown day by day: the plan, each day on the map, which day and
   * stop is being told, and whether it plays on by itself. */
  day: { plan: Plan; routes: DayRoute[]; index: number; stop: number; playing: boolean } | null;
  /** "Real street" mode: a click on the map opens Street View there. */
  street: { lat: number; lon: number; heading: number; name?: string } | null;
  streetPick: boolean;
  /** The selection is shown as a full spotlight (else the detail card). */
  spotlight: boolean;
  /** Drawing quality; null until the page has looked at the graphics chip. */
  quality: Quality | null;
  voice: boolean;
  ambient: boolean;
  hotels: boolean;
  labels: boolean;
  set: (p: Partial<State>) => void;
  say: (text: string) => void;
  remember: (l: Line) => void;
};

export const useExplore = create<State>((set, get) => ({
  city: "MED",
  building: true,
  stage: null,
  time: "dawn",
  selected: null,
  speech: "",
  thinking: false,
  history: [],
  suggestions: [],
  handoff: null,
  card: null,
  tour: null,
  walk: null,
  day: null,
  street: null,
  streetPick: false,
  spotlight: false,
  quality: null,
  voice: false,
  ambient: false,
  hotels: true,
  labels: true,
  set: (p) => set(p),
  say: (text) => set({ speech: text }),
  remember: (l) => set({ history: [...get().history, l].slice(-8) }),
}));
