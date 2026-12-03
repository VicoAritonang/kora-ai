// The shape of a story: scenes played one after another like a visual
// novel. Each scene shows real pictures or footage, Rihla narrates it line
// by line, and some scenes end in a choice that writes into the trip draft
// (the traveller's own canvas), which the last scene hands to the planner.
import type { AmbienceId, FootageId, StillId } from "./media";

/** Authored text in both languages, or text already in the reader's. */
export type Text = string | { en: string; id: string };

export const say = (t: Text | undefined, locale: string): string => (t === undefined ? "" : typeof t === "string" ? t : locale === "id" ? t.id : t.en);

export type City = "MAK" | "MED" | "HJZ";
export type TimeOfDay = "dawn" | "day" | "dusk" | "night";

/** What fills the screen: a photograph (with a slow camera), footage, or a
 * walk on YouTube (opened on request: it is the heaviest thing here). */
export type Shot =
  | { still: StillId; move?: "in" | "out" | "left" | "right" | "up"; caption?: Text; standIn?: boolean }
  | { footage: FootageId; caption?: Text }
  /** Any other credited picture (a hotel's supplier photo, or a curated
   * illustration, which the caption must say it is). */
  | { image: string; author?: string; license?: string; page?: string; illustration?: boolean; caption?: Text; move?: "in" | "out" | "left" | "right" | "up" };

export type Line = {
  who: "rihla" | "you";
  text: Text;
  /** Which shot of the scene this line shows (default: the previous one). */
  shot?: number;
};

/** Real numbers shown beside the narration (from the profile, the API or
 * the planner, never written by hand). */
export type Fact = { label: Text; value: string; note?: Text };

/** What a choice writes into the draft. */
export type DraftPatch = Partial<Omit<Draft, "wishes" | "hotels">> & {
  wish?: string;
  hotel?: { city: "MAK" | "MED"; band: HotelBand; name?: string; walk_m?: number };
};

export type Choice = {
  id: string;
  label: Text;
  hint?: Text;
  set?: DraftPatch;
  /** Scene to go to (default: the next one). */
  go?: string;
};

export type Atmosphere = "dust" | "birds" | "lamps" | "heat" | "haze";

export type Scene = {
  id: string;
  city: City;
  time: TimeOfDay;
  /** Chapter line above the title ("Day 3 · Madinah"). */
  kicker?: Text;
  title?: Text;
  shots: Shot[];
  lines: Line[];
  /** A profile place: the map marks it and its facts are computed. */
  place?: string;
  /** Which of the place's own texts Rihla reads after the scene's lines. */
  tell?: ("summary" | "story" | "tip")[];
  facts?: Fact[];
  choices?: Choice[];
  /** A choice among real hotels near the main mosque of this city. */
  hotels?: "MAK" | "MED";
  /** Activities of a planned day that have no picture or place. */
  also?: string[];
  /** A curated path drawn on the little map (profile path id). */
  path?: string;
  /** Default next scene (else the next in order). */
  next?: string;
  atmosphere?: Atmosphere[];
  ambience?: AmbienceId;
  /** The closing scene: the draft, read back, and the planner hand-off. */
  end?: boolean;
  /** A scene offering the walk on YouTube. */
  walk?: FootageId;
};

export type Story = {
  id: string;
  title: Text;
  /** Where the story came from: a day plan, a tour, a place, or the
   * prologue. A plan's prompt (if any) is offered at the end. */
  source: "prologue" | "plan" | "tour" | "place";
  scenes: Scene[];
  /** Plan stories: the original plan, so the end can hand it back. */
  prompt?: string;
};

export type HotelBand = "courtyard" | "near" | "value";
export type Party = "solo" | "couple" | "family" | "parents";
export type Pace = "calm" | "full";

/** The traveller's own trip, as it forms: the canvas beside the story. */
export type Draft = {
  first: "MAK" | "MED" | null;
  nightsMak: number;
  nightsMed: number;
  party: Party | null;
  pace: Pace | null;
  hotels: Partial<Record<"MAK" | "MED", { band: HotelBand; name?: string; walk_m?: number }>>;
  /** Places the traveller marked "I want to go here" (profile ids). */
  wishes: string[];
  /** Month or season, as said in the sentence ("March", "Ramadan"). */
  when: string | null;
  origin: string | null;
};

export const EMPTY_DRAFT: Draft = { first: null, nightsMak: 0, nightsMed: 0, party: null, pace: null, hotels: {}, wishes: [], when: null, origin: null };
