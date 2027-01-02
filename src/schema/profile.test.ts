import { describe, expect, it } from "vitest";
import { absentFact, validProfile, withPath } from "./fixtures.ts";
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

  it("exige la version 2 du format", () => {
    for (const version of [undefined, 1, 3]) {
      const profile = withPath(validProfile(), "schemaVersion", version);
      expect(countryProfile.safeParse(profile).success).toBe(false);
    }
  });
});

describe("faits absents", () => {
  const parses = (path: string, fact: unknown) =>
    countryProfile.safeParse(withPath(validProfile(), path, fact)).success;

  it.each([
    "economy.sectorShares",
    "economy.exportsGoods",
    "economy.importsGoods",
    "economy.topExports",
    "economy.topImports",
    "economy.exportPartners",
    "economy.importPartners",
  ])("accepte un fait absent à la place de %s", (path) => {
    expect(parses(path, absentFact())).toBe(true);
  });

  it.each([
    "economy.gdp",
    "economy.population",
    "politics.regime",
    "politics.headOfState",
  ])("refuse un fait absent à la place de %s", (path) => {
    expect(parses(path, absentFact())).toBe(false);
  });

  it.each([
    ["reason", undefined],
    ["reason", "  "],
    ["reason", "les sources se contredisent."],
    ["sourceId", undefined],
    ["queryUrl", undefined],
    ["queryUrl", "http://example.org/api"],
    ["humanUrl", undefined],
    ["retrievedAt", undefined],
    ["retrievedAt", "2026-02-30"],
    ["lastYear", 2022.5],
  ])("refuse un fait absent dont %s vaut %j", (key, value) => {
    const fact = { ...absentFact(), [key]: value };
    expect(parses("economy.sectorShares", fact)).toBe(false);
  });

  it("la dernière année connue est facultative", () => {
    const { lastYear: _omitted, ...withoutYear } = absentFact();
    expect(parses("economy.sectorShares", withoutYear)).toBe(true);
  });
});
