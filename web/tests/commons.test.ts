import { describe, expect, it } from "vitest";
import { commonsUrl, mergeAnswers, parseCommons, plain, resized } from "../src/features/explore/commons";

const page = (id: number, title: string, dist: number, ii: Record<string, unknown> = {}) => ({
  pageid: id,
  title: `File:${title}`,
  coordinates: [{ dist }],
  imageinfo: [
    {
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/480px-${id}.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
      mime: "image/jpeg",
      width: 4000,
      height: 3000,
      extmetadata: { Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:X">Ahmad &amp; Co</a>' }, LicenseShortName: { value: "CC BY-SA 4.0" } },
      ...ii,
    },
  ],
});

describe("commons", () => {
  it("asks for photos around the point, with distance and licence", () => {
    const u = new URL(commonsUrl(24.4684, 39.6112, 500));
    expect(u.searchParams.get("ggscoord")).toBe("24.468400|39.611200");
    expect(u.searchParams.get("codistancefrompoint")).toBe("24.468400|39.611200");
    expect(u.searchParams.get("ggsradius")).toBe("500");
    expect(u.searchParams.get("origin")).toBe("*");
  });

  it("keeps photographs only, nearest first, with credits", () => {
    const json = {
      query: {
        pages: [
          page(1, "Masjid Quba 3.jpg", 40),
          page(2, "Masjid Quba 1.jpg", 12),
          page(3, "Quba map.jpg", 5),
          page(4, "Drawing of Quba.png", 6, { mime: "image/png" }),
          page(5, "Tiny.jpg", 7, { width: 320, height: 200 }),
          { pageid: 6, title: "File:Broken.jpg" },
        ],
      },
    };
    const out = parseCommons(json);
    expect(out.map((p) => p.id)).toEqual([2, 1]);
    expect(out[0]).toMatchObject({ title: "Masjid Quba 1", author: "Ahmad & Co", license: "CC BY-SA 4.0", distM: 12 });
    expect(out[0]!.large).toContain("/1280px-2.jpg");
  });

  it("asks Commons for a larger thumbnail in both URL styles", () => {
    expect(resized("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/480px-X.jpg", 1280)).toBe("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg");
    expect(resized("https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/X.jpg/330px-thumbnail.jpg?utm_source=commons.wikimedia.org", 960)).toBe(
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/X.jpg/960px-thumbnail.jpg",
    );
  });

  it("folds a continued answer (image info sent in parts) into one", () => {
    const first = { continue: { iicontinue: "x" }, query: { pages: [page(1, "A.jpg", 10), { pageid: 2, title: "File:B.jpg", coordinates: [{ dist: 20 }] }] } };
    const rest = { query: { pages: [{ pageid: 1, title: "File:A.jpg" }, page(2, "B.jpg", 20)] } };
    expect(parseCommons(first).map((p) => p.id)).toEqual([1]);
    expect(parseCommons(mergeAnswers([first, rest] as never)).map((p) => p.id)).toEqual([1, 2]);
  });

  it("survives an empty or odd answer", () => {
    expect(parseCommons({})).toEqual([]);
    expect(parseCommons(null)).toEqual([]);
    expect(plain("<span>A&#39;b</span>  c")).toBe("A'b c");
  });
});
