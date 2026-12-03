// What the story is made of: real photographs and footage of Makkah and
// Madinah, freely licensed and credited, plus the ambient sound recorded on
// site. Photos are Wikimedia Commons originals, resized and stored in
// /public/story (1920 px and 960 px WebP; change: resized and re-encoded).
// Footage streams from Commons' own transcodes or plays in YouTube's player;
// nothing is fetched until the scene that uses it is on screen.
//
// Credits are shown on screen with every picture (CC BY / BY-SA).

export type Credit = { author: string; license: string; page: string; w: number; h: number };

export const STILLS = {
  "med-piazza": { author: "Diego Delso", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Mezquita_del_Profeta,_Medina,_Arabia_Saudita,_2025-05-22,_DD_02.jpg", w: 1920, h: 1280 },
  "med-dome-wide": { author: "TheHadiRahim", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:Wide_shot_of_the_Green_Dome_at_The_Prophet%27s_Mosque_(Al_Masjid-e-Nabawi).jpg", w: 1920, h: 1280 },
  "med-dome": { author: "TheHadiRahim", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:Medium_shot_of_the_Green_Dome_at_The_Prophet%27s_Mosque_(Al_Masjid-e-Nabawi).jpg", w: 1920, h: 1280 },
  "med-dusk": { author: "Aymanzaid2", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D9%85%D8%B3%D8%AC%D8%AF_%D8%A7%D9%84%D9%86%D8%A8%D9%88%D9%8A_%D8%A7%D9%84%D8%B4%D8%B1%D9%8A%D9%81.jpg", w: 1920, h: 1280 },
  "med-umbrellas": { author: "Anaya Ki Family", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Umbrellas_for_the_Piazza_of_the_Prophet%E2%80%99s_Holy_Mosque,_Madinah,_SA.jpg", w: 1920, h: 1357 },
  "med-night": { author: "Wajahat Mahmood from Perth, Australia", license: "CC BY-SA 2.0", page: "https://commons.wikimedia.org/wiki/File:Mosque_of_the_Prophet_Muhammad_at_night.jpg", w: 1920, h: 1269 },
  "med-night-piazza": { author: "Osmanzain", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Alharam_in_madinah_at_night.jpg", w: 1920, h: 1080 },
  "med-arcade": { author: "Indonesiagood", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Masjid_Nabawi_(Umroh_Ramadhan_2023)-54.jpg", w: 1920, h: 1440 },
  "med-gate": { author: "Indonesiagood", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Masjid_Nabawi_(Umroh_Ramadhan_2023)-34.jpg", w: 1920, h: 1440 },
  "med-prayer": { author: "Unknown author", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Worshippers_at_the_Prophet%27s_Mosque_in_Medina_(2022).jpg", w: 1920, h: 1454 },
  "quba": { author: "Kaliper1", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Quba_Mosque_Full_Picture_(2024).jpg", w: 1920, h: 1440 },
  "quba-far": { author: "Kaliper1", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Quba_Mosque_from_Afar_(2024).jpg", w: 1920, h: 1440 },
  "quba-close": { author: "Kaliper1", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Quba_Mosque_(2024).jpg", w: 1920, h: 1440 },
  "uhud": { author: "Bintladen", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Jabal-e-Uhud.jpg", w: 1920, h: 1440 },
  "uhud-plain": { author: "Ahmed", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Mount_Uhud,_Medina,_20241002_091210_028.jpg", w: 1920, h: 1080 },
  "qiblatain": { author: "CR Guru PK", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Main_entrance_of_Masjid_al-Qiblatayn.jpg", w: 1920, h: 1437 },
  "baqi": { author: "Saleh Al Hussain", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Al-Baqi_Cemetery_2021.jpg", w: 1920, h: 1440 },
  "baqi-wide": { author: "Yasser.Bakhsh", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Al-Baqi%271.jpg", w: 1920, h: 1095 },
  "station-hall": { author: "amanderson2", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Haramain_High_Speed_Railway_Station_Interior_2022.jpg", w: 1920, h: 1440 },
  "station-platform": { author: "Virtual trip", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:%E3%83%A1%E3%83%87%E3%82%A3%E3%83%8A%E9%A7%85%E3%81%AE%E3%83%9B%E3%83%BC%E3%83%A0.jpg", w: 1920, h: 1440 },
  "station-med": { author: "Virtual trip", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:%E3%83%A1%E3%83%87%E3%82%A3%E3%83%8A%E9%A7%85%E3%81%AE%E9%A7%85%E8%88%8E.jpg", w: 1920, h: 1440 },
  "jed-terminal": { author: "Shah134pk", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:KSA_Jeddah_-_Hajj_Terminal_-20171206_11_11_06_Pro.jpg", w: 1920, h: 1434 },
  "kaaba": { author: "Moataz Egbaria (معتز اغبارية)", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Kaaba,_Makkah3.jpg", w: 1920, h: 1280 },
  "kaaba-crowd": { author: "omar_chatriwala", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Kaaba,_Never_still.jpg", w: 1920, h: 1440 },
  "kaaba-tower": { author: "معتز توفيق اغبارية", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Kaaba,_Makkah7.jpg", w: 1920, h: 1280 },
  "kaaba-night": { author: "Basheer Olakara", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Masjid_al-Haram,_Tawaf_20092012_1130PM_(8008466944).jpg", w: 1920, h: 1440 },
  "kaaba-night-wide": { author: "Ariandra 03", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Mecca.JPG", w: 1920, h: 1440 },
  "kaaba-hajj": { author: "Adli Wahid Minor modifications made by Basile Morin, from the original version.", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:The_Kaaba_during_Hajj_-_edited.jpg", w: 1920, h: 1346 },
  "kaaba-door": { author: "Unknown author", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:The_Door_of_the_Holy_Kaaba_(2025).jpg", w: 1920, h: 1281 },
  "haram-aerial": { author: "Saudipics.com", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Great_Mosque_of_Mecca1.jpg", w: 1920, h: 1291 },
  "haram-aerial-night": { author: "saudipics", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Great_Mosque_of_Mecca.jpg", w: 1920, h: 1250 },
  "mak-night": { author: "عباد ديرانية", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Mecca_at_night.jpg", w: 1920, h: 1280 },
  "clock": { author: "saudipics", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Abraj-al-Bait_largest_clock_tower_ever.jpg", w: 1920, h: 1104 },
  "clock-marwa": { author: "King Eliot", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Clock_Tower_Makkah_from_Marwa.jpg", w: 1920, h: 1440 },
  "masa": { author: "مانفی", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Sa%27yee.jpg", w: 1920, h: 1080 },
  "safa": { author: "Aiman titi", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Al-Safa_1.JPG", w: 1920, h: 1080 },
  "hira-cave": { author: "saudipics", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Hira_Cave.jpg", w: 1920, h: 1282 },
  "jabal-nour": { author: "Kaliper1", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Jabbal_An-Nour_(2024).jpg", w: 1920, h: 1440 },
  "arafat": { author: "Fahad Faisal", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Jabal-e-Rehmat_(Mount_of_Mercy)_Mount_Arafat.jpg", w: 1920, h: 1121 },
  "arafat-crowd": { author: "saudipics", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Mount_Arafat3.jpg", w: 1920, h: 1338 },
  "mina": { author: "saudipics", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Mina_saudi.jpg", w: 1920, h: 1211 },
  "dua": { author: "Mohammed Tawsif Salam", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Young_Muslim_supplicating_in_Masjid_al-Haram,_6_April_2015.jpg", w: 1920, h: 1279 },
  "haram-gate": { author: "King Eliot", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Masjid_al_Haram_Exterior.jpg", w: 1920, h: 1439 },
  "haram-night": { author: "ahmetyetkin1", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:Haram_28-02-2012_-_panoramio.jpg", w: 1920, h: 1440 },
  "haram-minarets": { author: "Indonesiagood", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Masjidil_Haram_(Umroh_Ramadhan_2023)-9.jpg", w: 1920, h: 1440 },
} satisfies Record<string, Credit>;

export type StillId = keyof typeof STILLS;

export const isStill = (id: string): id is StillId => id in STILLS;

/** The picture at a width that suits the screen (960 px on phones). */
export function stillSrc(id: StillId, small = false): string {
  return `/story/${id}${small ? "-sm" : ""}.webp`;
}

/** Where the eye should rest (percent of width and height): the camera
 * drifts toward it, and narrow screens crop around it. */
export const FOCUS: Partial<Record<StillId, [number, number]>> = {
  "med-piazza": [48, 45],
  "med-dome-wide": [62, 62],
  "med-dome": [45, 70],
  "med-dusk": [50, 55],
  "med-umbrellas": [55, 50],
  "med-night": [40, 55],
  kaaba: [52, 55],
  "kaaba-crowd": [55, 40],
  "kaaba-tower": [50, 55],
  "kaaba-night": [58, 45],
  "kaaba-night-wide": [55, 65],
  "kaaba-door": [65, 50],
  clock: [28, 30],
  "clock-marwa": [50, 30],
  "hira-cave": [40, 40],
  "jabal-nour": [45, 40],
  uhud: [55, 50],
  "station-platform": [60, 50],
  dua: [45, 40],
};

// ------------------------------------------------------------- footage --

export type Footage = {
  /** Commons (streamed from its transcodes) or YouTube (its own player). */
  kind: "commons" | "youtube";
  title: string;
  author: string;
  license: string;
  page: string;
  /** Commons: VP9 WebM, then an H.264 fallback for Safari. */
  webm?: string;
  mp4?: string;
  poster: string;
  /** YouTube: the video id and where to start (seconds). */
  yt?: string;
  start?: number;
};

const T = "https://upload.wikimedia.org/wikipedia/commons/transcoded";
const commons = (dir: string, file: string, size: string) => `${T}/${dir}/${file}/${file}.${size}`;

const KAABA_NIGHT = "Kaaba_at_Night_%28video%29_-_Sep_28%2C_2016.webm";
const HARAM_4K = "Great_Mosque_of_Mecca_%284k_video%29_-_May_27%2C_2014.webm";
const RAMADAN = "Makkah_Al-Mukarramah_-Kaaba-_Ramadan_2016.webm";
const ADHAN = "Maghrib_Adhan_at_the_Masjid_al_Haram%2C_Mecca_-_25_Feb%2C_2012.webm";

const FOOTAGE_DATA = {
  "kaaba-night": {
    kind: "commons",
    title: "Kaaba at Night (video) - Sep 28, 2016",
    author: "Hamza Khan",
    license: "CC BY 3.0",
    page: "https://commons.wikimedia.org/wiki/File:Kaaba_at_Night_(video)_-_Sep_28,_2016.webm",
    webm: commons("3/37", KAABA_NIGHT, "480p.vp9.webm"),
    poster: "/story/kaaba-night-wide-sm.webp",
  },
  "haram-day": {
    kind: "commons",
    title: "Great Mosque of Mecca (4k video) - May 27, 2014",
    author: "SHeGaRDeQ8i",
    license: "CC BY 3.0",
    page: "https://commons.wikimedia.org/wiki/File:Great_Mosque_of_Mecca_(4k_video)_-_May_27,_2014.webm",
    webm: commons("f/f4", HARAM_4K, "480p.vp9.webm"),
    mp4: commons("f/f4", HARAM_4K, "360p.mpeg4.mov"),
    poster: "/story/kaaba-crowd-sm.webp",
  },
  "kaaba-ramadan": {
    kind: "commons",
    title: "Makkah Al-Mukarramah -Kaaba- Ramadan 2016",
    author: "World of Travel",
    license: "CC BY 3.0",
    page: "https://commons.wikimedia.org/wiki/File:Makkah_Al-Mukarramah_-Kaaba-_Ramadan_2016.webm",
    webm: commons("8/81", RAMADAN, "480p.vp9.webm"),
    mp4: commons("8/81", RAMADAN, "360p.mpeg4.mov"),
    poster: "/story/kaaba-night-sm.webp",
  },
  "maghrib-adhan": {
    kind: "commons",
    title: "Maghrib Adhan at the Masjid al Haram, Mecca - 25 Feb, 2012",
    author: "3omar Faruq",
    license: "CC BY 3.0",
    page: "https://commons.wikimedia.org/wiki/File:Maghrib_Adhan_at_the_Masjid_al_Haram,_Mecca_-_25_Feb,_2012.webm",
    webm: commons("6/6d", ADHAN, "480p.vp9.webm"),
    mp4: commons("6/6d", ADHAN, "360p.mpeg4.mov"),
    poster: "/story/haram-minarets-sm.webp",
  },
  "nabawi-walk": {
    kind: "youtube",
    title: "[4K 60fps] MEDINA PROPHET MOSQUE - A WALK under a FULL MOON",
    author: "Impressions from Everywhere",
    license: "CC BY",
    page: "https://www.youtube.com/watch?v=32laC2Iu9dA",
    yt: "32laC2Iu9dA",
    start: 90,
    poster: "/story/med-night-sm.webp",
  },
  "uhud-walk": {
    kind: "youtube",
    title: "[4K 60fps] MEDINA MOUNT UHUD - A WALK",
    author: "Impressions from Everywhere",
    license: "CC BY",
    page: "https://www.youtube.com/watch?v=Goz6rB6fLBA",
    yt: "Goz6rB6fLBA",
    start: 60,
    poster: "/story/uhud-sm.webp",
  },
} satisfies Record<string, Footage>;

export type FootageId = keyof typeof FOOTAGE_DATA;
export const FOOTAGE: Record<FootageId, Footage> = FOOTAGE_DATA;

// ------------------------------------------------------------- ambience --

/** Sound beds, looped quietly under the narration. Madinah and Uhud are the
 * audio of the CC BY walks (docs/explore/KREDIT-DAN-LISENSI.md); Makkah's is
 * the sound of the Maghrib adhan footage, streamed at its smallest size. */
export const AMBIENCE = {
  MED: { src: "/explore/media/nabawi_audio.m4a", volume: 0.32 },
  UHUD: { src: "/explore/media/uhud_audio.m4a", volume: 0.3 },
  MAK: { src: commons("6/6d", ADHAN, "240p.vp9.webm"), volume: 0.26 },
} as const;

export type AmbienceId = keyof typeof AMBIENCE;

// ----------------------------------------------- places → their pictures --

/** Pictures of the profile's places (ids from internal/explore/saudi.go). */
export const PLACE_STILLS: Record<string, StillId[]> = {
  haram: ["haram-aerial", "haram-gate", "haram-night"],
  kaaba: ["kaaba", "kaaba-tower", "kaaba-night", "kaaba-door"],
  safa: ["safa", "masa"],
  marwa: ["masa", "clock-marwa"],
  "clock-tower": ["clock", "clock-marwa", "mak-night"],
  "gate-abdulaziz": ["haram-gate", "clock"],
  "gate-fahd": ["haram-gate"],
  "gate-abdullah": ["haram-minarets"],
  "jabal-nour": ["jabal-nour", "hira-cave"],
  "hira-district": ["jabal-nour"],
  mina: ["mina"],
  jamarat: ["mina"],
  muzdalifah: ["arafat-crowd"],
  arafat: ["arafat", "arafat-crowd"],
  namirah: ["arafat"],
  "station-mak": ["station-hall", "station-platform"],
  nabawi: ["med-piazza", "med-dusk", "med-night", "med-umbrellas"],
  "green-dome": ["med-dome", "med-dome-wide"],
  rawdah: ["med-dome-wide", "med-prayer"],
  "bab-salam": ["med-gate", "med-arcade"],
  "gate-fahd-med": ["med-gate", "med-piazza"],
  baqi: ["baqi", "baqi-wide"],
  ghamamah: ["med-arcade"],
  quba: ["quba", "quba-close", "quba-far"],
  qiblatain: ["qiblatain"],
  uhud: ["uhud", "uhud-plain"],
  shuhada: ["uhud", "uhud-plain"],
  rumah: ["uhud"],
  "station-med": ["station-med", "station-platform", "station-hall"],
  "hjz-makkah": ["haram-aerial-night", "kaaba-night-wide"],
  "hjz-madinah": ["med-dusk", "med-piazza"],
  "jed-airport": ["jed-terminal"],
  kaec: ["station-platform"],
};

const CITY_STILLS: Record<string, StillId> = { MAK: "haram-aerial", MED: "med-piazza", HJZ: "station-platform" };

/** A place's pictures, and whether they show the place itself (else the
 * city's picture stands in, and the caption says so). */
export function placeStills(id: string, city: string): { ids: StillId[]; own: boolean } {
  const own = PLACE_STILLS[id];
  if (own?.length) return { ids: own, own: true };
  return { ids: [CITY_STILLS[city] ?? "med-piazza"], own: false };
}

// ------------------------------------------------------------ panoramas --

/** Wide panoramas (not 360°) to look around by dragging: Commons
 * originals, 1400 px (and 760 px) high WebP in /public/story. */
export const PANOS = {
  "pano-nabawi-evening": { author: "Ahmed Medineli", license: "Public domain", page: "https://commons.wikimedia.org/wiki/File:Madina_Haram_at_evening.jpg", w: 2853, h: 475 },
  "pano-haram-maghrib": { author: "Wurzelgnohm", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:Maghrib_Prayer_in_Masjid_Al-Haram.jpg", w: 5223, h: 1400 },
  "pano-haram-night": { author: "Wurzelgnohm", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:Masjidul-Haram.jpg", w: 3840, h: 984 },
  "pano-haram-upper": { author: "Bluemangoa2z at Malayalam Wikipedia", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:Masjid_al-Haram_panorama.JPG", w: 4972, h: 972 },
  "pano-makkah-above": { author: "Wurzelgnohm", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:Makkah_Panorama.jpg", w: 3840, h: 853 },
  "pano-makkah-hill": { author: "Misterdream13", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Panorama_de_Mecca.JPG", w: 2848, h: 608 },
  "pano-uhud": { author: "Ahmed Abdulbasit (Pakistan)", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Mount_Uhud_Panorama.jpg", w: 3840, h: 898 },
} satisfies Record<string, Credit>;

export type PanoId = keyof typeof PANOS;

export function panoSrc(id: PanoId, small = false): string {
  return `/story/${id}${small ? "-sm" : ""}.webp`;
}
