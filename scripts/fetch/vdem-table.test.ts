import { describe, expect, it } from "vitest";
import { PAGE_TEXT } from "./vdem-fixtures.ts";
import { parseRegimeTable } from "./vdem-table.ts";

const cellOf = (rows: ReturnType<typeof parseRegimeTable>, name: string) =>
  rows.find((r) => r.name === name)?.cell;

describe("parseRegimeTable (page 15 enregistrée)", () => {
  const rows = parseRegimeTable(PAGE_TEXT);

  it("lit les 179 lignes des 4 colonnes", () => {
    expect(rows).toHaveLength(179);
    const perColumn = [0, 1, 2, 3].map(
      (c) => rows.filter((r) => r.column === c).length,
    );
    expect(perColumn).toEqual([31, 56, 57, 35]);
  });

  it("retrouve les 10 cellules des pays de la première version", () => {
    const expected = {
      Brazil: "ED+",
      Switzerland: "LD",
      China: "CA",
      France: "LD-",
      India: "EA",
      Japan: "LD",
      Morocco: "CA",
      "Saudi Arabia": "CA",
      USA: "ED+",
      "South Africa": "ED",
    };
    for (const [name, cell] of Object.entries(expected))
      expect(cellOf(rows, name), name).toBe(cell);
  });

  it("garde les noms tels qu'imprimés, sans les flèches de la colonne « ERT »", () => {
    expect(rows.map((r) => r.name)).toContain("Nicaraqua");
    expect(rows.map((r) => r.name)).toContain("Palestine/Gaza");
    expect(rows.map((r) => r.name)).toContain("Trinidad and Tobago");
    expect(rows.every((r) => !/[\uE000-\uF8FF]/.test(r.name))).toBe(true);
  });

  it("ignore la légende et le texte d'introduction", () => {
    expect(rows.map((r) => r.name)).not.toContain("Liberal Democracy");
  });
});

describe("parseRegimeTable : refus", () => {
  it("refuse une page sans l'en-tête du tableau", () => {
    expect(() => parseRegimeTable("TABLE 1\nBrazil   ED+\n")).toThrow(
      /en-tête/,
    );
  });

  it("refuse une classe placée dans la mauvaise colonne, en nommant la ligne", () => {
    const moved = PAGE_TEXT.replace(/Brazil( +)ED\+/, "Brazil$1EA+");
    expect(() => parseRegimeTable(moved)).toThrow(/Brazil.*EA\+.*colonne/);
  });

  it("refuse un tableau qui compte moins de 170 lignes (extraction décalée)", () => {
    const lines = PAGE_TEXT.split("\n");
    const truncated = lines.slice(0, lines.length - 40).join("\n");
    expect(() => parseRegimeTable(truncated)).toThrow(/170/);
  });
});
