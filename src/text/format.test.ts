import { describe, expect, it } from "vitest";
import {
  formatApproxMeasure,
  formatExact,
  formatMeasure,
  formatPercent,
  roundToSignificant,
} from "./format.ts";

const flat = (text: string) => text.replace(/\s/g, " ");

describe("formatMeasure", () => {
  it("écrit les grands montants en milliards, jamais en billions (faux ami de l'anglais)", () => {
    expect(flat(formatMeasure(3_379_842_729_586.78, "USD"))).toBe(
      "3 379,84 milliards de dollars US",
    );
    expect(flat(formatMeasure(1_234_000_000_000, "USD"))).toBe(
      "1 234 milliards de dollars US",
    );
  });

  it("accorde le singulier et le pluriel", () => {
    expect(flat(formatMeasure(1_000_000_000, "USD"))).toBe(
      "1 milliard de dollars US",
    );
    expect(flat(formatMeasure(68_000_000, "personnes"))).toBe(
      "68 millions de personnes",
    );
  });
});

describe("roundToSignificant", () => {
  it("garde 3 chiffres significatifs", () => {
    expect(roundToSignificant(3_379_842_729_586)).toBe(3_380_000_000_000);
    expect(roundToSignificant(68_123_456)).toBe(68_100_000);
    expect(roundToSignificant(0)).toBe(0);
  });
});

describe("formatApproxMeasure", () => {
  it("arrondit pour l'œil humain et dit « environ »", () => {
    expect(flat(formatApproxMeasure(3_379_842_729_586.78, "USD"))).toBe(
      "environ 3 380 milliards de dollars US",
    );
    expect(flat(formatApproxMeasure(68_123_456, "personnes"))).toBe(
      "environ 68,1 millions de personnes",
    );
  });

  it("la valeur exacte reste disponible, non arrondie", () => {
    expect(flat(formatExact(3_379_842_729_586.78, "USD"))).toBe(
      "3 379 842 729 586,78 USD",
    );
  });
});

describe("formatPercent", () => {
  it("met l'espace insécable avant le signe", () => {
    expect(formatPercent(12.13)).toBe("12,1\u00a0%");
  });
});
