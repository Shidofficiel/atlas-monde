import { describe, expect, it } from "vitest";
import type { Country } from "../geo/countries.ts";
import { createCountryFinder, normalizeText } from "./search-match.ts";

const country = (iso3: string, nameFr: string): Country => ({
  iso3,
  nameFr,
  feature: {
    type: "Feature",
    properties: { ISO_A3_EH: iso3, NAME_FR: nameFr },
    geometry: { type: "Point", coordinates: [0, 0] },
  },
});

const countries = [
  country("DEU", "Allemagne"),
  country("FRA", "France"),
  country("GUF", "Guyane française"),
  country("CIV", "Côte d’Ivoire"),
  country("SWZ", "Eswatini"),
  country("SLV", "Salvador"),
  country("JPN", "Japon"),
];

const names = (results: { nameFr: string }[]): string[] =>
  results.map((result) => result.nameFr);

describe("normalizeText", () => {
  it("retire accents, majuscules et ponctuation", () => {
    expect(normalizeText("  Côte d’Ivoire ")).toBe("cote d ivoire");
    expect(normalizeText("Curaçao")).toBe("curacao");
    expect(normalizeText("Saint-Martin")).toBe("saint martin");
  });
});

describe("createCountryFinder", () => {
  const find = createCountryFinder(countries);

  it("« fra » propose France", () => {
    expect(names(find("fra", null))).toContain("France");
  });

  it("ignore les accents et la casse, des deux côtés", () => {
    expect(names(find("COTE d'ivoire", null))).toEqual(["Côte d’Ivoire"]);
    expect(names(find("guyane francaise", null))).toEqual(["Guyane française"]);
    expect(names(find("côte", null))).toEqual(["Côte d’Ivoire"]);
  });

  it("met les noms qui commencent par la saisie avant les autres", () => {
    expect(names(find("al", null))).toEqual(["Allemagne", "Salvador"]);
  });

  it("met les pays avec fiche en premier et les marque, même s'ils correspondent moins bien", () => {
    const results = find("a", new Set(["JPN", "SLV"]));
    expect(results.map((r) => [r.iso3, r.hasProfile]).slice(0, 2)).toEqual([
      ["JPN", true],
      ["SLV", true],
    ]);
    expect(results.find((r) => r.iso3 === "DEU")?.hasProfile).toBe(false);
  });

  it("ne marque rien tant que la couverture est inconnue", () => {
    expect(find("france", null)[0]?.hasProfile).toBeNull();
  });

  it("saisie vide : les pays avec fiche seulement, aucun sans couverture", () => {
    expect(names(find("", new Set(["JPN", "FRA"])))).toEqual([
      "France",
      "Japon",
    ]);
    expect(find("  ", null)).toEqual([]);
  });

  it("aucun résultat quand rien ne correspond", () => {
    expect(find("zzz", null)).toEqual([]);
  });
});
