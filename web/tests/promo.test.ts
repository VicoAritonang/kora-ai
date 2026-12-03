import { describe, expect, it } from "vitest";
import type { CommonsPhoto } from "../src/features/explore/commons";
import { detectQuality } from "../src/features/explore/engine/quality";
import { FOOD_POOL, HOTEL_POOL } from "../src/features/explore/mediaPool";
import { foodGroup, named, nameWords, promoMedia, stableSlice, walkMinutes } from "../src/features/explore/promo";

const photo = (title: string, n = 0, author = `A${n}`): CommonsPhoto => ({ id: n, title, thumb: `t${n}`, large: `l${n}`, page: `p${n}`, author, license: "CC BY 4.0", distM: n });

describe("names", () => {
  it("keeps the words that identify a place", () => {
    expect(nameWords("Pullman ZamZam Makkah")).toEqual(["pulman"]);
    expect(nameWords("Dar Al-Hijra InterContinental")).toEqual(["hijra", "intercontinental"]);
    expect(nameWords("Al Haram Hotel")).toEqual([]);
    expect(nameWords("Masjid Quba")).toEqual(["quba"]);
  });

  it("only takes Commons photos that name the place, however it is spelled", () => {
    const near = [photo("Zamzam well 2010", 1), photo("Pullman Zamzam Makkah hotel lobby", 2), photo("Dar Al Hijra Inter Continental Madinah", 5), photo("Quba Mosque at dawn", 6)];
    expect(named("Pullman ZamZam Makkah", near).map((p) => p.id)).toEqual([2]);
    expect(named("Dar Al-Hijra InterContinental", near).map((p) => p.id)).toEqual([5]);
    expect(named("Masjid Quba", near).map((p) => p.id)).toEqual([6]);
    expect(named("Al Haram Hotel", near)).toEqual([]);
  });
});

describe("spotlight pictures", () => {
  const near = [photo("Pullman Zamzam Makkah 2019", 4), photo("Street near the Haram", 7), photo("Abraj Al Bait clock tower at dusk", 9)];

  it("hotel: supplier, then its own Commons photos, then labelled rooms and lobbies", () => {
    expect(promoMedia({ kind: "hotel", id: "h1", name: "Pullman ZamZam Makkah", city: "MAK", images: ["https://cdn/x.jpg", "https://cdn/y.jpg"] }, near).map((m) => m.source)).toEqual(["supplier", "supplier"]);
    const mixed = promoMedia({ kind: "hotel", id: "h1", name: "Pullman ZamZam Makkah", city: "MAK" }, near);
    expect(mixed[0]).toMatchObject({ source: "commons", src: "l4" });
    expect(mixed.length).toBe(4);
    expect(mixed.slice(1).every((m) => m.source === "illustration" && m.author)).toBe(true);
    // Never a random photo of the area as if it were the hotel.
    expect(promoMedia({ kind: "hotel", id: "h2", name: "Al Haram Hotel", city: "MAK" }, near).every((m) => m.source === "illustration")).toBe(true);
  });

  it("food: dishes of the right kind, each named", () => {
    const m = promoMedia({ kind: "food", id: "r1", name: "Mandi Al Yemen", city: "MED", poiKind: "restaurant", cuisine: ["yemeni"] }, []);
    expect(m.length).toBe(4);
    expect(m.every((x) => x.source === "illustration" && x.dish && FOOD_POOL.find((f) => f.src === x.src)?.group === "arab")).toBe(true);
  });

  it("food: the dish the place serves comes first", () => {
    const m = promoMedia({ kind: "food", id: "f1", name: "Albaik", city: "MED", poiKind: "fast_food", foodText: "Broasted chicken, shrimp and fish fillet meals" }, []);
    expect(m[0]!.dish?.en).toBe("Fried chicken");
  });

  it("landmark: real photos around it, renders when Commons has too little", () => {
    const m = promoMedia({ kind: "landmark", id: "clock-tower", name: "Abraj Al-Bait Clock Tower", city: "MAK" }, near);
    expect(m.map((x) => x.source)).toEqual(["commons", "nearby", "nearby"]);
    expect(promoMedia({ kind: "landmark", id: "uhud", name: "Mount Uhud", city: "MED" }, []).map((x) => x.src)).toEqual(["/media/uhud-dusk.webp"]);
    expect(promoMedia({ kind: "place", id: "p", name: "Park", city: "MED" }, null)[0]!.source).toBe("render");
  });
});

describe("variety", () => {
  it("takes at most two photos of the surroundings per photographer", () => {
    const series = [1, 2, 3, 4].map((n) => photo(`Street ${n}`, n, "same")).concat(photo("Other", 9, "other"));
    expect(promoMedia({ kind: "place", id: "p", name: "Park", city: "MED" }, series).map((m) => m.author)).toEqual(["same", "same", "other"]);
  });
});

describe("helpers", () => {
  it("picks food by kind of place and cuisine", () => {
    expect(foodGroup("cafe")).toBe("coffee");
    expect(foodGroup("restaurant", ["pakistani"])).toBe("asian");
    expect(foodGroup("fast_food")).toBe("chicken");
    expect(foodGroup("restaurant", ["broast"])).toBe("chicken");
    expect(foodGroup("restaurant", ["turkish"])).toBe("arab");
    expect(foodGroup("restaurant")).toBe("arab");
  });

  it("gives the same place the same, different stand-ins", () => {
    const a = stableSlice(HOTEL_POOL, "osm-w1", 4).map((p) => p.src);
    expect(stableSlice(HOTEL_POOL, "osm-w1", 4).map((p) => p.src)).toEqual(a);
    expect(new Set(a).size).toBe(4);
  });

  it("counts walking minutes like the API (4.5 km/h, rounded up)", () => {
    expect(walkMinutes(330)).toBe(5);
    expect(walkMinutes(10)).toBe(1);
  });
});

describe("graphics quality", () => {
  it("uses full drawing on a discrete card and lite on a laptop chip", () => {
    expect(detectQuality("ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)", false)).toBe("full");
    expect(detectQuality("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU Direct3D11)", false)).toBe("full");
    expect(detectQuality("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)", false)).toBe("lite");
    expect(detectQuality("ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)", false)).toBe("lite");
    expect(detectQuality("Apple M2", false)).toBe("lite");
    expect(detectQuality("", false)).toBe("lite");
    expect(detectQuality("NVIDIA GeForce RTX 4090", true)).toBe("lite");
  });
});
