import { describe, expect, it } from "vitest";
import {
  checkAgainstMap,
  loadCountries,
  parseCountries,
  publishedIso3,
} from "./countries.ts";

const parse = (countries: unknown[]) => parseCountries({ countries });

describe("data/countries.json", () => {
  it("liste les 10 pays du MVP, tous publiés", () => {
    const countries = loadCountries(".");
    expect(publishedIso3(countries)).toEqual([
      "FRA",
      "CHE",
      "USA",
      "BRA",
      "CHN",
      "IND",
      "JPN",
      "SAU",
      "ZAF",
      "MAR",
    ]);
    expect(countries).toHaveLength(10);
  });
});

describe("parseCountries", () => {
  it("accepte un pays publié et un pays retenu avec un code connu", () => {
    const countries = parse([
      { iso3: "DEU", wave: 1 },
      { iso3: "RUS", status: "withheld", reason: "trade-not-reported" },
    ]);
    expect(publishedIso3(countries)).toEqual(["DEU"]);
  });

  it("refuse un ISO3 en double en le nommant", () => {
    expect(() =>
      parse([
        { iso3: "FRA", wave: 1 },
        { iso3: "FRA", wave: 2 },
      ]),
    ).toThrow(/FRA.*en double/);
  });

  it("refuse un ISO3 mal formé", () => {
    expect(() => parse([{ iso3: "fr", wave: 1 }])).toThrow(/ISO3/);
  });

  it("refuse un pays retenu sans code de raison ou avec un code inconnu", () => {
    expect(() => parse([{ iso3: "RUS", status: "withheld" }])).toThrow(
      /RUS|reason/,
    );
    expect(() =>
      parse([{ iso3: "RUS", status: "withheld", reason: "sanctions" }]),
    ).toThrow(/reason/);
  });

  it("refuse un pays publié qui porte une raison, ou une vague invalide", () => {
    expect(() =>
      parse([{ iso3: "DEU", wave: 1, reason: "no-vdem" }]),
    ).toThrow();
    expect(() => parse([{ iso3: "DEU", wave: 0 }])).toThrow();
  });
});

describe("checkAgainstMap", () => {
  const names = { FRA: "France", RUS: "Russie" };

  it("ne dit rien quand chaque pays a un nom sur la carte", () => {
    const countries = parse([
      { iso3: "FRA", wave: 1 },
      { iso3: "RUS", status: "withheld", reason: "trade-not-reported" },
    ]);
    expect(checkAgainstMap(countries, names)).toEqual([]);
  });

  it("refuse un ISO3 sans nom Natural Earth, publié ou retenu", () => {
    const countries = parse([
      { iso3: "XXX", wave: 1 },
      { iso3: "YYY", status: "withheld", reason: "no-vdem" },
    ]);
    const errors = checkAgainstMap(countries, names);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/XXX.*Natural Earth/);
    expect(errors[1]).toMatch(/YYY.*Natural Earth/);
  });
});
