// Every picture and film the lite journey shows, by id, with the size to
// load on a phone and on a large screen, where the eye rests, and its
// credit. Photographs are Wikimedia Commons originals already stored in
// /public (story stills, hotel and dish stand-ins); films are short silent
// loops cut from Commons footage (CC BY 3.0) into 720p H.264 in
// /public/lite/v, so they autoplay muted everywhere and never depend on a
// third-party player. Sources and changes: docs/explore/KREDIT-DAN-LISENSI.md.
import { FOOD_POOL, HOTEL_POOL } from "@/features/explore/mediaPool";
import { FOCUS, STILLS, type StillId } from "@/features/story/media";
import type { Credit, Hour, Media } from "./types";

const C = "https://commons.wikimedia.org/wiki/File:";

// ------------------------------------------------------------- films --

type Film = { id: string; focus?: [number, number]; hour: Hour; credit: Credit };

const KAABA_NIGHT: Credit = { by: "Hamza Khan", license: "CC BY 3.0", page: `${C}Kaaba_at_Night_(video)_-_Sep_28,_2016.webm` };
const HARAM_4K: Credit = { by: "SHeGaRDeQ8i", license: "CC BY 3.0", page: `${C}Great_Mosque_of_Mecca_(4k_video)_-_May_27,_2014.webm` };
const RAMADAN: Credit = { by: "World of Travel", license: "CC BY 3.0", page: `${C}Makkah_Al-Mukarramah_-Kaaba-_Ramadan_2016.webm` };
const TIMELAPSE: Credit = { by: "Al Haj (Commons)", license: "CC BY 3.0", page: `${C}Time_lapse_of_Masjid_al-%E1%B8%A4ar%C4%81m_(kaaba)_%26_hajj_rites.webm` };
const TALGO: Credit = { by: "Talgo (Commons)", license: "CC BY 3.0", page: `${C}Talgo_350_SRO_departure.webm` };

const FILMS: Film[] = [
  { id: "v-arrive-night", hour: "night", focus: [34, 40], credit: RAMADAN },
  { id: "v-ihram-walk", hour: "night", credit: RAMADAN },
  { id: "v-kaaba-first", hour: "night", focus: [55, 45], credit: KAABA_NIGHT },
  { id: "v-kaaba-crowd", hour: "night", focus: [50, 45], credit: RAMADAN },
  { id: "v-tawaf-close", hour: "night", credit: KAABA_NIGHT },
  { id: "v-mataf-above", hour: "night", focus: [50, 40], credit: HARAM_4K },
  { id: "v-mataf-night", hour: "night", credit: RAMADAN },
  { id: "v-clock-night", hour: "night", focus: [40, 35], credit: RAMADAN },
  { id: "v-haram-aerial", hour: "day", focus: [55, 50], credit: TIMELAPSE },
  { id: "v-train", hour: "day", focus: [40, 55], credit: TALGO },
];

// ------------------------------------------------- hotel buildings --

const STAY_PHOTOS: { id: string; focus?: [number, number]; hour: Hour; credit: Credit }[] = [
  { id: "stay-abraj-close", hour: "day", focus: [40, 50], credit: { by: "King Eliot", license: "CC BY-SA 4.0", page: `${C}Abraj_al_bait_closeup.jpg` } },
  { id: "stay-abraj-clock", hour: "day", focus: [55, 45], credit: { by: "King Eliot", license: "CC BY-SA 4.0", page: `${C}Abraj_al_bait_Clock_4.jpg` } },
  { id: "stay-hilton-mak", hour: "day", focus: [50, 40], credit: { by: "King Eliot", license: "CC BY-SA 4.0", page: `${C}Hilton_Hotel_Makkah.jpg` } },
  { id: "stay-anjum", hour: "day", focus: [55, 40], credit: { by: "King Eliot", license: "CC BY-SA 4.0", page: `${C}Anjum_Hotel_Makkah_1.jpg` } },
];

// -------------------------------------------------------- catalogue --

const HOUR_OF: Partial<Record<StillId, Hour>> = {
  "med-dusk": "dusk",
  "med-night": "night",
  "med-night-piazza": "night",
  "kaaba-night": "night",
  "kaaba-night-wide": "night",
  "haram-aerial-night": "night",
  "mak-night": "night",
  "haram-night": "night",
  "baqi-wide": "dusk",
  "jabal-nour": "dawn",
};

function build(): Map<string, Media> {
  const m = new Map<string, Media>();
  for (const [id, c] of Object.entries(STILLS) as [StillId, (typeof STILLS)[StillId]][])
    m.set(id, { id, kind: "photo", src: `/story/${id}.webp`, sm: `/story/${id}-sm.webp`, ratio: c.w / c.h, focus: FOCUS[id], hour: HOUR_OF[id] ?? "day", credit: { by: c.author, license: c.license, page: c.page } });
  for (const f of FILMS) m.set(f.id, { id: f.id, kind: "video", src: `/lite/v/${f.id}.mp4`, sm: `/lite/v/${f.id}.webp`, poster: `/lite/v/${f.id}.webp`, ratio: 16 / 9, focus: f.focus, hour: f.hour, credit: f.credit });
  for (const p of STAY_PHOTOS) m.set(p.id, { id: p.id, kind: "photo", src: `/lite/p/${p.id}.webp`, sm: `/lite/p/${p.id}-sm.webp`, ratio: 4 / 3, focus: p.focus, hour: p.hour, credit: p.credit });
  // Stand-ins (960 px JPEG): hotel rooms elsewhere and dishes. Always shown
  // with an "illustration" label by the stays and tables that use them.
  for (const p of HOTEL_POOL) {
    const id = p.src.split("/").pop()!.replace(/\.jpg$/, "");
    m.set(`ill-${id}`, { id: `ill-${id}`, kind: "photo", src: p.src, sm: p.src, ratio: 1.5, hour: "day", credit: { by: p.author, license: p.license, page: p.page } });
  }
  for (const p of FOOD_POOL) {
    const id = p.src.split("/").pop()!.replace(/\.jpg$/, "");
    m.set(`dish-${id}`, { id: `dish-${id}`, kind: "photo", src: p.src, sm: p.src, ratio: 1.5, hour: "day", credit: { by: p.author, license: p.license, page: p.page } });
  }
  return m;
}

export const MEDIA: ReadonlyMap<string, Media> = build();

export function media(id: string): Media {
  const x = MEDIA.get(id);
  if (!x) throw new Error(`lite pack: unknown media "${id}"`);
  return x;
}

/** The file to load: the small one on phones and slow connections. */
export function pick(m: Media, small: boolean): string {
  return m.kind === "video" ? m.src : small ? m.sm : m.src;
}
