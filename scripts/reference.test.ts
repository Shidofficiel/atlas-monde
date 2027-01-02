import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { vdemPin, vdemTable } from "./fetch/vdem-schema.ts";
import { loadVdemRow, vdemRowFrom } from "./reference.ts";

/** The classes of the 10 countries of the first version, typed by hand from the report. */
const FIRST_TEN = {
  BRA: "ED+",
  CHE: "LD",
  CHN: "CA",
  FRA: "LD-",
  IND: "EA",
  JPN: "LD",
  MAR: "CA",
  SAU: "CA",
  USA: "ED+",
  ZAF: "ED",
};

describe("loadVdemRow (tableau lu dans le PDF)", () => {
  const row = loadVdemRow(".");

  it("retrouve les 10 cellules saisies à la main à l'origine", () => {
    for (const [iso3, cell] of Object.entries(FIRST_TEN))
      expect(row.countries[iso3], iso3).toBe(cell);
  });

  it("garde la page, l'année, la date de lecture et la somme de contrôle du rapport", () => {
    expect(row.source).toMatchObject({
      page: 15,
      year: 2025,
      retrievedAt: "2027-01-02",
      sha256:
        "ac69482da0b1ce321435128cdecf311aba03703c6062f205581a76a2edfadc21",
    });
  });

  it("ne compte que les entités qui ont un code ISO3", () => {
    expect(Object.keys(row.countries)).toHaveLength(174);
  });
});

describe("vdemRowFrom", () => {
  const read = (path: string): unknown =>
    JSON.parse(readFileSync(path, "utf8"));
  const pin = vdemPin.parse(read("data/ref/vdem-report.json"));
  const table = vdemTable.parse(read("data/raw/vdem/table1-2025.json"));

  it("refuse un tableau lu dans un autre PDF que celui du repère", () => {
    const other = { ...pin, sha256: "0".repeat(64) };
    expect(() => vdemRowFrom(other, table)).toThrow(/data:vdem/);
  });
});
