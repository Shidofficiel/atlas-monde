import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadNames } from "../build/io.ts";
import { OWID_2025_CSV, PAGE_TEXT } from "./vdem-fixtures.ts";
import {
  compareWithOwid,
  parseNameAliases,
  parseOwidYear,
  resolveRows,
} from "./vdem-resolve.ts";
import { parseRegimeTable } from "./vdem-table.ts";

const aliasFile: unknown = JSON.parse(
  readFileSync("data/ref/vdem-names.json", "utf8"),
);
const aliases = parseNameAliases(aliasFile);
const tableRows = parseRegimeTable(PAGE_TEXT);
const owid = parseOwidYear(OWID_2025_CSV, 2025);

describe("parseOwidYear", () => {
  it("lit les 179 entités de 2025, avec leur code ISO3 quand il existe", () => {
    expect(owid).toHaveLength(179);
    expect(owid.find((e) => e.entity === "France")).toMatchObject({
      iso3: "FRA",
      code: 3,
    });
    expect(owid.find((e) => e.entity === "Somaliland")?.iso3).toBeNull();
    expect(owid.find((e) => e.entity === "Palestine/Gaza")?.iso3).toBeNull();
  });
});

describe("alias de noms (data/ref/vdem-names.json)", () => {
  it("compte une dizaine d'alias", () => {
    expect(Object.keys(aliases)).toHaveLength(10);
  });

  it("chaque alias est un nom imprimé dans le tableau", () => {
    const printed = new Set(tableRows.map((r) => r.name));
    for (const name of Object.keys(aliases))
      expect(printed.has(name)).toBe(true);
  });

  const registry = loadNames(".");
  it.each(Object.entries(aliases))(
    "« %s » (%s) est un pays de la carte et une entité d'OWID",
    (_name, iso3) => {
      expect(registry[iso3]).toBeDefined();
      expect(owid.some((e) => e.iso3 === iso3)).toBe(true);
    },
  );

  it("refuse un alias qui n'est pas un code ISO3", () => {
    expect(() => parseNameAliases({ USA: "United States" })).toThrow();
  });
});

describe("resolveRows", () => {
  it("donne une entité OWID à chacune des 179 lignes, sans doublon", () => {
    const resolved = resolveRows(tableRows, owid, aliases);
    expect(resolved).toHaveLength(179);
    expect(resolved.find((r) => r.name === "USA")?.iso3).toBe("USA");
    expect(resolved.find((r) => r.name === "Nicaraqua")?.iso3).toBe("NIC");
    expect(resolved.find((r) => r.name === "Somaliland")?.iso3).toBeNull();
  });

  it("refuse un nom inconnu en le nommant", () => {
    const rows = [...tableRows, { name: "Atlantis", cell: "LD", column: 0 }];
    expect(() => resolveRows(rows, owid, aliases)).toThrow(/Atlantis/);
  });

  it("refuse un pays d'OWID que le tableau lu ne contient pas, en le nommant", () => {
    const rows = tableRows.filter((r) => r.name !== "Belgium");
    expect(() => resolveRows(rows, owid, aliases)).toThrow(/Belgium/);
  });

  it("refuse deux lignes qui donnent le même pays", () => {
    const rows = [...tableRows, { name: "France", cell: "LD-", column: 0 }];
    expect(() => resolveRows(rows, owid, aliases)).toThrow(/France.*deux fois/);
  });
});

describe("compareWithOwid", () => {
  const resolved = resolveRows(tableRows, owid, aliases);

  it("mesure 176 concordances sur 179 : UZB, MDG et la Cisjordanie (sans ISO3) diffèrent", () => {
    const { matched, total, mismatches } = compareWithOwid(resolved, owid);
    expect([matched, total]).toEqual([176, 179]);
    expect(mismatches.map((m) => m.name).sort()).toEqual([
      "Madagascar",
      "Palestine/West Bank",
      "Uzbekistan",
    ]);
    expect(mismatches.find((m) => m.iso3 === "UZB")).toEqual({
      name: "Uzbekistan",
      iso3: "UZB",
      cell: "CA+",
      owidLabel: "Electoral autocracy",
    });
  });

  it("refuse une concordance sous 95 % : c'est une extraction décalée", () => {
    const shifted = resolved.map((r) => ({ ...r, cell: "LD" }));
    expect(() => compareWithOwid(shifted, owid)).toThrow(/95 %/);
  });
});
