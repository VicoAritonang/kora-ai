#!/usr/bin/env node
// Writes the ETG (RateHawk / worldota) mock hotel dump the etg adapter serves
// when ETG_MODE=mock: internal/adapters/etg/mockdata/{dump,incremental}.jsonl.
//
// The records follow the shape of ETG's "Retrieve hotel dump" (one JSON hotel
// per line) and are derived from the explorer's OpenStreetMap hotels the way a
// real supplier's list differs from the map: the supplier's own spelling of a
// name, coordinates a few dozen metres off, one record for a hotel OSM maps
// twice, and hotels that are not on our map at all. Everything else (stars
// when OSM has none, amenities, policies, phone) is invented and marked mock.
//
//   node scripts/etg-mock-dump.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "internal/adapters/etg/mockdata");

const CITY = {
  MAK: { file: "mak.json", name: "Makkah", region: 900001, zip: "24231", mosque: [21.4225, 39.8262] },
  MED: { file: "med.json", name: "Madinah", region: 900002, zip: "42311", mosque: [24.4672, 39.6111] },
};

// Small deterministic PRNG (mulberry32) so the fixture is stable.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h;
}
function move(lat, lon, bearingDeg, m) {
  const R = 6371000, b = (bearingDeg * Math.PI) / 180, d = m / R;
  const p1 = (lat * Math.PI) / 180, l1 = (lon * Math.PI) / 180;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [+((p2 * 180) / Math.PI).toFixed(6), +((l2 * 180) / Math.PI).toFixed(6)];
}
const slug = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// The supplier's own name for well-known hotels (ETG lists the brand's name).
const OFFICIAL = {
  "Hotel Pullmann ZamZam Makkah": "Pullman ZamZam Makkah",
  "Swissôtel Al Maqam Makkah": "Swissotel Al Maqam Makkah",
  "Swissôtel Makkah": "Swissotel Makkah",
  "Mövenpick Hotel & Residence Hajar Tower Makkah": "Movenpick Hotel and Residences Hajar Tower Makkah",
  "Dar Al Tawhid InterContinental": "InterContinental Dar Al Tawhid Makkah",
  "Jabal Omar Hyatt Regency Makkah": "Hyatt Regency Makkah Jabal Omar",
  "Courtyard Marriott Hotel": "Courtyard by Marriott Makkah",
  "Le Meridien Makkah Hotel": "Le Meridien Makkah",
  "Al Marwa Rayhaan by Rotana": "Al Marwa Rayhaan by Rotana - Makkah",
  "Anwar Al-Madinah Mövenpick Hotel": "Anwar Al Madinah Movenpick",
  "Dar Al-Eiman InterContinental Hotel": "Dar Al Iman InterContinental Madinah",
  "Madinah Hilton Hotel": "Hilton Madinah",
  "Sheraton Taiba Hotel - Tower 1": "Sheraton Madinah Hotel",
  "Dar Al-Hijra InterContinental Hotel": "Dar Al Hijra InterContinental Madinah",
  "Kempinski Al-Madinah Hotel": "Kempinski Hotel Al Madinah",
  "Crowne Plaza Madinah": "Crowne Plaza Madinah",
  "ZamZam Pullman Madinah": "Pullman Zamzam Madinah",
};
// OSM maps these twice; the supplier lists them once (twin → the entry kept).
const TWIN = {
  "Hyatt Regency Makkah - Jabal Omar": "Jabal Omar Hyatt Regency Makkah",
  "Conrad Makkah - Jabal Omar": "Conrad Jabal Omar Makkah",
  "Makkah Millennium Towers": "Makkah Millennium Hotel",
  "Dar Al Iman InterContinental": "Dar Al-Eiman InterContinental Hotel",
  "Sheraton Taiba Hotel - Tower 2": "Sheraton Taiba Hotel - Tower 1",
  "Al-Manakha Rotana Hotel (Tower 2)": "Al-Manakha Rotana Hotel (Tower 1)",
};
const BRAND = /swiss|hilton|pullman|m.venpick|fairmont|hyatt|raffles|conrad|sheraton|marriott|meridien|tawhid|intercontinental|shaza|crowne|elaf|millennium|rotana|novotel|ibis|kempinski|jumeirah|anjum|address|maysan|taiba front|dar al.?(eiman|iman|taqwa|ghufran)/i;
const SKIP = /construction|parking|complex|centre|residential tower/i;

// Hotels the supplier sells that are not on our map (they stay off the world).
const OFF_MAP = {
  MAK: [
    ["Nawazil Al Aziziyah Hotel", 21.4035, 39.8742, 3],
    ["Kudai Pilgrim Lodge", 21.3889, 39.8402, 2],
    ["Rawdat Al Awali Suites", 21.3722, 39.8611, 3],
    ["Taysir Al Naseem Hotel", 21.4402, 39.8705, 3],
    ["Jarwal Comfort Inn", 21.4342, 39.8138, 2],
    ["Misfalah Garden Hotel", 21.4062, 39.8231, 3],
  ],
  MED: [
    ["Qurban Garden Hotel", 24.4501, 39.6237, 3],
    ["Sultana Pilgrim Lodge", 24.4794, 39.5952, 2],
    ["Awali Palm Suites", 24.4402, 39.6352, 4],
    ["Uhud View Residence", 24.4952, 39.6118, 3],
    ["Aqiq Valley Hotel", 24.4709, 39.5856, 3],
  ],
};

const AMENITIES = ["Free Wi-Fi", "Air conditioning", "24-hour reception", "Elevator", "Prayer room", "Laundry", "Family rooms", "Non-smoking rooms", "Luggage storage", "Safe deposit box"];

function record(city, c, { name, lat, lon, stars, chain, edge, id, hid, osm = [] }) {
  const r = rng(hash(id));
  const st = stars || (edge < 400 ? 4 : edge < 1200 ? 3 : 2);
  const am = AMENITIES.filter(() => r() < 0.7);
  if (st >= 4) am.push("Restaurant", "Room service");
  if (edge > 800) am.push("Shuttle to the Haram");
  if (city === "MAK" && st >= 5) am.push("Zamzam water in rooms");
  const extraBed = Math.round((40 + st * 25) / 5) * 5;
  return {
    id,
    hid,
    name,
    kind: "Hotel",
    address: `${name}, ${c.name} ${c.zip}, Saudi Arabia`,
    latitude: lat,
    longitude: lon,
    star_rating: st,
    hotel_chain: chain || "No chain",
    phone: `+966 1${city === "MAK" ? 2 : 4} 000 ${String(hid % 10000).padStart(4, "0")}`,
    check_in_time: "16:00:00",
    check_out_time: "12:00:00",
    region: { id: c.region, name: c.name, country_code: "SA", type: "City", iata: city === "MAK" ? "" : "MED" },
    images: [],
    amenity_groups: [{ group_name: "General", amenities: am }],
    description_struct: [{ title: "Mock content", paragraphs: [`Mock record for development: ${name} as an ETG dump would list it. Real descriptions, photos and policies come from the ETG hotel dump once the API keys are set.`] }],
    metapolicy_struct: {
      extra_bed: [{ amount: 1, price: `${extraBed}.00`, currency: "SAR", inclusion: "not_included", price_unit: "per_room_per_night" }],
      children: [{ age_start: 0, age_end: 5, price: "0.00", currency: "SAR", extra_bed: "not_available" }],
      internet: [{ inclusion: "included", internet_type: "wireless", work_area: "whole_hotel", price: "0.00", currency: "SAR" }],
      deposit: r() < 0.3 ? [{ availability: "available", deposit_type: "breakage", payment_type: "cash", price: "500.00", currency: "SAR", pricing_method: "per_room" }] : [],
      parking: r() < 0.4 ? [{ inclusion: "not_included", territory_type: "on_site", price: "75.00", currency: "SAR", price_unit: "per_room_per_night" }] : [],
      pets: [{ inclusion: "not_allowed", pets_type: "unspecified", price: "0.00", currency: "SAR" }],
      shuttle: edge > 800 ? [{ inclusion: "included", shuttle_type: "one_way", destination_type: "unspecified", price: "0.00", currency: "SAR" }] : [],
    },
    metapolicy_extra_info: "Guests must present a passport and a valid visa (Umrah, tourist or Nusuk permit) at check-in.",
    is_closed: false,
    deleted: false,
    mock: true,
    // Ground truth for the mapping test: the map hotels this record is.
    mock_osm_ids: osm,
  };
}

const lines = [];
const seen = new Set();
let hid = 9100000;
for (const [city, c] of Object.entries(CITY)) {
  const hotels = JSON.parse(readFileSync(join(ROOT, "internal/explore/data", c.file), "utf8")).filter((p) => p.kind === "hotel");
  let picked = 0;
  hotels.forEach((p, i) => {
    const en = p.name.en || "";
    if (!/[a-z]/i.test(en) || SKIP.test(en) || TWIN[en]) return;
    const branded = BRAND.test(en) || !!p.brand;
    // Every branded or rated hotel; a deterministic sample of the rest.
    if (!branded && !p.stars && hash(p.id) % 5 !== 0) return;
    let name = OFFICIAL[en];
    if (!name) {
      const v = hash(p.id) % 4;
      name = en.replace(/\s*فندق.*$/, "").trim();
      if (v === 1) {
        name = name.replace(/\bHotel\b/i, "").replace(/\s+/g, " ").trim();
        if (!name.toLowerCase().includes(c.name.toLowerCase())) name += ` ${c.name}`;
      }
      if (v === 2) name = name.replace(/Al-/g, "Al ").replace(/-/g, " ").normalize("NFKD").replace(/[̀-ͯ]/g, "");
      if (v === 3) name = name.replace(/&/g, "and");
    }
    const id = slug(`${name} ${city === "MAK" ? "makkah" : "madinah"}`).replace(/_(makkah|madinah)_\1$/, "_$1");
    if (seen.has(id)) return;
    seen.add(id);
    const r = rng(hash(p.id));
    const [lat, lon] = move(p.lat, p.lon, r() * 360, 5 + r() * 45);
    const twins = hotels.filter((x) => TWIN[x.name.en] === en).map((x) => x.id);
    lines.push(record(city, c, { name, lat, lon, stars: p.stars, chain: p.brand, edge: p.mosque_edge_m ?? 1000, id, hid: hid++, osm: [p.id, ...twins] }));
    picked++;
  });
  for (const [name, lat, lon, stars] of OFF_MAP[city]) {
    const id = slug(name);
    lines.push(record(city, c, { name, lat, lon, stars, edge: 3000, id, hid: hid++ }));
  }
  console.log(`${city}: ${picked} hotels from the map + ${OFF_MAP[city].length} off the map`);
}
// ETG's certification test hotel: must be mapped, is never on our world.
lines.push({
  ...record("MED", CITY.MED, { name: "Test Hotel (Do Not Book)", lat: 52.52, lon: 13.405, stars: 3, edge: 3000, id: "test_hotel_do_not_book", hid: 8473727 }),
  address: "Test address, Berlin, Germany",
  region: { id: 536, name: "Berlin", country_code: "DE", type: "City", iata: "BER" },
});

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "dump.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");

// Incremental dump: what changed yesterday. One record updated, one removed.
const upd = { ...lines.find((l) => l.id.startsWith("swissotel_makkah")) };
upd.phone = "+966 12 571 7777";
upd.check_in_time = "15:00:00";
const del = { id: "misfalah_garden_hotel", hid: lines.find((l) => l.id === "misfalah_garden_hotel").hid, deleted: true };
writeFileSync(join(OUT, "incremental.jsonl"), [upd, del].map((l) => JSON.stringify(l)).join("\n") + "\n");
console.log(`wrote ${lines.length} hotels to ${OUT}`);
