// The journey page's words (English and Indonesian), kept beside it.
import type { Tx } from "@/features/lite/pack";

const t = (en: string, id: string): Tx => ({ en, id });

export const MONTHS: Tx[] = [
  t("January", "Januari"), t("February", "Februari"), t("March", "Maret"), t("April", "April"), t("May", "Mei"), t("June", "Juni"),
  t("July", "Juli"), t("August", "Agustus"), t("September", "September"), t("October", "Oktober"), t("November", "November"), t("December", "Desember"),
];

export type Need = "elders" | "wheelchair" | "near" | "kids";

export const C = {
  kicker: t("Your journey · prepared by Rihla", "Perjalanan Anda · disusun Rihla"),
  kickerNew: t("A new journey", "Perjalanan baru"),
  // The sentence.
  umrahFrom: t("Umrah from", "Umrah dari"),
  for: t("for", "untuk"),
  nightsIn: t("in", "pada"),
  withBudget: t("with a budget of", "dengan anggaran"),
  choose: t("choose", "pilih"),
  adults: (n: number) => t(`${n} adult${n === 1 ? "" : "s"}`, `${n} orang dewasa`),
  children: (n: number) => t(`${n} child${n === 1 ? "" : "ren"}`, `${n} anak`),
  nights: (n: number) => t(`${n} nights`, `${n} malam`),
  total: t("in total", "total"),
  perPerson: t("per person", "per orang"),
  needsTitle: t("Travelling with", "Yang perlu Rihla tahu"),
  needs: {
    elders: t("Elderly parents", "Orang tua lansia"),
    wheelchair: t("A wheelchair", "Kursi roda"),
    near: t("Walk to the Haram", "Jalan kaki ke Haram"),
    kids: t("Children", "Anak-anak"),
  } satisfies Record<Need, Tx>,
  start: t("Prepare my journey", "Susun perjalanan saya"),
  update: t("Update the plan", "Perbarui rencana"),
  cancel: t("Keep as it is", "Biarkan"),
  missing: t("Rihla still needs", "Rihla masih perlu"),
  // Pickers.
  originSearch: t("City or airport", "Kota atau bandara"),
  popular: t("Often from", "Sering dari"),
  adultsLabel: t("Adults", "Dewasa"),
  childrenLabel: t("Children", "Anak"),
  split: (mak: number, med: number) => t(`Makkah ${mak} · Madinah ${med}`, `Makkah ${mak} · Madinah ${med}`),
  budgetHint: t("Flights, hotels, the train, meals and visa. Rihla tells you plainly if it does not fit.", "Tiket pesawat, hotel, kereta, makan, dan visa. Rihla akan bilang terus terang bila tidak cukup."),
  done: t("Done", "Selesai"),
  // Rihla at work.
  working: t("Rihla is preparing your journey", "Rihla sedang menyiapkan perjalanan Anda"),
  ready: (n: number) => t(`Your journey is ready · ${n} package${n === 1 ? "" : "s"}`, `Perjalanan Anda siap · ${n} paket`),
  failed: t("Something interrupted Rihla. Try again in a moment.", "Ada yang mengganggu Rihla. Coba lagi sebentar lagi."),
  // The letter.
  letterKicker: t("A letter from Rihla", "Surat dari Rihla"),
  youWrote: t("You wrote", "Anda menulis"),
  signature: t("Rihla, your concierge at Niyvaru", "Rihla, concierge Anda di Niyvaru"),
  asks: t("Rihla asks", "Rihla bertanya"),
  oneTouch: t("Change it in one touch", "Ubah dengan satu sentuhan"),
  history: t("Our conversation", "Percakapan kita"),
  // Flights.
  airKicker: t("By air", "Perjalanan udara"),
  airTitle: (from: string) => t(`From ${from} to the Holy Land`, `Dari ${from} ke Tanah Suci`),
  airLead: t("You land in Jeddah for Makkah and fly home from Madinah, so nobody travels back the way they came.", "Anda mendarat di Jeddah untuk ke Makkah dan pulang dari Madinah, sehingga tidak ada perjalanan bolak-balik."),
  outbound: t("Outbound", "Berangkat"),
  inbound: t("Home", "Pulang"),
  direct: t("Direct", "Langsung"),
  stops: (n: number) => t(`${n} stop${n === 1 ? "" : "s"}`, `${n} transit`),
  baggage: (kg: number) => t(kg ? `${kg} kg bags` : "Cabin bag only", kg ? `Bagasi ${kg} kg` : "Hanya kabin"),
  inPackage: (tiers: string) => t(`In the ${tiers} package`, `Dipakai di paket ${tiers}`),
  hours: (h: number) => t(`${h} h`, `${h} jam`),
  nextDay: t("+1", "+1"),
  partnerSoon: t("Airlines are not yet Niyvaru partners: fares are searched for you and shown as they are.", "Maskapai belum menjadi mitra Niyvaru: tarif dicarikan untuk Anda dan ditampilkan apa adanya."),
  // Stays.
  stayKicker: t("Where you stay", "Tempat Anda menginap"),
  stayTitle: t("Close to the mosque, every prayer.", "Dekat masjid, di setiap salat."),
  stayLead: t("Niyvaru's partner hotels, chosen for the walk to the mosque. Tap a walk to see it on the map, or what is within 1 km.", "Hotel mitra Niyvaru, dipilih karena jaraknya ke masjid. Ketuk untuk melihat rutenya di peta, atau apa saja dalam 1 km."),
  partner: t("Niyvaru partner", "Mitra Niyvaru"),
  nightsHere: (n: number) => t(`${n} nights here`, `${n} malam di sini`),
  walk: t("min walk", "menit jalan"),
  toMosque: t("to the mosque", "ke masjid"),
  seeWalk: t("See the walk", "Lihat rutenya"),
  seeAround: t("Within 1 km", "Sekitar 1 km"),
  within: t("Within 1 km", "Dalam 1 km"),
  nearest: t("nearest", "terdekat"),
  aroundOnly: t("The area · hotel photos to come", "Lingkungannya · foto hotel menyusul"),
  noPhoto: t("Photos of this hotel are on their way. Shown: its surroundings.", "Foto hotel ini menyusul. Yang tampil: lingkungannya."),
  otherStays: t("Other hotels Rihla weighed", "Hotel lain yang Rihla pertimbangkan"),
  preferThis: t("Prefer this", "Pilih ini"),
  preferMsg: (name: string) => t(`I'd prefer to stay at ${name}. Please rebuild the packages around it.`, `Saya lebih suka menginap di ${name}. Tolong susun ulang paketnya dengan hotel ini.`),
  perNight: t("/night", "/malam"),
  m: t("m to the mosque", "m ke masjid"),
  // Days.
  daysKicker: t("Day by day", "Hari demi hari"),
  daysTitle: t("The days, unhurried.", "Hari-hari yang tidak terburu-buru."),
  day: (n: number) => t(`Day ${n}`, `Hari ${n}`),
  // Packages.
  tiersKicker: t("Your packages", "Paket Anda"),
  tiersTitle: t("Three ways to go, one recommended.", "Beberapa cara berangkat, satu yang disarankan."),
  recommended: t("Rihla recommends", "Saran Rihla"),
  details: t("Every line of the price", "Rincian harga"),
  remaining: t("left of your budget", "sisa anggaran"),
  shortfall: t("over your budget", "melebihi anggaran"),
  noTier: (tier: string) => t(`No ${tier} package fits this budget.`, `Tidak ada paket ${tier} yang muat di anggaran ini.`),
  // Simulation.
  simKicker: t("Before you go", "Sebelum berangkat"),
  simTitle: t("Live this journey first.", "Rasakan perjalanan ini lebih dulu."),
  simLead: t("Your hotels, your walk to the mosque, the train to Madinah: the whole journey as you will live it, in three minutes.", "Hotel Anda, jalan kaki ke masjid, kereta ke Madinah: seluruh perjalanan seperti yang akan Anda jalani, dalam tiga menit."),
  simulate: t("Simulate my journey", "Simulasikan perjalanan saya"),
  // The bar.
  whisper: t("Tell Rihla anything: \"a hotel closer to the Haram\", \"add a night\"…", "Sampaikan apa saja ke Rihla: \"hotel lebih dekat Haram\", \"tambah semalam\"…"),
  send: t("Send", "Kirim"),
  stop: t("Stop", "Hentikan"),
  sandbox: t("Prices are simulated (sandbox), not live offers.", "Harga masih simulasi (sandbox), bukan penawaran langsung."),
};
