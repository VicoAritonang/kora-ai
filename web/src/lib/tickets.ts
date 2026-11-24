// Sample board for the tickets page: mirrors the base tables of the Go
// sandbox supplier (internal/adapters/sandbox, sandbox.go for Japan and
// saudi.go for Saudi Arabia). These are simulated reference fares, never
// offers — real (sandbox or live) prices only come from a planning run.
import { isSaudi } from "@/lib/market";

export type SampleFlight = {
  code: string;
  carrier: string;
  from: string;
  to: string;
  via: string | null;
  depart: string; // local
  arrive: string; // local at destination
  nextDay: boolean;
  minutes: number; // total travel time, one way
  baggageKg: number;
  baseIdr: number; // round trip, 1 adult, off-peak (sandbox base)
};

const japanFlights: SampleFlight[] = [
  { code: "TR", carrier: "Scoot", from: "CGK", to: "KIX", via: "SIN", depart: "01:00", arrive: "16:10", nextDay: false, minutes: 790, baggageKg: 0, baseIdr: 4_550_000 },
  { code: "D7", carrier: "AirAsia X", from: "CGK", to: "KIX", via: "KUL", depart: "08:00", arrive: "01:00", nextDay: true, minutes: 900, baggageKg: 0, baseIdr: 4_850_000 },
  { code: "CX", carrier: "Cathay Pacific", from: "CGK", to: "KIX", via: "HKG", depart: "07:00", arrive: "22:55", nextDay: false, minutes: 835, baggageKg: 23, baseIdr: 7_100_000 },
  { code: "GA", carrier: "Garuda Indonesia", from: "CGK", to: "KIX", via: null, depart: "22:00", arrive: "07:25", nextDay: true, minutes: 445, baggageKg: 30, baseIdr: 7_650_000 },
  { code: "SQ", carrier: "Singapore Airlines", from: "CGK", to: "KIX", via: "SIN", depart: "06:00", arrive: "20:40", nextDay: false, minutes: 760, baggageKg: 30, baseIdr: 8_200_000 },
  { code: "JL", carrier: "Japan Airlines", from: "CGK", to: "KIX", via: null, depart: "21:00", arrive: "06:10", nextDay: true, minutes: 430, baggageKg: 46, baseIdr: 9_350_000 },
  { code: "NH", carrier: "ANA", from: "CGK", to: "KIX", via: null, depart: "22:00", arrive: "07:30", nextDay: true, minutes: 450, baggageKg: 46, baseIdr: 9_900_000 },
];

/** nightly is in the currency's main unit (yen, riyal); stationM is the walk
 * to the station (Japan) or to the Haram / Masjid an-Nabawi (Saudi). */
export type SampleStay = { name: string; city: string; area: string; stars: number; rating: number; stationM: number; nightly: number; currency: "JPY" | "SAR" };

const japanStays: SampleStay[] = [
  { name: "Kora Hostel Namba", city: "OSA", area: "Namba", stars: 2, rating: 8.3, stationM: 250, nightly: 4200, currency: "JPY" },
  { name: "Dotonbori Riverside Inn", city: "OSA", area: "Namba", stars: 3, rating: 8.0, stationM: 400, nightly: 8500, currency: "JPY" },
  { name: "Umeda Business Hotel", city: "OSA", area: "Umeda", stars: 3, rating: 8.4, stationM: 300, nightly: 10500, currency: "JPY" },
  { name: "Shinsaibashi Boutique Hotel", city: "OSA", area: "Shinsaibashi", stars: 4, rating: 8.7, stationM: 350, nightly: 16000, currency: "JPY" },
  { name: "Grand Umeda Tower Hotel", city: "OSA", area: "Umeda", stars: 5, rating: 9.2, stationM: 200, nightly: 38000, currency: "JPY" },
  { name: "Kyoto Station Hostel", city: "UKY", area: "Kyoto Station", stars: 2, rating: 8.2, stationM: 300, nightly: 4800, currency: "JPY" },
  { name: "Gion Machiya Guesthouse", city: "UKY", area: "Gion", stars: 3, rating: 8.8, stationM: 700, nightly: 12500, currency: "JPY" },
  { name: "Higashiyama Ryokan", city: "UKY", area: "Higashiyama", stars: 4, rating: 9.0, stationM: 900, nightly: 26000, currency: "JPY" },
  { name: "Arashiyama Riverside Ryokan", city: "UKY", area: "Arashiyama", stars: 4, rating: 9.1, stationM: 500, nightly: 32000, currency: "JPY" },
  { name: "Asakusa Backpackers", city: "TYO", area: "Asakusa", stars: 2, rating: 8.4, stationM: 200, nightly: 4500, currency: "JPY" },
  { name: "Shinjuku Business Hotel", city: "TYO", area: "Shinjuku", stars: 3, rating: 8.2, stationM: 300, nightly: 13000, currency: "JPY" },
  { name: "Shibuya Design Hotel", city: "TYO", area: "Shibuya", stars: 4, rating: 8.8, stationM: 400, nightly: 21000, currency: "JPY" },
  { name: "Grand Marunouchi Hotel", city: "TYO", area: "Marunouchi", stars: 5, rating: 9.3, stationM: 200, nightly: 52000, currency: "JPY" },
];

// Saudi Arabia: fares from a spread of origin airports (IDR base, shown in
// the display currency) and invented hotels from the sandbox list.
const saudiFlights: SampleFlight[] = [
  { code: "XY", carrier: "flynas", from: "CAI", to: "JED", via: null, depart: "03:15", arrive: "05:30", nextDay: false, minutes: 135, baggageKg: 20, baseIdr: 3_650_000 },
  { code: "PK", carrier: "Pakistan International", from: "KHI", to: "JED", via: null, depart: "04:00", arrive: "06:10", nextDay: false, minutes: 230, baggageKg: 40, baseIdr: 5_900_000 },
  { code: "TK", carrier: "Turkish Airlines", from: "IST", to: "JED", via: null, depart: "12:30", arrive: "16:45", nextDay: false, minutes: 255, baggageKg: 30, baseIdr: 7_450_000 },
  { code: "SV", carrier: "Saudia", from: "LHR", to: "JED", via: null, depart: "14:00", arrive: "21:35", nextDay: false, minutes: 395, baggageKg: 46, baseIdr: 11_200_000 },
  { code: "EK", carrier: "Emirates", from: "KUL", to: "JED", via: "DXB", depart: "02:15", arrive: "09:40", nextDay: false, minutes: 805, baggageKg: 30, baseIdr: 13_600_000 },
  { code: "GA", carrier: "Garuda Indonesia", from: "CGK", to: "MED", via: null, depart: "00:30", arrive: "06:05", nextDay: false, minutes: 575, baggageKg: 46, baseIdr: 15_100_000 },
  { code: "QR", carrier: "Qatar Airways", from: "JFK", to: "JED", via: "DOH", depart: "20:00", arrive: "21:10", nextDay: true, minutes: 1030, baggageKg: 30, baseIdr: 19_800_000 },
];

const saudiStays: SampleStay[] = [
  { name: "Bab Al-Saa Royal Tower", city: "MAK", area: "Clock Tower", stars: 5, rating: 9.3, stationM: 60, nightly: 1750, currency: "SAR" },
  { name: "Ajyad Pearl Hotel", city: "MAK", area: "Ajyad", stars: 4, rating: 8.7, stationM: 180, nightly: 820, currency: "SAR" },
  { name: "Ibrahim Khalil Plaza Hotel", city: "MAK", area: "Ibrahim Al Khalil", stars: 4, rating: 8.3, stationM: 450, nightly: 560, currency: "SAR" },
  { name: "Misfalah Bayt Al-Ikram", city: "MAK", area: "Misfalah", stars: 3, rating: 7.9, stationM: 900, nightly: 290, currency: "SAR" },
  { name: "Aziziyah Tower Hotel", city: "MAK", area: "Aziziyah", stars: 4, rating: 8.4, stationM: 4200, nightly: 380, currency: "SAR" },
  { name: "Bab Al-Salam Grand", city: "MED", area: "Bab Al Salam", stars: 5, rating: 9.2, stationM: 70, nightly: 1150, currency: "SAR" },
  { name: "Rawdah Gate Residence", city: "MED", area: "Markaziyah North", stars: 4, rating: 8.7, stationM: 160, nightly: 640, currency: "SAR" },
  { name: "Sakinah Madinah Hotel", city: "MED", area: "Markaziyah South", stars: 3, rating: 8.2, stationM: 350, nightly: 380, currency: "SAR" },
  { name: "Quba Gardens Hotel", city: "MED", area: "Quba", stars: 4, rating: 8.5, stationM: 3600, nightly: 330, currency: "SAR" },
  { name: "Corniche Pearl Resort", city: "JED", area: "Corniche", stars: 5, rating: 9.1, stationM: 0, nightly: 1180, currency: "SAR" },
  { name: "Bayt Al-Balad Heritage House", city: "JED", area: "Al Balad", stars: 3, rating: 8.7, stationM: 0, nightly: 380, currency: "SAR" },
  { name: "Tahlia Street Hotel", city: "JED", area: "Tahlia", stars: 4, rating: 8.5, stationM: 0, nightly: 460, currency: "SAR" },
];

export const sampleFlights: SampleFlight[] = isSaudi ? saudiFlights : japanFlights;
export const sampleStays: SampleStay[] = isSaudi ? saudiStays : japanStays;
export const stayCities: string[] = isSaudi ? ["MAK", "MED", "JED"] : ["OSA", "UKY", "TYO"];

export const cityLabel: Record<string, string> = {
  OSA: "Osaka", UKY: "Kyoto", TYO: "Tokyo",
  UMR: "Makkah & Madinah", MAK: "Makkah", MED: "Madinah", JED: "Jeddah",
};
