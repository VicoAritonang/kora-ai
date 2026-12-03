// Real photos around a spot, from Wikimedia Commons: geotagged, freely
// licensed, no key and no account. One request (geosearch as a generator,
// with image info and the distance to the spot); the browser calls the API
// directly (CORS through origin=*). Only photographs are kept: drawings,
// maps and logos are left out, and every photo carries its author and
// licence so the panel can credit it.

export type CommonsPhoto = {
  id: number;
  title: string;
  thumb: string;
  large: string;
  page: string;
  author: string;
  license: string;
  distM: number;
};

const API = "https://commons.wikimedia.org/w/api.php";
const THUMB = 480;

/** The API request for photos within `radius` metres of a point. */
export function commonsUrl(lat: number, lon: number, radius = 1000): string {
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*",
    generator: "geosearch",
    ggscoord: `${lat.toFixed(6)}|${lon.toFixed(6)}`,
    ggsradius: String(Math.min(10000, Math.max(10, Math.round(radius)))),
    ggslimit: "60",
    ggsnamespace: "6",
    prop: "imageinfo|coordinates",
    iiprop: "url|mime|size|extmetadata",
    iiurlwidth: String(THUMB),
    iiextmetadatafilter: "Artist|LicenseShortName",
    codistancefrompoint: `${lat.toFixed(6)}|${lon.toFixed(6)}`,
    colimit: "max",
  });
  return `${API}?${q}`;
}

// Titles that are rarely photographs of the place.
const NOT_A_PHOTO = /\b(logo|map|plan|diagram|flag|icon|seal|emblem|coat of arms|chart|drawing|sketch|stamp|banknote|coin)\b/i;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** Plain text from Commons' HTML metadata (authors are often links). */
export function plain(html: string | undefined): string {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? (e.startsWith("#") ? String.fromCharCode(Number(e.slice(1))) : m))
    .replace(/\s+/g, " ")
    .trim();
}

/** The same Commons thumbnail at another width. Thumbnail paths end in
 * "/<width>px-<name>" (lately "/330px-thumbnail.jpg?…"); Commons serves
 * standard widths (330, 500, 960, 1280…), so ask for one of those. */
export function resized(thumb: string, width: number): string {
  return thumb.replace(/\/\d+px-([^/?]+)(\?.*)?$/, `/${width}px-$1`);
}

type Page = {
  pageid: number;
  title: string;
  coordinates?: { dist?: number }[];
  imageinfo?: {
    thumburl?: string;
    url?: string;
    descriptionurl?: string;
    mime?: string;
    width?: number;
    height?: number;
    extmetadata?: Record<string, { value?: string } | undefined>;
  }[];
};

/** The nearest photographs, best first (at most `max`). */
export function parseCommons(json: unknown, max = 12): CommonsPhoto[] {
  const pages = ((json as { query?: { pages?: Page[] } })?.query?.pages ?? []) as Page[];
  const out: CommonsPhoto[] = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    if (!ii?.thumburl || !ii.descriptionurl) continue;
    if (ii.mime !== "image/jpeg" && ii.mime !== "image/webp") continue;
    if ((ii.width ?? 0) < 800 || (ii.height ?? 0) < 500) continue;
    // 360° panoramas (2:1) look warped as flat pictures.
    if ((ii.width ?? 0) / (ii.height ?? 1) >= 1.9) continue;
    const title = p.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "");
    if (NOT_A_PHOTO.test(title)) continue;
    out.push({
      id: p.pageid,
      title,
      thumb: ii.thumburl,
      large: resized(ii.thumburl, 1280),
      page: ii.descriptionurl,
      author: plain(ii.extmetadata?.Artist?.value) || "—",
      license: plain(ii.extmetadata?.LicenseShortName?.value) || "",
      distM: Math.round(p.coordinates?.[0]?.dist ?? Infinity),
    });
  }
  return out.sort((a, b) => a.distM - b.distM).slice(0, max);
}

type Answer = { continue?: Record<string, string>; query?: { pages?: Page[] } };

/** Folds a continued answer into the first: Commons sends the image info
 * (licence metadata is costly) for only part of the pages per answer and
 * says where to continue. */
export function mergeAnswers(answers: Answer[]): Answer {
  const pages = new Map<number, Page>();
  for (const a of answers) {
    for (const p of a.query?.pages ?? []) {
      const had = pages.get(p.pageid);
      pages.set(p.pageid, { ...had, ...p, imageinfo: p.imageinfo ?? had?.imageinfo, coordinates: p.coordinates ?? had?.coordinates });
    }
  }
  return { query: { pages: [...pages.values()] } };
}

async function ask(url: string, signal?: AbortSignal): Promise<Answer> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`commons ${r.status}`);
  // When busy, Commons answers in plain text ("You are making too many
  // requests"): treat it as no answer.
  const text = await r.text();
  try {
    return JSON.parse(text) as Answer;
  } catch {
    throw new Error("commons: not JSON (rate limited?)");
  }
}

/** Photos around a point (nearest first). */
export async function commonsPhotos(lat: number, lon: number, signal?: AbortSignal, radius = 1000): Promise<CommonsPhoto[]> {
  const base = commonsUrl(lat, lon, radius);
  const answers: Answer[] = [await ask(base, signal)];
  // Follow the image-info continuation a few times (not the geosearch
  // itself: the first 60 places are enough).
  for (let i = 0; i < 4; i++) {
    const c = answers[answers.length - 1]!.continue;
    if (!c?.iicontinue) break;
    const u = new URL(base);
    for (const [k, v] of Object.entries(c)) u.searchParams.set(k, v);
    answers.push(await ask(u.toString(), signal));
  }
  return parseCommons(mergeAnswers(answers), 60);
}
