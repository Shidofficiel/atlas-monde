import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkAgainstMap,
  loadCountries,
  parseCountries,
  publishedIso3,
  serializeCountries,
  without,
  withPublished,
} from "./countries.ts";

const parse = (countries: unknown[]) => parseCountries({ countries });

describe("data/countries.json", () => {
  it("liste les 40 pays de la vague 1, tous publiés, dont les 10 du MVP", () => {
    const published = publishedIso3(loadCountries("."));
    expect(published).toHaveLength(40);
    expect(published.slice(0, 10)).toEqual([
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

describe("serializeCountries", () => {
  it("writes the committed registry byte for byte", () => {
    expect(serializeCountries(loadCountries("."))).toBe(
      readFileSync("data/countries.json", "utf8"),
    );
  });

  it("writes a withheld country on one line", () => {
    const line = serializeCountries([
      { iso3: "AFG", status: "withheld", reason: "trade-not-reported" },
    ]);
    expect(line).toContain(
      '{ "iso3": "AFG", "status": "withheld", "reason": "trade-not-reported" }',
    );
  });
});

describe("withPublished", () => {
  const registry = parse([
    { iso3: "FRA", wave: 1 },
    { iso3: "VNM", status: "withheld", reason: "trade-too-old" },
  ]);

  it("appends a new country and keeps the others as they are", () => {
    expect(withPublished(registry, ["DEU"], 2)).toEqual([
      ...registry,
      { iso3: "DEU", wave: 2 },
    ]);
  });

  it("publishes a withheld country in place", () => {
    expect(withPublished(registry, ["VNM"], 2)).toEqual([
      { iso3: "FRA", wave: 1 },
      { iso3: "VNM", wave: 2 },
    ]);
  });

  it("never changes the wave of a published country", () => {
    expect(withPublished(registry, ["FRA"], 2)).toEqual(registry);
  });
});

describe("without", () => {
  it("drops the countries named", () => {
    expect(
      publishedIso3(without(loadCountries("."), ["FRA", "MAR"])),
    ).toHaveLength(38);
  });
});
