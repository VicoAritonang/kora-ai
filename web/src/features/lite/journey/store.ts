"use client";
// The journey's state: where the reel is, what the traveller chose (kept on
// this device, so a returning visitor finds their plan), and what is on
// screen besides the picture.
import { create } from "zustand";
import type { City, Fit } from "../pack";

export type Phase = "gate" | "reel" | "end";

type Saved = { first: City; stays: Partial<Record<City, string>>; nights: Record<City, number>; who?: Fit; seen: boolean };

const KEY = "niyvaru.lite.v1";

function load(): Partial<Saved> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

type State = Saved & {
  phase: Phase;
  at: number;
  playing: boolean;
  sound: boolean;
  /** A stay open full screen (its id). */
  sheet: string | null;
  /** The list of every stay in a city. */
  list: City | null;
  /** Every moment at a glance. */
  index: boolean;
  /** The walk from a stay, drawn on the city map (to a place's id, or to
   * the nearest gate of the mosque). */
  walk: { stay: string; to?: string } | null;
  /** Everything within 1 km of a stay, grouped. */
  area: string | null;
  /** Opened from a journey page (/c/<id>): the way back to it. */
  from: string | null;
  /** The hotels came with a journey page's plan: the reel shows them and
   * does not ask again. */
  planned: boolean;
  /** Rihla's line, when it has something to say now (key restarts it). */
  rihla: { text: string; key: number; hold?: boolean } | null;
  set: (p: Partial<State>) => void;
  choose: (city: City, stay: string) => void;
  say: (text: string, hold?: boolean) => void;
  hydrate: () => void;
};

const persist = (s: State) => {
  try {
    const out: Saved = { first: s.first, stays: s.stays, nights: s.nights, who: s.who, seen: s.seen };
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    /* private mode: the plan lasts for this visit */
  }
};

export const useJourney = create<State>((set, get) => ({
  phase: "gate",
  first: "MAK",
  at: 0,
  playing: true,
  sound: false,
  stays: {},
  nights: { MAK: 4, MED: 3 },
  who: undefined,
  seen: false,
  sheet: null,
  list: null,
  index: false,
  walk: null,
  area: null,
  from: null,
  planned: false,
  rihla: null,
  set: (p) => {
    set(p);
    if ("first" in p || "stays" in p || "nights" in p || "who" in p || "seen" in p) persist(get());
  },
  choose: (city, stay) => {
    set({ stays: { ...get().stays, [city]: stay } });
    persist(get());
  },
  say: (text, hold) => set({ rihla: { text, key: Date.now(), hold } }),
  hydrate: () => {
    const v = load();
    set({
      ...(v.first === "MAK" || v.first === "MED" ? { first: v.first } : {}),
      ...(v.stays ? { stays: v.stays } : {}),
      ...(v.nights?.MAK && v.nights?.MED ? { nights: v.nights } : {}),
      ...(v.who ? { who: v.who } : {}),
      seen: !!v.seen,
    });
  },
}));
