import { describe, expect, it } from "vitest";
import type { Country } from "../countries.ts";
import { checkPublishable, checkRegistry } from "./check.ts";
import { parseEligibility } from "./schema.ts";

const entry = (reason: string, sentence: string) => ({
  reason,
  sentence,
  source: "UN Comtrade",
  queryUrl: "https://comtradeapi.un.org/x",
  yearChecked: 2024,
  checkedAt: "2027-01-02",
});

const file = parseEligibility({
  checkedAt: "2027-01-02",
  oldestYear: 2024,
  eligible: ["DEU", "FRA"],
  partial: {},
  withheld: {
    RUS: entry("trade-not-reported", "Pas de chiffres après 2021."),
    VNM: entry("trade-too-old", "Derniers chiffres : 2023."),
  },
});
const map = ["DEU", "FRA", "RUS", "VNM"];
const published = (iso3: string): Country => ({ iso3, wave: 1 });
const retained = (iso3: string, reason: string): Country =>
  ({ iso3, status: "withheld", reason }) as Country;

describe("checkRegistry", () => {
  it("accepte un registre cohérent", () => {
    const countries = [published("FRA"), retained("RUS", "trade-not-reported")];
    expect(checkRegistry(countries, file, map)).toEqual([]);
  });

  it("un pays publié non éligible : l'erreur nomme data/countries.json et la raison", () => {
    const errors = checkRegistry([published("RUS")], file, map).join("\n");
    expect(errors).toMatch(/RUS/);
    expect(errors).toContain("Pas de chiffres après 2021.");
    expect(errors).toContain("data/countries.json");
  });

  it("un pays publié absent du fichier d'éligibilité demande de le relancer", () => {
    const errors = checkRegistry([published("ITA")], file, [
      ...map,
      "ITA",
    ]).join("\n");
    expect(errors).toMatch(/ITA.*mise run eligibility/);
  });

  it("une raison devenue fausse est une erreur", () => {
    const errors = checkRegistry(
      [retained("RUS", "trade-too-old")],
      file,
      map,
    ).join("\n");
    expect(errors).toMatch(/RUS.*trade-too-old.*trade-not-reported/);
  });

  it("un pays retenu à la main mais éligible est une erreur", () => {
    const errors = checkRegistry(
      [retained("FRA", "trade-too-old")],
      file,
      map,
    ).join("\n");
    expect(errors).toMatch(/FRA.*éligible/);
  });

  it("chaque pays de la carte est classé, et rien d'autre", () => {
    const errors = checkRegistry([], file, ["DEU", "FRA", "RUS", "ZZZ"]);
    expect(errors.join("\n")).toMatch(/ZZZ.*absent de data\/eligibility.json/);
    expect(errors.join("\n")).toMatch(/VNM.*absent de la carte/);
  });
});

describe("checkPublishable", () => {
  it("nomme les pays à passer en withheld", () => {
    const errors = checkPublishable(["FRA", "RUS", "VNM"], file);
    expect(errors).toHaveLength(2);
    expect(errors.join("\n")).toMatch(/RUS.*withheld/);
  });
});
