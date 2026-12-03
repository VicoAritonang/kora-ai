import { describe, expect, it } from "vitest";
import { MEDIA } from "@/features/lite/pack";
import { PLACES, cityOfDay, stopsOf } from "@/features/trip/stage/places";
import { captions } from "@/features/trip/stage/model";

describe("journey film", () => {
  it("every place has a real picture", () => {
    const ids = new Set(MEDIA.keys());
    for (const p of PLACES) expect(ids.has(p.pic), p.pic).toBe(true);
    for (const id of ["clock", "clock-marwa", "mak-night", "haram-minarets", "kaaba-tower", "haram-gate", "med-umbrellas", "med-piazza", "med-dusk", "med-arcade"]) expect(ids.has(id), id).toBe(true);
  });
  it("draws a day where it happens", () => {
    const d = { day_index: 7, title: "Ziarah Madinah", area: "Madinah", activities: ["Salat Subuh di Masjid Nabawi", "Ziarah ke Masjid Quba", "Jabal Uhud dan makam syuhada"] };
    expect(cityOfDay(d)).toBe("MED");
    expect(stopsOf(d).map((s) => s.place.id)).toEqual(["nabawi", "quba", "uhud"]);
    expect(stopsOf({ day_index: 0, title: "Tiba", area: "Makkah", activities: ["Istirahat di hotel"] }).map((s) => s.place.id)).toEqual(["haram"]);
  });
  it("reads Rihla's subtitles", () => {
    const c = captions("[summary] Cocok.\n\n[flights] Saudia langsung.\n\n[stays] Dekat.\n\nTanpa tag.");
    expect(c).toEqual({ summary: "Cocok.", flights: "Saudia langsung.", stays: "Dekat." });
    expect(captions("Surat lama.\n\nParagraf dua.").summary).toBe("Surat lama.");
  });
});
