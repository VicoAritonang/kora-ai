import type { Tx } from "@/features/lite/pack";
import type { Scene } from "./store";

const t = (en: string, id: string): Tx => ({ en, id });

export const S = {
  scene: {
    brief: t("The plan", "Rencana"),
    flights: t("Flights", "Penerbangan"),
    stays: t("Hotels", "Hotel"),
    plan: t("Day by day", "Hari demi hari"),
    packages: t("Packages", "Paket"),
  } satisfies Record<Scene, Tx>,
  next: {
    brief: t("To the flights", "Ke penerbangan"),
    flights: t("Land in Makkah", "Mendarat di Makkah"),
    stays: t("See the days", "Lihat hari demi hari"),
    plan: t("Choose a package", "Pilih paket"),
    packages: t("Simulate the whole journey", "Simulasikan seluruh perjalanan"),
  } satisfies Record<Scene, Tx>,
  auto: (s: number) => t(`in ${s}s`, `dalam ${s} dtk`),

  // flights
  flyKicker: t("The way there", "Perjalanan udara"),
  flyTitle: (city: string) => t(`From ${city} to the Holy Land`, `Dari ${city} ke Tanah Suci`),
  searching: (city: string) => t(`Rihla is looking for flights from ${city}…`, `Rihla sedang mencari penerbangan dari ${city}…`),
  searchingAny: t("Rihla is looking for flights…", "Rihla sedang mencari penerbangan…"),
  tickets: t("Possible tickets", "Tiket yang mungkin"),
  ticketsLead: t("Those a package uses come first.", "Yang dipakai paket ada di atas."),
  noFlights: t("No flight yet. Tell Rihla where you fly from.", "Belum ada penerbangan. Beri tahu Rihla dari mana Anda berangkat."),
  estimate: t("Estimate · no live fare yet", "Perkiraan · belum ada harga langsung"),

  // stays
  stayKicker: (city: string) => t(`Hotels in ${city}`, `Hotel di ${city}`),
  searchingStays: t("Rihla is choosing hotels near the mosque…", "Rihla sedang memilih hotel dekat masjid…"),
  walkTo: (gate: string) => t(`On foot to ${gate}`, `Jalan kaki ke ${gate}`),
  minWalk: t("min on foot", "menit jalan kaki"),
  around: t("Within 1 km", "Dalam 1 km"),
  usedBy: (tiers: string) => t(`In the ${tiers} package`, `Dipakai paket ${tiers}`),
  fromPrice: t("stay from", "menginap mulai"),
  choose: t("Choose this hotel", "Pilih hotel ini"),
  chosen: t("In your plan", "Ada di rencana Anda"),
  notPartner: t("Not a Niyvaru partner yet · the map shows it once it is", "Belum mitra Niyvaru · lokasinya menyusul di peta"),
  nights: (n: number) => t(`${n} nights`, `${n} malam`),
  walkHere: t("Walk there", "Jalan ke sini"),
  backToGate: t("The walk to the mosque", "Rute ke masjid"),
  places: (n: number) => t(`${n} places`, `${n} tempat`),

  // plan
  dayN: (n: number) => t(`Day ${n}`, `Hari ${n}`),
  play: t("Play the days", "Putar hari demi hari"),
  pause: t("Pause", "Jeda"),
  noDays: t("The days come with the plan.", "Hari demi hari muncul bersama rencana."),
  move: t("To Madinah by the Haramain train", "Ke Madinah dengan kereta Haramain"),
  fromHotel: t("from the hotel", "dari hotel"),
  onFoot: t("on foot", "jalan kaki"),
  byCar: t("by car", "dengan mobil"),

  // packages
  pkKicker: t("Your packages", "Paket Anda"),
  simTier: t("Simulate this package", "Simulasikan paket ini"),
  details: t("Price lines", "Rincian harga"),
  fullSim: t("Full simulation", "Simulasi penuh"),
  noPackages: t("Packages appear when Rihla finishes.", "Paket muncul setelah Rihla selesai."),
  total: t("Total", "Total"),
  left: t("left of your budget", "sisa anggaran"),
  over: t("over your budget", "melebihi anggaran"),

  // the bar
  ask: t("Tell Rihla: \"restaurants near my hotel\", \"a closer hotel\", \"one night less\"…", "Minta Rihla: \"restoran dekat hotel\", \"hotel lebih dekat\", \"kurangi semalam\"…"),
  opening: (s: string) => t(`Opening ${s}`, `Membuka ${s}`),
  changing: (s: string) => t(`Rihla is changing ${s}…`, `Rihla sedang mengubah ${s}…`),
  working: t("Rihla is working", "Rihla sedang bekerja"),
};
