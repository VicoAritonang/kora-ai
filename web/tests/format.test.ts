import { afterEach, describe, expect, it } from "vitest";
import { money, rupiah, setDisplay } from "../src/lib/format";

// The rupiah tests pin the display to IDR (the Japan market); the default
// build is the Saudi market, which shows IDR amounts in US dollars.
const IDR = { currency: "IDR", idr_per_unit: 1 };
const USD = { currency: "USD", idr_per_unit: 16400 };

describe("format", () => {
  afterEach(() => setDisplay(USD));
  it("formats rupiah without decimals", () => {
    setDisplay(IDR);
    expect(rupiah(17850000).replace(/\s/g, " ")).toMatch(/^Rp\s?17\.850\.000$/);
  });
  it("formats yen and dollars from minor units", () => {
    expect(money({ amount: 1200, currency: "JPY" })).toContain("1.200");
    expect(money({ amount: 150000, currency: "USD" })).toContain("1.500");
  });
  it("handles missing values", () => {
    expect(money(null)).toBe("—");
  });
});

describe("format in English", () => {
  afterEach(() => setDisplay(USD));
  it("follows the UI locale", async () => {
    const { setFormatLocale } = await import("../src/lib/format");
    setFormatLocale("en-US");
    try {
      setDisplay(IDR);
      expect(rupiah(17850000).replace(/\s/g, " ")).toMatch(/^Rp\s?17,850,000$/);
      expect(money({ amount: 1200, currency: "JPY" })).toBe("¥1,200");
    } finally {
      setFormatLocale("id-ID");
    }
  });
});

describe("display currency", () => {
  afterEach(() => setDisplay(USD));
  it("shows IDR amounts in dollars at the fixed rate, like the narrator", async () => {
    const { setFormatLocale } = await import("../src/lib/format");
    setFormatLocale("en-US");
    try {
      setDisplay(USD);
      // 49,200,000 / 16,400 = 3,000 exactly; half-up rounding otherwise.
      expect(rupiah(49_200_000)).toBe("$3,000");
      expect(rupiah(16_400 * 1250 + 8_200)).toBe("$1,251");
      // Amounts in other currencies are left as they are.
      expect(money({ amount: 123450, currency: "SAR" })).toContain("1,234.5");
    } finally {
      setFormatLocale("id-ID");
    }
  });
});
