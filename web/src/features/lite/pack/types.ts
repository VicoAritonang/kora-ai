// The Niyvaru pack: the shapes the lite experience is made of. They are not
// a supplier's records or the map's raw places; they are what a screen
// needs, decided ahead of time. A hotel joins Niyvaru by being written in
// this shape (its walk in minutes, the feeling of that walk, two or three
// promises a guest can check, the pictures it is shown with), so the screen
// never sorts a thousand map points or guesses what to say at run time.
//
// Everything here is plain data, bundled with the lite chunk: no request,
// no session, no parsing beyond the JavaScript itself.

/** Bilingual text (English and Indonesian). */
export type Tx = { en: string; id: string };
export type City = "MAK" | "MED";
export type Hour = "dawn" | "day" | "dusk" | "night";

// ------------------------------------------------------------- media --

/** What a picture really shows, said on screen whenever it is not the
 * subject itself. */
export type Truth =
  /** The place or the hotel itself. */
  | "own"
  /** The building or complex the hotel is in (e.g. the Clock Tower). */
  | "building"
  /** The street or courtyard around it. */
  | "nearby"
  /** A stand-in (a room elsewhere, a dish): always labelled. */
  | "illustration";

export type Credit = { by: string; license: string; page: string };

export type Media = {
  id: string;
  kind: "photo" | "video";
  /** Photo: 1920 px WebP. Video: 720p H.264, a silent loop. */
  src: string;
  /** Photo: 960 px, for phones and slow connections. Video: its poster. */
  sm: string;
  /** Video: the first frame, shown until it plays (and if it cannot). */
  poster?: string;
  /** Width / height. */
  ratio: number;
  /** Where the eye rests, in percent: the camera drifts toward it and
   * narrow screens crop around it. */
  focus?: [number, number];
  hour?: Hour;
  credit: Credit;
};

// ------------------------------------------------------------- stays --

/** The walk to the mosque, as a feeling. */
export type Band =
  /** ≤ 4 minutes: down the lift and you are on the courtyard. */
  | "door"
  /** 5–8 minutes: an easy walk to every prayer. */
  | "near"
  /** Further: quieter, with a ride or a longer walk. */
  | "calm";

/** Who a stay suits best (shown as a hint, never as a filter). */
export type Fit = "family" | "elders" | "couple" | "group" | "first";

/** A hotel, as Niyvaru presents it. */
export type Stay = {
  /** Niyvaru's own id, stable across suppliers: "mak-raffles". */
  id: string;
  city: City;
  name: string;
  ar?: string;
  brand?: string;
  /** Niyvaru's class, not a raw star count. */
  class: "luxury" | "upscale";
  stars: number;
  band: Band;
  walk: {
    /** Metres to the mosque's edge (map estimate unless `listed`). */
    m: number;
    /** Minutes at 4.5 km/h, rounded up. */
    min: number;
    /** The side of the mosque it stands on. */
    side: Tx;
    listed?: boolean;
  };
  /** The complex it is part of, when that is what people know it by. */
  complex?: Tx;
  /** One line of mood, the first thing said about it. */
  line: Tx;
  /** Two or three concrete things a guest can check on arrival. */
  promises: Tx[];
  fit: Fit[];
  /** Pictures, best first; each says what it shows. */
  media: { id: string; truth: Truth }[];
  geo: [number, number];
  /** Keys for booking and for the map: never shown. */
  ref: { osm: string; supplier?: { provider: "etg"; id: string } };
  /** Claims the team still has to confirm with the hotel before launch. */
  review?: string[];
};

// ------------------------------------------------------- tables, spots --

/** A place to eat, as Niyvaru presents it. */
export type Table = {
  id: string;
  city: City;
  name: string;
  ar?: string;
  /** What is on the table, in a few words. */
  dish: Tx;
  /** SAR per person, an estimate from the kind of place. */
  sar: [number, number];
  walkMin: number;
  line: Tx;
  media: { id: string; truth: Truth }[];
  geo: [number, number];
  ref: { osm: string };
};

// ------------------------------------------------------------ moments --

/** What a moment asks of the traveller (the reel waits, and Rihla
 * suggests an answer that is taken if nobody chooses). */
export type Ask = "stay" | "nights";

/** One moment of the journey: a picture or a film filling the screen, the
 * hour, a few words. Lines may say `{stay}`, `{min}` and `{side}` (the
 * stay chosen in this city) and `{table}` / `{dish}` / `{sar}`. */
export type Moment = {
  id: string;
  city: City | "RAIL";
  /** "05:10": the hour on the clock, as the traveller would live it. */
  clock: string;
  hour: Hour;
  media: string;
  /** Another picture when the chosen stay sees the Kaaba / the dome. */
  mediaIfView?: string;
  title: Tx;
  line: Tx;
  /** The landmark it shows (for the index and the map key). */
  place?: string;
  /** A table to show (by id), for meal moments. */
  table?: string;
  ask?: Ask;
  /** How long it stays on screen (ms); films run their length. */
  hold?: number;
  /** A gentle camera move for photos. */
  move?: "in" | "out" | "left" | "right" | "up";
};

export type Chapter = { id: string; city: City | "RAIL"; title: Tx; from: number; to: number };
