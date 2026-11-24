#!/usr/bin/env node
// Builds the 3D explorer's real-world data for Makkah and Madinah from
// OpenStreetMap (ODbL) and Terrain Tiles (AWS open data, terrarium PNG):
//
//   node scripts/explore-osm.mjs            # uses data/explore/raw cache
//   node scripts/explore-osm.mjs --refresh  # re-downloads from Overpass
//
// Outputs
//   web/public/explore/osm/{mak,med}.json   geometry for the web: buildings by
//                                           kind, roads, areas, minarets
//   internal/explore/data/{mak,med}.json    places for the API: hotels,
//                                           restaurants (cuisine, price band),
//                                           parks, mosques, attractions
//   web/public/explore/terrain/{z}/{x}/{y}.png  elevation tiles
//
// Buildings OSM does not map yet are inferred along the real streets and
// flagged ("g": 1) so the client can say so. Restaurant price bands are
// estimates from cuisine and brand (OSM carries no prices).
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const UA = "KoraAI-explorer-dev/0.1 (local development build of a travel planner)";
const REFRESH = process.argv.includes("--refresh");

const CITIES = {
  MAK: {
    file: "mak", origin: [21.422487, 39.826206], bbox: [21.395, 39.797, 21.45, 39.856], extent: 17500,
    main: [{ id: "haram", lat: 21.4225, lon: 39.8262, minArea: 20000 }],
    kaaba: [21.422487, 39.826206], plaza: [[0, 0, 360]],
  },
  MED: {
    file: "med", origin: [24.4684, 39.6112], bbox: [24.432, 39.578, 24.515, 39.645], extent: 12500,
    main: [{ id: "nabawi", lat: 24.4684, lon: 39.6112, minArea: 20000 }],
    plaza: [[0, 0, 330]],
  },
};
const REGION = { origin: [22.75, 39.55], extent: 260000, z: 8 };

// ----------------------------------------------------------------- fetch --

async function overpass(q) {
  for (const url of ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) });
      if (r.ok) return await r.json();
      console.warn(url, r.status);
    } catch (e) {
      console.warn(url, e.message);
    }
  }
  throw new Error("overpass unavailable");
}

async function raw(id, c) {
  const file = join(ROOT, "data/explore/raw", `${c.file}.json`);
  if (!REFRESH && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const bb = c.bbox.join(",");
  const q = `[out:json][timeout:240];(
    way["building"](${bb});relation["building"](${bb});
    way["building:part"](${bb});relation["building:part"](${bb});
    way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|service|footway|steps|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](${bb});
    nwr["tourism"~"^(hotel|apartment|guest_house|hostel|attraction|museum)$"](${bb});
    nwr["amenity"~"^(restaurant|fast_food|cafe|food_court|place_of_worship|marketplace)$"](${bb});
    nwr["leisure"~"^(park|garden|playground)$"](${bb});
    way["landuse"~"^(grass|recreation_ground)$"](${bb});
    nwr["man_made"~"^(tower|minaret)$"](${bb});
    nwr["shop"="mall"](${bb});
    way["natural"="water"](${bb});
  );out body geom qt;`;
  console.log(id, "downloading from Overpass…");
  const d = await overpass(q);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(d));
  return d;
}

// Terrain Tiles (terrarium): height = R*256 + G + B/256 - 32768.
function tileXY(lat, lon, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return [x, y];
}

async function terrain(origin, extent, z) {
  const dLat = extent / 110574;
  const dLon = extent / (111320 * Math.cos((origin[0] * Math.PI) / 180));
  const [x0, y0] = tileXY(origin[0] + dLat, origin[1] - dLon, z);
  const [x1, y1] = tileXY(origin[0] - dLat, origin[1] + dLon, z);
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const file = join(ROOT, "web/public/explore/terrain", `${z}/${x}/${y}.png`);
      if (existsSync(file)) continue;
      const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, { headers: { "User-Agent": UA } });
      if (!r.ok) throw new Error(`terrain ${z}/${x}/${y}: ${r.status}`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    }
  }
  return { z, x0, y0, nx: x1 - x0 + 1, ny: y1 - y0 + 1, url: "/explore/terrain/{z}/{x}/{y}.png" };
}

// ------------------------------------------------------------- geometry --

function frame(lat0, lon0) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const kz = 110574;
  return { xz: (lat, lon) => [(lon - lon0) * kx, -(lat - lat0) * kz], ll: (x, z) => [lat0 - z / kz, lon0 + x / kx] };
}

const area = (r) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
};
const centroid = (r) => {
  let x = 0, z = 0;
  for (const p of r) { x += p[0]; z += p[1]; }
  return [x / r.length, z / r.length];
};
const inside = (p, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
};
const bbox = (r) => {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
  return [a, b, c, d];
};

/** Joins way pieces into closed rings (multipolygon members). */
function rings(ways) {
  const out = [];
  const pool = ways.map((w) => w.slice());
  while (pool.length) {
    let ring = pool.shift();
    let guard = 0;
    while (guard++ < 500) {
      const a = ring[0], b = ring[ring.length - 1];
      if (a[0] === b[0] && a[1] === b[1]) break;
      const i = pool.findIndex((w) => {
        const s = w[0], e = w[w.length - 1];
        return (s[0] === b[0] && s[1] === b[1]) || (e[0] === b[0] && e[1] === b[1]);
      });
      if (i < 0) break;
      const w = pool.splice(i, 1)[0];
      const s = w[0];
      ring = ring.concat((s[0] === b[0] && s[1] === b[1] ? w : w.reverse()).slice(1));
    }
    if (ring.length >= 4) out.push(ring);
  }
  return out;
}

function num(v) {
  if (v === undefined) return undefined;
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}

class Grid {
  constructor(cell) { this.cell = cell; this.m = new Map(); }
  key(i, j) { return i * 100003 + j; }
  add(b, v) {
    for (let i = Math.floor(b[0] / this.cell); i <= Math.floor(b[2] / this.cell); i++)
      for (let j = Math.floor(b[1] / this.cell); j <= Math.floor(b[3] / this.cell); j++) {
        const k = this.key(i, j);
        if (!this.m.has(k)) this.m.set(k, []);
        this.m.get(k).push([b, v]);
      }
  }
  query(b) {
    const out = new Set();
    for (let i = Math.floor(b[0] / this.cell); i <= Math.floor(b[2] / this.cell); i++)
      for (let j = Math.floor(b[1] / this.cell); j <= Math.floor(b[3] / this.cell); j++)
        for (const [bb, v] of this.m.get(this.key(i, j)) ?? []) if (bb[0] < b[2] && bb[2] > b[0] && bb[1] < b[3] && bb[3] > b[1]) out.add(v);
    return [...out];
  }
}

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// ------------------------------------------------------- food and prices --

// Price bands per person in SAR, estimates. Anchors (2025–26, unofficial):
// street shawarma 5–15; Al Baik meals ~15–35; hotel food courts 20–45;
// mid-range chains (MADO, SALT) 60–160; hotel fine dining 250–500.
const BRANDS = [
  [/al ?baik|البيك/i, { en: "Broasted chicken, shrimp and fish fillet meals", id: "Ayam broast, udang, dan fillet ikan" }, [15, 35], "fast_food"],
  [/mcdonald|ماكدونالد/i, { en: "Burgers, fries, breakfast menu", id: "Burger, kentang goreng, menu sarapan" }, [15, 35], "fast_food"],
  [/kfc|كنتاكي/i, { en: "Fried chicken buckets and burgers", id: "Ayam goreng dan burger" }, [15, 35], "fast_food"],
  [/kudu|كودو/i, { en: "Burgers, sandwiches and breakfast", id: "Burger, sandwich, sarapan" }, [18, 40], "fast_food"],
  [/herfy|هرفي/i, { en: "Burgers and chicken sandwiches", id: "Burger dan sandwich ayam" }, [15, 35], "fast_food"],
  [/burger king|برجر كنج/i, { en: "Flame-grilled burgers", id: "Burger panggang" }, [15, 35], "fast_food"],
  [/hardee|هارديز/i, { en: "Burgers and fried chicken", id: "Burger dan ayam goreng" }, [15, 35], "fast_food"],
  [/subway|صب واي/i, { en: "Made-to-order sandwiches", id: "Sandwich pesan sesuai selera" }, [15, 30], "fast_food"],
  [/pizza hut|بيتزا هت|domino|دومينوز|papa john/i, { en: "Pizza and sides", id: "Pizza dan menu pendamping" }, [20, 50], "fast_food"],
  [/shawarmer|شاورمر/i, { en: "Shawarma wraps and plates", id: "Shawarma gulung dan piring" }, [12, 30], "fast_food"],
  [/romansiah|الرومانسية/i, { en: "Kabsa, mandi and grilled meats", id: "Kabsa, mandi, dan daging panggang" }, [30, 60], "restaurant"],
  [/starbucks|ستاربكس/i, { en: "Coffee, tea and pastries", id: "Kopi, teh, dan kue" }, [15, 35], "cafe"],
  [/dunkin|دانكن/i, { en: "Doughnuts and coffee", id: "Donat dan kopi" }, [10, 30], "cafe"],
  [/tim hortons|تيم هورتنز/i, { en: "Coffee, doughnuts and sandwiches", id: "Kopi, donat, dan sandwich" }, [10, 30], "cafe"],
  [/baskin|باسكن/i, { en: "Ice cream", id: "Es krim" }, [8, 25], "cafe"],
  [/mado|مادو/i, { en: "Turkish grills, desserts and ice cream", id: "Panggangan Turki, pencuci mulut, es krim" }, [60, 130], "restaurant"],
  [/\bsalt\b/i, { en: "Gourmet burgers", id: "Burger premium" }, [60, 160], "restaurant"],
];

const CUISINE = {
  arab: ["Arabic dishes", "Masakan Arab", [25, 60]], arabic: ["Arabic dishes", "Masakan Arab", [25, 60]], saudi: ["Saudi dishes: kabsa, mandi, saleeg", "Masakan Saudi: kabsa, mandi, saleeg", [25, 60]],
  yemeni: ["Yemeni mandi and haneeth", "Mandi dan haneeth Yaman", [25, 55]], lebanese: ["Lebanese mezze and grills", "Mezze dan panggangan Lebanon", [40, 90]],
  turkish: ["Turkish kebabs and pide", "Kebab dan pide Turki", [30, 80]], pakistani: ["Pakistani biryani and karahi", "Biryani dan karahi Pakistan", [20, 45]],
  indian: ["Indian curries and biryani", "Kari dan biryani India", [20, 50]], indonesian: ["Indonesian rice dishes", "Masakan Indonesia", [20, 45]],
  malaysian: ["Malaysian dishes", "Masakan Malaysia", [20, 45]], egyptian: ["Egyptian koshari and foul", "Koshari dan foul Mesir", [15, 40]],
  afghan: ["Afghan rice and kebabs", "Nasi dan kebab Afghanistan", [20, 45]], chinese: ["Chinese dishes", "Masakan Tiongkok", [30, 70]],
  italian: ["Pasta and pizza", "Pasta dan pizza", [40, 100]], international: ["International buffet", "Prasmanan internasional", [100, 250]],
  burger: ["Burgers and fries", "Burger dan kentang goreng", [15, 40]], chicken: ["Chicken meals", "Hidangan ayam", [15, 35]],
  broast: ["Broasted chicken", "Ayam broast", [15, 35]], pizza: ["Pizza", "Pizza", [20, 50]], sandwich: ["Sandwiches", "Sandwich", [10, 30]],
  shawarma: ["Shawarma", "Shawarma", [5, 20]], kebab: ["Kebabs and grills", "Kebab dan panggangan", [20, 50]], grill: ["Grilled meats", "Daging panggang", [25, 60]],
  seafood: ["Fish and seafood", "Ikan dan makanan laut", [40, 100]], fish: ["Fish", "Ikan", [30, 80]], falafel: ["Falafel and foul", "Falafel dan foul", [5, 20]],
  breakfast: ["Breakfast: foul, tamees, eggs", "Sarapan: foul, tamees, telur", [10, 30]], coffee_shop: ["Coffee and sweets", "Kopi dan kudapan", [12, 35]],
  coffee: ["Coffee and sweets", "Kopi dan kudapan", [12, 35]], tea: ["Tea and snacks", "Teh dan camilan", [5, 20]], juice: ["Fresh juices", "Jus segar", [8, 25]],
  ice_cream: ["Ice cream", "Es krim", [8, 25]], dessert: ["Desserts", "Pencuci mulut", [15, 40]], donut: ["Doughnuts", "Donat", [8, 25]],
  asian: ["Asian dishes", "Masakan Asia", [30, 70]], regional: ["Local dishes", "Masakan lokal", [20, 50]],
};

// When OSM has no cuisine tag, the name usually says what is sold.
const NAME_HINTS = [
  [/broast|بروست|بروستد/i, "broast"], [/shawarma|shawerma|shawarmagy|شاورما|شاورمة/i, "shawarma"], [/mandi|مندي|مندى|حنيذ/i, "yemeni"],
  [/kabsa|كبسة|كبسه/i, "saudi"], [/bukhari|بخاري/i, "afghan"], [/pizza|بيتزا/i, "pizza"], [/burger|برجر|برغر/i, "burger"],
  [/coffee|caf[eé]|كافيه|كافي|قهوة|كوفي/i, "coffee"], [/juice|عصير|عصائر/i, "juice"], [/\btea\b|شاي/i, "tea"],
  [/falafel|فلافل|ta'?amey?a|taaem|طعمية|طعميه/i, "falafel"], [/\bfoul\b|\bfool\b|فول/i, "breakfast"],
  [/sweets?|حلويات|halawiyat|kunafa|كنافة/i, "dessert"], [/fish|سمك|seafood|بحري/i, "seafood"], [/grill|مشويات|mashawi|مشاوي/i, "grill"],
  [/kebab|كباب/i, "kebab"], [/biryani|برياني/i, "pakistani"], [/pakistan|باكستان/i, "pakistani"], [/india|هندي/i, "indian"],
  [/turk|تركي/i, "turkish"], [/indonesia|اندونيسي|إندونيسي/i, "indonesian"], [/malay|ماليزي/i, "malaysian"], [/egypt|مصري/i, "egyptian"],
  [/yemen|يمني/i, "yemeni"], [/leban|لبناني/i, "lebanese"], [/chin|صيني/i, "chinese"], [/ital|ايطالي/i, "italian"],
  [/chicken|دجاج|فروج/i, "chicken"], [/sandwich|ساندوتش|سندوتش/i, "sandwich"], [/ice ?cream|ايس كريم|بوظة/i, "ice_cream"],
];

const BASE = {
  cafe: [{ en: "Coffee, tea and light snacks", id: "Kopi, teh, dan camilan ringan" }, [12, 35]],
  fast_food: [{ en: "Quick meals: sandwiches, chicken, shawarma", id: "Makanan cepat: sandwich, ayam, shawarma" }, [10, 35]],
  food_court: [{ en: "Food court: many counters, quick meals", id: "Food court: banyak gerai, makanan cepat" }, [20, 45]],
  restaurant: [{ en: "Sit-down meals", id: "Restoran makan di tempat" }, [25, 60]],
};

function food(tags, amenity, inLuxuryHotel) {
  const name = `${tags.name ?? ""} ${tags["name:en"] ?? ""} ${tags.brand ?? ""}`;
  for (const [re, f, p, kind] of BRANDS) if (re.test(name)) return { food: f, price: p, kind: amenity === "cafe" ? "cafe" : kind, brand: true };
  let cs = String(tags.cuisine ?? "").toLowerCase().split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  if (!cs.length) cs = [...new Set(NAME_HINTS.filter(([re]) => re.test(name)).map(([, c]) => c))];
  const known = cs.map((c) => CUISINE[c]).filter(Boolean);
  let f = BASE[amenity] ?? BASE.restaurant;
  let foodText = f[0];
  let price = f[1];
  if (known.length) {
    foodText = { en: known.map((k) => k[0]).slice(0, 2).join("; "), id: known.map((k) => k[1]).slice(0, 2).join("; ") };
    price = [Math.min(...known.map((k) => k[2][0])), Math.max(...known.map((k) => k[2][1]))];
  }
  if (inLuxuryHotel && amenity === "restaurant") price = [Math.max(price[0], 100), Math.max(price[1], 250)];
  return { food: foodText, price, kind: amenity, cuisine: cs };
}

const band = (p) => (p[1] <= 35 ? "budget" : p[0] >= 90 ? "upscale" : "mid");

// --------------------------------------------------------------- process --

const KINDS = ["house_villa", "house_traditional", "house_apartment", "block", "tower", "hotel_low", "hotel_mid", "hotel_tower",
  "rest_cafe", "rest_fast", "rest_family", "mosque_s", "mosque_m", "mosque_l", "mosque_main", "kaaba", "minaret", "clocktower"];
const DEFAULT_H = { house_villa: 7, house_traditional: 10, house_apartment: 18, block: 14, tower: 60, hotel_low: 15, hotel_mid: 36, hotel_tower: 90,
  rest_cafe: 5, rest_fast: 6, rest_family: 7, mosque_s: 7, mosque_m: 11, mosque_l: 18, mosque_main: 30, kaaba: 13, minaret: 90, clocktower: 120 };

function buildCity(id, c, data, terrainInfo) {
  const F = frame(c.origin[0], c.origin[1]);
  const P = (g) => g.map((p) => F.xz(p.lat, p.lon));
  const rand = rng(id === "MAK" ? 1311 : 2207);
  const buildings = [];
  const roads = [];
  const areas = [];
  const pois = [];
  const minarets = [];
  const mains = c.main.map((m) => ({ ...m, xz: F.xz(m.lat, m.lon) }));

  // Collect footprints (ways and multipolygons).
  for (const e of data.elements) {
    const t = e.tags ?? {};
    const isB = t.building !== undefined || t["building:part"] !== undefined;
    let polys = [];
    if (e.type === "way" && e.geometry && e.geometry.length >= 4) {
      const r = P(e.geometry);
      if (r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) polys = [{ outer: r, holes: [] }];
    } else if (e.type === "relation" && e.members) {
      const outs = rings(e.members.filter((m) => m.role !== "inner" && m.geometry).map((m) => P(m.geometry)));
      const ins = rings(e.members.filter((m) => m.role === "inner" && m.geometry).map((m) => P(m.geometry)));
      polys = outs.map((o) => ({ outer: o, holes: ins.filter((h) => inside(centroid(h), o)) }));
    }
    if (!polys.length) continue;
    for (const pg of polys) {
      const rec = { osm: `${e.type[0]}${e.id}`, tags: t, outer: pg.outer.slice(0, -1), holes: pg.holes.map((h) => h.slice(0, -1)), part: t["building:part"] !== undefined && t.building === undefined };
      rec.area = area(rec.outer) - rec.holes.reduce((s, h) => s + area(h), 0);
      rec.c = centroid(rec.outer);
      rec.bb = bbox(rec.outer);
      if (isB) buildings.push(rec);
      const leis = t.leisure, lu = t.landuse;
      if (leis === "park" || leis === "garden" || leis === "playground" || lu === "grass" || lu === "recreation_ground") areas.push({ t: "park", rec });
      else if (t.natural === "water") areas.push({ t: "water", rec });
      else if (t.highway === "pedestrian" && t.area === "yes") areas.push({ t: "plaza", rec });
    }
  }

  // Roads.
  const W = { motorway: 22, trunk: 20, primary: 16, secondary: 13, tertiary: 11, residential: 8, unclassified: 8, living_street: 6, pedestrian: 8, service: 5, footway: 3, steps: 3 };
  for (const e of data.elements) {
    const hw = e.tags?.highway;
    if (e.type !== "way" || !hw || !e.geometry || e.tags.area === "yes") continue;
    const base = hw.replace("_link", "");
    roads.push({ t: base, w: (W[base] ?? 6) * (hw.endsWith("_link") ? 0.7 : 1), pts: P(e.geometry), tunnel: e.tags.tunnel === "yes", bridge: e.tags.bridge === "yes" });
  }

  // Building:part makes its outline invisible (OSM Simple 3D Buildings).
  const partGrid = new Grid(60);
  buildings.filter((b) => b.part).forEach((b) => partGrid.add(b.bb, b));
  for (const b of buildings) {
    if (b.part) continue;
    b.hidden = partGrid.query(b.bb).some((p) => p !== b && inside(p.c, b.outer));
  }

  // Index outlines for point lookups.
  const bGrid = new Grid(40);
  buildings.forEach((b, i) => { b.i = i; bGrid.add(b.bb, b); });
  const containing = (xz) => bGrid.query([xz[0], xz[1], xz[0], xz[1]]).filter((b) => !b.part && inside(xz, b.outer)).sort((a, b) => a.area - b.area)[0];

  // Heights and kinds.
  const height = (t, kind) => {
    let h = num(t.height) ?? num(t["building:height"]);
    const lv = num(t["building:levels"]);
    if (h === undefined && lv !== undefined) h = lv * 3.3 + 1;
    return h ?? DEFAULT_H[kind];
  };
  for (const b of buildings) {
    const t = b.tags;
    const bt = String(t.building ?? t["building:part"] ?? "yes");
    const lv = num(t["building:levels"]) ?? 0;
    let kind;
    const main = mains.find((m) => b.area > m.minArea && inside(m.xz, b.outer));
    if (c.kaaba && b.area < 400 && inside(F.xz(c.kaaba[0], c.kaaba[1]), b.outer)) kind = "kaaba";
    else if (main) kind = "mosque_main";
    else if (bt === "minaret" || t["tower:type"] === "minaret" || t.man_made === "minaret") kind = "minaret";
    else if (t.amenity === "place_of_worship" || bt === "mosque") kind = b.area < 600 ? "mosque_s" : b.area < 4000 ? "mosque_m" : "mosque_l";
    else if (/hotel|apartment|guest_house|hostel/.test(t.tourism ?? "") || bt === "hotel") kind = "hotel";
    else if (t.amenity === "cafe") kind = "rest_cafe";
    else if (t.amenity === "fast_food") kind = "rest_fast";
    else if (t.amenity === "restaurant") kind = "rest_family";
    else if (["house", "detached", "villa", "semidetached_house", "terrace", "bungalow"].includes(bt)) kind = "house_villa";
    else if (["residential", "apartments", "dormitory"].includes(bt)) kind = lv && lv <= 3 ? "house_traditional" : "house_apartment";
    else kind = "auto";
    b.kind = kind;
    b.h = height(t, kind === "auto" || kind === "hotel" ? "block" : kind);
    b.minh = num(t.min_height) ?? (num(t["building:min_level"]) !== undefined ? num(t["building:min_level"]) * 3.3 : 0);
    b.roof = t["roof:shape"];
    b.colour = t["building:colour"] ?? t.colour;
    b.roofColour = t["roof:colour"];
    if (/clock|أبراج البيت|abraj/i.test(`${t.name ?? ""} ${t["name:en"] ?? ""}`) && b.h > 200) b.kind = "clocktower";
  }

  // Parts inherit the kind of their outline (a minaret stays a minaret).
  for (const b of buildings) {
    if (!b.part || b.kind === "minaret" || b.kind === "kaaba") continue;
    const outline = containing(b.c);
    if (outline && (outline.kind === "mosque_main" || outline.kind === "clocktower")) b.kind = outline.kind === "clocktower" ? (b.h > 300 ? "clocktower" : "tower") : "mosque_main";
    else if (b.h > 40 && b.kind === "auto") b.kind = "tower";
  }

  // Places of interest.
  const poiOf = (e) => {
    const t = e.tags ?? {};
    if (/hotel|apartment|guest_house|hostel/.test(t.tourism ?? "")) return "hotel";
    if (["restaurant", "fast_food", "cafe", "food_court"].includes(t.amenity)) return t.amenity;
    if (t.amenity === "place_of_worship" && (!t.religion || t.religion === "muslim")) return "mosque";
    if (["park", "garden", "playground"].includes(t.leisure)) return "park";
    if (t.tourism === "attraction" || t.tourism === "museum") return "attraction";
    if (t.shop === "mall" || t.amenity === "marketplace") return "mall";
    return null;
  };
  const seen = new Set();
  for (const e of data.elements) {
    const kind = poiOf(e);
    if (!kind) continue;
    const t = e.tags;
    let xz;
    let bld;
    if (e.type === "node") xz = F.xz(e.lat, e.lon);
    else {
      const b = buildings.find((x) => x.osm === `${e.type[0]}${e.id}`);
      const a = areas.find((x) => x.rec.osm === `${e.type[0]}${e.id}`);
      const rec = b ?? a?.rec;
      if (rec) { xz = rec.c; bld = b; }
      else if (e.geometry) xz = centroid(P(e.geometry));
      else if (e.bounds) xz = F.xz((e.bounds.minlat + e.bounds.maxlat) / 2, (e.bounds.minlon + e.bounds.maxlon) / 2);
    }
    if (!xz) continue;
    const name = t["name:en"] ?? t.name;
    if (!name && kind !== "park") continue; // unnamed POIs are noise on the map
    const id2 = `${e.type[0]}${e.id}`;
    if (seen.has(id2)) continue;
    seen.add(id2);
    bld = bld ?? containing(xz);
    const [lat, lon] = F.ll(xz[0], xz[1]);
    const p = { id: `osm-${id2}`, city: id, kind, name: { en: t["name:en"] ?? t.name ?? "", ar: t["name:ar"] ?? (/[؀-ۿ]/.test(t.name ?? "") ? t.name : "") }, lat: +lat.toFixed(6), lon: +lon.toFixed(6), x: xz[0], z: xz[1], b: bld ? bld.i : -1 };
    if (kind === "hotel") {
      p.stars = num(t.stars);
      p.rooms = num(t.rooms);
      p.levels = num(t["building:levels"]) ?? (bld ? num(bld.tags["building:levels"]) : undefined);
      p.brand = t.brand ?? t.operator;
      p.website = t.website ?? t["contact:website"];
      p.subtype = t.tourism;
    }
    if (["restaurant", "fast_food", "cafe", "food_court"].includes(kind)) {
      const host = bld && bld.kind === "hotel" ? pois.find((q) => q.kind === "hotel" && q.b === bld.i) : undefined;
      const f = food(t, kind, host && (host.stars ?? 0) >= 5);
      p.kind = f.kind === "fast_food" ? "fast_food" : f.kind === "cafe" ? "cafe" : kind;
      p.food = f.food;
      p.cuisine = f.cuisine?.length ? f.cuisine : undefined;
      p.price = f.price;
      p.price_band = band(f.price);
      p.opening_hours = t.opening_hours;
      p.brand = t.brand;
    }
    if (kind === "park") {
      const a = areas.find((x) => x.rec.osm === id2);
      p.area_m2 = a ? Math.round(a.rec.area) : undefined;
      p.subtype = t.leisure ?? t.landuse;
      if (!p.name.en) p.name.en = "";
    }
    if (kind === "mosque") p.subtype = bld ? (bld.area < 600 ? "small" : bld.area < 4000 ? "medium" : "large") : "small";
    pois.push(p);
  }

  // Distance to the main mosque's outline (0 inside it), from the real polygon.
  const outline = buildings.filter((b) => b.kind === "mosque_main" && !b.part).sort((a, b) => b.area - a.area)[0];
  const edge = (xz) => {
    if (!outline) return undefined;
    if (inside(xz, outline.outer)) return 0;
    let best = Infinity;
    const r = outline.outer;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, az] = r[j], [bx, bz] = r[i];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((xz[0] - ax) * dx + (xz[1] - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(ax + t * dx - xz[0], az + t * dz - xz[1]));
    }
    return Math.round(best);
  };
  for (const p of pois) p.mosque_edge_m = edge([p.x, p.z]);

  // A building takes the kind of what it houses, when it is small enough
  // to be "that" building (a restaurant in a hotel tower stays a tower).
  for (const p of pois) {
    if (p.b < 0) continue;
    const b = buildings[p.b];
    if (b.kind === "mosque_main" || b.kind === "kaaba" || b.kind === "clocktower") continue;
    if (p.kind === "hotel") b.kind = "hotel";
    else if (p.kind === "mosque" && !b.kind.startsWith("mosque")) b.kind = b.area < 600 ? "mosque_s" : b.area < 4000 ? "mosque_m" : "mosque_l";
    else if (["cafe", "fast_food", "restaurant"].includes(p.kind) && b.area < 700 && b.h <= 12 && (b.kind === "auto" || b.kind.startsWith("house") || b.kind === "block"))
      b.kind = p.kind === "cafe" ? "rest_cafe" : p.kind === "fast_food" ? "rest_fast" : "rest_family";
  }
  for (const b of buildings) {
    if (b.kind === "hotel") {
      const p = pois.find((q) => q.b === b.i && q.kind === "hotel");
      if (!num(b.tags.height) && !num(b.tags["building:levels"]) && p?.levels) b.h = p.levels * 3.3 + 1;
      b.kind = b.h >= 60 ? "hotel_tower" : b.h >= 20 ? "hotel_mid" : "hotel_low";
    }
    if (b.kind === "auto") b.kind = b.h > 40 ? "tower" : b.area < 220 && b.h <= 11 ? "house_traditional" : b.h <= 8 && b.area < 600 ? "house_villa" : b.h > 16 ? "house_apartment" : "block";
  }

  // Occupancy grid for inferred buildings: real footprints, open areas,
  // the main mosques' plazas.
  const occ = new Grid(30);
  buildings.forEach((b) => occ.add(b.bb, 1));
  areas.forEach((a) => occ.add(a.rec.bb, 1));
  for (const [x, z, r] of c.plaza) occ.add([x - r, z - r, x + r, z + r], 1);
  const free = (b) => occ.query(b).length === 0;
  const gen = [];
  const rect = (cx, cz, w, d, ang) => {
    const cs = Math.cos(ang), sn = Math.sin(ang);
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b2]) => [cx + a * cs - b2 * sn, cz + a * sn + b2 * cs]);
  };
  const shrink = (bb, k) => { const dx = (bb[2] - bb[0]) * k, dz = (bb[3] - bb[1]) * k; return [bb[0] + dx, bb[1] + dz, bb[2] - dx, bb[3] - dz]; };
  const nearestRoadAngle = (xz) => {
    let best = 0, bd = Infinity;
    for (const r of roads) {
      if (r.w < 5) continue;
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
        const d = Math.hypot((ax + bx) / 2 - xz[0], (az + bz) / 2 - xz[1]);
        if (d < bd) { bd = d; best = Math.atan2(bz - az, bx - ax); }
      }
    }
    return bd < 120 ? best : 0;
  };

  // Hotels, mosques and restaurants OSM knows only as points get a building.
  for (const p of pois) {
    if (p.b >= 0 || ["park", "attraction", "mall", "food_court"].includes(p.kind)) continue;
    const big = p.kind === "hotel";
    const [w, d] = big ? [30 + rand() * 14, 24 + rand() * 12] : p.kind === "mosque" ? [16 + rand() * 8, 16 + rand() * 8] : [12 + rand() * 6, 10 + rand() * 6];
    const r = rect(p.x, p.z, w, d, nearestRoadAngle([p.x, p.z]));
    const bb = bbox(r);
    if (!free(shrink(bb, 0.2))) continue;
    let h, kind;
    if (big) {
      h = p.levels ? p.levels * 3.3 + 1 : (p.stars ?? 3) >= 5 ? 70 + rand() * 60 : 18 + rand() * 30;
      kind = h >= 60 ? "hotel_tower" : h >= 20 ? "hotel_mid" : "hotel_low";
    } else if (p.kind === "mosque") { h = 7; kind = "mosque_s"; }
    else { h = 5 + rand() * 2; kind = p.kind === "cafe" ? "rest_cafe" : p.kind === "fast_food" ? "rest_fast" : "rest_family"; }
    const b = { outer: r, holes: [], kind, h, minh: 0, g: 1, bb, c: [p.x, p.z], area: w * d };
    b.i = buildings.length + gen.length;
    gen.push(b);
    occ.add(bb, 1);
    p.b = b.i;
    p.inferred_building = true;
  }

  // Fill the blocks along real streets.
  const mainXZ = mains[0]?.xz ?? [0, 0];
  const isMak = id === "MAK";
  // Nearest streets first, so the budget is spent where travellers look.
  const roadDist = (r) => Math.min(...r.pts.map(([x, z]) => Math.hypot(x - mainXZ[0], z - mainXZ[1])));
  const order = roads
    .filter((r) => ["primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"].includes(r.t) && !r.tunnel && !r.bridge)
    .map((r) => [roadDist(r), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r);
  let count = 0;
  for (const r of order) {
    for (let i = 1; i < r.pts.length && count < 20000; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 8) continue;
      const ang = Math.atan2(bz - az, bx - ax);
      const nx = -Math.sin(ang), nz = Math.cos(ang);
      for (let s = 6; s < len - 6; ) {
        const step = 13 + rand() * 12;
        const px = ax + ((bx - ax) * s) / len, pz = az + ((bz - az) * s) / len;
        const dist = Math.hypot(px - mainXZ[0], pz - mainXZ[1]);
        for (const side of [-1, 1]) {
          if (r.t === "service" && rand() < 0.5) continue;
          const depth = 12 + rand() * 14;
          const off = r.w / 2 + 3 + depth / 2;
          const cx = px + nx * side * off, cz = pz + nz * side * off;
          const w = step * (0.78 + rand() * 0.15);
          const poly = rect(cx, cz, w, depth, ang);
          const bb = bbox(poly);
          if (!free(shrink(bb, 0.12))) continue;
          let h;
          if (isMak) h = dist < 800 ? 24 + rand() * 50 : dist < 2000 ? 10 + rand() * 22 : 6 + rand() * 12;
          else h = dist < 700 ? 18 + rand() * 26 : dist < 1800 ? 8 + rand() * 16 : 5 + rand() * 9;
          const kind = h <= 9 ? (rand() < 0.45 ? "house_villa" : "house_traditional") : h <= 24 ? (rand() < 0.6 ? "house_apartment" : "block") : "tower";
          const b = { outer: poly, holes: [], kind, h, minh: 0, g: 1, bb, c: [cx, cz], area: w * depth };
          b.i = buildings.length + gen.length;
          gen.push(b);
          occ.add(bb, 1);
          count++;
        }
        s += step;
      }
    }
  }

  // Minarets mapped as points or tower nodes.
  for (const e of data.elements) {
    const t = e.tags ?? {};
    if (e.type === "node" && (t.man_made === "minaret" || t["tower:type"] === "minaret")) minarets.push([...F.xz(e.lat, e.lon).map((v) => Math.round(v * 10)), Math.round((num(t.height) ?? 60) * 10)]);
  }

  // ---- write
  const q = (v) => Math.round(v * 10); // decimetres
  const flat = (r) => r.flatMap(([x, z]) => [q(x), q(z)]);
  const all = buildings.concat(gen);
  const outB = all.map((b) => {
    const o = { k: KINDS.indexOf(b.kind), h: Math.round(b.h * 10) / 10, p: flat(b.outer) };
    if (o.k < 0) o.k = KINDS.indexOf("block");
    if (b.minh) o.m = Math.round(b.minh * 10) / 10;
    if (b.holes?.length) o.i = b.holes.map(flat);
    if (b.g) o.g = 1;
    if (b.hidden) o.x = 1;
    if (b.roof) o.r = b.roof;
    if (b.colour) o.c = b.colour;
    if (b.roofColour) o.rc = b.roofColour;
    return o;
  });
  const keepRoad = (r) => r.pts.length >= 2;
  const geo = {
    v: 1, city: id, origin: c.origin,
    attribution: "Map data © OpenStreetMap contributors (ODbL). Elevation: Terrain Tiles (Mapzen/AWS open data). Unmapped blocks are inferred.",
    kinds: KINDS, terrain: terrainInfo,
    buildings: outB,
    roads: roads.filter(keepRoad).map((r) => ({ t: r.t, w: r.w, p: flat(r.pts), ...(r.bridge ? { b: 1 } : {}), ...(r.tunnel ? { u: 1 } : {}) })),
    areas: areas.map((a) => ({ t: a.t, p: flat(a.rec.outer), ...(a.rec.holes.length ? { i: a.rec.holes.map(flat) } : {}) })),
    minarets,
    pois: pois.map((p) => [p.id, p.b]),
  };
  const webFile = join(ROOT, "web/public/explore/osm", `${c.file}.json`);
  mkdirSync(dirname(webFile), { recursive: true });
  writeFileSync(webFile, JSON.stringify(geo));
  const apiFile = join(ROOT, "internal/explore/data", `${c.file}.json`);
  mkdirSync(dirname(apiFile), { recursive: true });
  writeFileSync(apiFile, JSON.stringify(pois.map(({ x, z, b, ...rest }) => ({ ...rest, has_building: b >= 0 })), null, 0));
  const kinds = {};
  for (const b of all) kinds[b.kind] = (kinds[b.kind] ?? 0) + 1;
  const pk = {};
  for (const p of pois) pk[p.kind] = (pk[p.kind] ?? 0) + 1;
  console.log(id, `buildings ${buildings.length} OSM + ${gen.length} inferred`, kinds);
  console.log(id, "pois", pk, `roads ${roads.length}, areas ${areas.length}, minaret nodes ${minarets.length}`);
  console.log(id, `web ${(JSON.stringify(geo).length / 1e6).toFixed(1)} MB`);
}

for (const [id, c] of Object.entries(CITIES)) {
  const data = await raw(id, c);
  const t = await terrain(c.origin, c.extent, 12);
  buildCity(id, c, data, t);
  if (REFRESH) await new Promise((r) => setTimeout(r, 4000));
}
const rt = await terrain(REGION.origin, REGION.extent, REGION.z);
writeFileSync(join(ROOT, "web/public/explore/osm", "hjz.json"), JSON.stringify({ v: 1, city: "HJZ", origin: REGION.origin, terrain: rt, buildings: [], roads: [], areas: [], minarets: [], pois: [], kinds: KINDS,
  attribution: "Elevation: Terrain Tiles (Mapzen/AWS open data)." }));
console.log("done");
