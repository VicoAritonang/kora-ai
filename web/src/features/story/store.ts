"use client";
// The story player's state: which story, which scene and line, the trip
// draft the choices write into, the traveller's sound and pace settings,
// and the "ask Rihla" detour (an extra scene and the card that came with it).
import { create } from "zustand";
import type { ExploreAction, ExploreSuggestion } from "@/lib/api/client";
import { applyPatch, toggleWish } from "./draft";
import { resolveNext } from "./script";
import { EMPTY_DRAFT, type Draft, type DraftPatch, type Scene, type Story } from "./types";
import type { FootageId } from "./media";

type Ask = { busy: boolean; say: string; card: ExploreAction | null; suggestions: ExploreSuggestion[] };

type State = {
  story: Story | null;
  scene: string;
  line: number;
  /** Scenes added on the way (a place Rihla was asked about). */
  extra: Scene[];
  /** Where a detour returns to. */
  returnTo: { scene: string; line: number } | null;
  trail: { scene: string; line: number }[];
  draft: Draft;
  started: boolean;
  sound: boolean;
  voice: boolean;
  auto: boolean;
  ledger: boolean;
  credits: boolean;
  walk: FootageId | null;
  ask: Ask;
  set: (p: Partial<State>) => void;
  load: (story: Story, draft?: Draft) => void;
  sceneOf: (id: string) => Scene | undefined;
  go: (id: string, line?: number) => void;
  /** The next scene after the current one (by its `next`, or in order). */
  nextScene: () => string | null;
  choose: (patch: DraftPatch | undefined, go?: string) => void;
  patch: (p: DraftPatch) => void;
  wish: (id: string) => void;
  back: () => void;
  detour: (scene: Scene, card?: ExploreAction | null) => void;
  leaveDetour: () => void;
};

export const useStory = create<State>((set, get) => ({
  story: null,
  scene: "",
  line: 0,
  extra: [],
  returnTo: null,
  trail: [],
  draft: EMPTY_DRAFT,
  started: false,
  sound: false,
  voice: false,
  auto: false,
  ledger: true,
  credits: false,
  walk: null,
  ask: { busy: false, say: "", card: null, suggestions: [] },
  set: (p) => set(p),
  load: (story, draft) => set({ story, scene: story.scenes[0]?.id ?? "", line: 0, extra: [], returnTo: null, trail: [], draft: draft ?? EMPTY_DRAFT }),
  sceneOf: (id) => get().extra.find((s) => s.id === id) ?? get().story?.scenes.find((s) => s.id === id),
  go: (id, line = 0) => {
    const s = get();
    if (!s.sceneOf(id)) return;
    set({ trail: [...s.trail, { scene: s.scene, line: s.line }].slice(-60), scene: id, line, ask: { busy: false, say: "", card: null, suggestions: [] } });
  },
  nextScene: () => {
    const s = get();
    const cur = s.sceneOf(s.scene);
    if (!cur || !s.story) return null;
    if (cur.next) return resolveNext(cur.next, s.draft.first);
    if (s.returnTo && s.extra.some((x) => x.id === cur.id)) return s.returnTo.scene;
    const list = s.story.scenes;
    const i = list.findIndex((x) => x.id === cur.id);
    return i >= 0 && i + 1 < list.length ? list[i + 1]!.id : null;
  },
  choose: (patch, go) => {
    const s = get();
    set({ draft: applyPatch(s.draft, patch) });
    const next = go ?? s.nextScene();
    if (next) s.go(next);
  },
  patch: (p) => set({ draft: applyPatch(get().draft, p) }),
  wish: (id) => set({ draft: toggleWish(get().draft, id) }),
  back: () => {
    const s = get();
    if (s.line > 0) return set({ line: s.line - 1 });
    const prev = s.trail[s.trail.length - 1];
    if (prev) set({ scene: prev.scene, line: prev.line, trail: s.trail.slice(0, -1) });
  },
  detour: (scene, card = null) => {
    const s = get();
    const here = s.returnTo ?? { scene: s.scene, line: s.line };
    const inStory = s.story?.scenes.some((x) => x.id === s.scene);
    set({
      extra: [...s.extra.filter((x) => x.id !== scene.id), scene],
      returnTo: inStory ? { scene: s.scene, line: s.line } : here,
      trail: [...s.trail, { scene: s.scene, line: s.line }].slice(-60),
      scene: scene.id,
      line: 0,
      ask: { ...s.ask, card },
    });
  },
  leaveDetour: () => {
    const s = get();
    if (!s.returnTo) return;
    set({ scene: s.returnTo.scene, line: s.returnTo.line, returnTo: null, ask: { busy: false, say: "", card: null, suggestions: [] } });
  },
}));
