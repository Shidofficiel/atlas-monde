import { describe, expect, it } from "vitest";
import { validProfile, withPath } from "./fixtures.ts";
import { countryProfile } from "./profile.ts";

describe("countryProfile", () => {
  it("parse une fiche valide", () => {
    expect(countryProfile.safeParse(validProfile()).success).toBe(true);
  });

  it.each([
    ["economy.gdp.unit", "EUR"],
    ["economy.gdp.value", -1],
    ["economy.gdp.refYear", 2024.5],
    ["economy.gdp.retrievedAt", "2026-02-30"],
    ["economy.gdp.retrievedAt", "hier"],
    ["economy.gdp.confidence", "certaine"],
    ["economy.topExports.items", []],
    ["economy.sectorShares.agri.value", 120],
    ["iso3", "fra"],
    ["politics.regime.code", 4],
  ])("refuse %s = %j", (path, value) => {
    expect(
      countryProfile.safeParse(withPath(validProfile(), path, value)).success,
    ).toBe(false);
  });

  it("refuse un recoupement divergent sans note", () => {
    const p = withPath(
      validProfile(),
      "economy.gdp.crossCheck.status",
      "divergent",
    );
    const r = countryProfile.safeParse(p);
    expect(r.success).toBe(false);
  });
});
