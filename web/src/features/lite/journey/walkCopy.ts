// The words of the walk and of the area around a stay (English and
// Indonesian), kept beside them.
import type { Tx } from "../pack";

const t = (en: string, id: string): Tx => ({ en, id });

export const WALK = {
  loading: t("Drawing the streets…", "Menggambar jalan-jalan…"),
  failed: t("The map could not be loaded. The minutes on the card still hold.", "Peta tidak dapat dimuat. Menit di kartu tetap berlaku."),
  from: t("From", "Dari"),
  gate: t("The gate", "Pintu masjid"),
  around: t("Within 1 km", "Sekitar 1 km"),
  again: t("Again", "Ulangi"),
  kickerMosque: t("On foot to the mosque", "Jalan kaki ke masjid"),
  kickerPlace: t("On foot", "Jalan kaki"),
  streetEstimate: t("along the streets · estimate", "menyusuri jalan · perkiraan"),
  steps: t("The way", "Rutenya"),
  stepLobby: (name: string) => t(`Out of the lobby of ${name}`, `Keluar dari lobi ${name}`),
  stepPass: (name: string) => t(`Past ${name}`, `Melewati ${name}`),
  stepPlaza: t("Onto the mosque's plaza", "Masuk ke pelataran masjid"),
  stepPlazaLine: t("Marble underfoot, cool even at noon.", "Marmer di bawah kaki, tetap sejuk di siang hari."),
  onLeft: t("on your left", "di kiri Anda"),
  onRight: t("on your right", "di kanan Anda"),
  forElders: t("Walking with parents", "Berjalan bersama orang tua"),
  elderTips: [
    t("Leave 30 minutes before the adhan: the plaza fills quickly before each prayer.", "Berangkat 30 menit sebelum azan: pelataran cepat penuh menjelang salat."),
    t("Wheelchairs and electric carts can be arranged inside the mosque for tawaf and sa'i.", "Kursi roda dan skuter listrik dapat diatur di dalam masjid untuk tawaf dan sa'i."),
    t("Agree on a meeting point at a numbered gate in case you are separated.", "Sepakati titik temu di pintu bernomor bila terpisah."),
  ],
  view: t("What you see", "Yang terlihat"),
  onTheWay: t("On the way", "Di perjalanan"),
  passing: t("You pass", "Yang Anda lewati"),
  passingSoon: t("The places you pass appear here.", "Tempat yang Anda lewati muncul di sini."),
  passingNone: t("A quiet stretch: the plaza and the mosque ahead.", "Ruas yang tenang: pelataran dan masjid di depan."),
  saidStart: (stay: string, min: number, to: string) => t(`From the lobby of ${stay}: ${min} minutes to ${to}. I've marked the way.`, `Dari lobi ${stay}: ${min} menit ke ${to}. Jalannya sudah saya tandai.`),
  arrived: (to: string) => t(`You're at ${to}.`, `Anda sudah tiba di ${to}.`),
  arrivedAt: (to: string) => t(`You're at ${to}.`, `Anda sudah tiba di ${to}.`),
};

export const AREA = {
  kicker: (n: number) => t(`Within 1 km · ${n} places`, `Dalam 1 km · ${n} tempat`),
  title: (stay: string) => t(`Around ${stay}`, `Di sekitar ${stay}`),
  lead: t("Everything a guest reaches on foot, grouped the way you will need it. Minutes follow the streets and are estimates.", "Semua yang bisa dicapai tamu dengan berjalan kaki, dikelompokkan sesuai kebutuhan Anda. Menit mengikuti jalan dan merupakan perkiraan."),
  all: t("All", "Semua"),
  walkHere: t("Walk here", "Jalan ke sini"),
  walkMosque: t("Walk to the mosque", "Jalan ke masjid"),
  nearest: t("Nearest", "Terdekat"),
  perPerson: t("SAR per person", "SAR per orang"),
  radius: t("1 km", "1 km"),
  saidOpen: (stay: string, mosques: number, tables: number) =>
    t(`Around ${stay}: ${mosques} mosques and ${tables} places to eat within reach.`, `Di sekitar ${stay}: ${mosques} masjid dan ${tables} tempat makan dalam jangkauan.`),
  more: (n: number) => t(`${n} more`, `${n} lainnya`),
  less: t("Fewer", "Lebih sedikit"),
};
