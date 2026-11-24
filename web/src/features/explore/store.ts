"use client";
// Explorer state shared by the HUD: the scene, what is selected, what the
// companion is saying and suggesting, the last map action's facts (for the
// summary card), and the guided tour or 3D walk in progress.
import { create } from "zustand";
import type { ExploreAction, ExploreSuggestion } from "@/lib/api/client";
import type { TimeOfDay } from "./engine/sky";

export type CityId = "MAK" | "MED" | "HJZ";
export type Line = { role: "user" | "companion"; text: string };

type State = {
  city: CityId;
  building: boolean;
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
  voice: false,
  ambient: false,
  hotels: true,
  labels: true,
  set: (p) => set(p),
  say: (text) => set({ speech: text }),
  remember: (l) => set({ history: [...get().history, l].slice(-8) }),
}));
