// Places to eat near the two mosques, in Niyvaru's shape. Names, positions
// and minutes come from the map (OSM); the price is the estimate the map
// gives for the kind of place (SAR per person); the dish photos are
// stand-ins of the same dish, always labelled as illustrations.
import type { Table, Tx } from "./types";
import { minutesFor } from "./stays";

const t = (en: string, id: string): Tx => ({ en, id });

type Draft = Omit<Table, "walkMin" | "media" | "ref"> & { m: number; osm: string; pics: string[] };
const table = ({ m, osm, pics, ...rest }: Draft): Table => ({
  ...rest,
  walkMin: minutesFor(m),
  media: pics.map((id) => ({ id, truth: id.startsWith("dish-") ? ("illustration" as const) : ("nearby" as const) })),
  ref: { osm },
});

export const TABLES: Table[] = [
  // ------------------------------------------------------------ Makkah --
  table({
    id: "mak-albaik", city: "MAK", name: "Albaik", ar: "البيك", m: 151, osm: "osm-n13545294827", geo: [21.4194, 39.82483],
    dish: t("Broasted chicken and shrimp", "Ayam broast dan udang"), sar: [15, 35],
    line: t("The taste every pilgrim brings home in their stories.", "Rasa yang selalu dibawa pulang dalam cerita para jamaah."),
    pics: ["dish-chicken-01", "dish-chicken-02"],
  }),
  table({
    id: "mak-halwani", city: "MAK", name: "Al-Halwani Restaurant", m: 100, osm: "osm-n6336297456", geo: [21.41993, 39.82449],
    dish: t("Kabsa and mandi", "Kabsah dan nasi mandi"), sar: [25, 60],
    line: t("Rice, lamb and cardamom, two minutes from the gate.", "Nasi, kambing, dan kapulaga, dua menit dari pintu."),
    pics: ["dish-arab-01", "dish-arab-03"],
  }),
  table({
    id: "mak-shorfa", city: "MAK", name: "Al Shorfa Restaurant", m: 147, osm: "osm-n5126521947", geo: [21.41972, 39.82645],
    dish: t("Arabic plates to share", "Hidangan Arab untuk berbagi"), sar: [25, 60],
    line: t("A long table for the family after Isha.", "Meja panjang untuk keluarga selepas Isya."),
    pics: ["dish-arab-09", "dish-arab-05"],
  }),
  table({
    id: "mak-juha", city: "MAK", name: "Cafeteria Juha", m: 131, osm: "osm-n7530037907", geo: [21.41968, 39.82432],
    dish: t("Arabic coffee and dates", "Kopi Arab dan kurma"), sar: [12, 35],
    line: t("A small cup between two prayers.", "Secangkir kecil di antara dua salat."),
    pics: ["dish-coffee-01", "dish-coffee-02"],
  }),
  // ----------------------------------------------------------- Madinah --
  table({
    id: "med-indonesia", city: "MED", name: "Rumah Makan Indonesia", m: 317, osm: "osm-n5126359928", geo: [24.47279, 39.60917],
    dish: t("Indonesian home cooking", "Masakan rumahan Indonesia"), sar: [20, 45],
    line: t("Rice, sambal and a taste of home, five minutes from the courtyard.", "Nasi, sambal, dan rasa rumah, lima menit dari pelataran."),
    pics: ["med-arcade"],
  }),
  table({
    id: "med-abu-khalid", city: "MED", name: "Abu Khalid Restaurant", m: 191, osm: "osm-n6231012444", geo: [24.47168, 39.61212],
    dish: t("Mandi and grilled lamb", "Nasi mandi dan kambing bakar"), sar: [25, 60],
    line: t("Madinah's slow lunch: rice, lamb, and time.", "Makan siang ala Madinah: nasi, kambing, dan waktu yang lapang."),
    pics: ["dish-arab-04", "dish-arab-02"],
  }),
  table({
    id: "med-bukhari", city: "MED", name: "Al Faris Lilrose Al Bukhari", m: 221, osm: "osm-n6231035245", geo: [24.47196, 39.61268],
    dish: t("Bukhari rice and biryani", "Nasi bukhari dan biryani"), sar: [20, 60],
    line: t("Spiced rice the way the city's old kitchens make it.", "Nasi berempah seperti dapur-dapur lama kota ini."),
    pics: ["dish-asian-02", "dish-asian-01"],
  }),
];
