import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildProfile } from "../build-profiles.ts";
import { compareSources, isWithheld } from "./cross-check.ts";
import type { EditorialNotes } from "./shared.ts";
import { ASOF, clone, present, raw } from "./test-support.ts";

const noNotes: EditorialNotes = {
  crosscheck: {},
  acknowledged: {},
  excludedAreas: {},
};

/** Synthetic values: 100 against `other`, so the gap is `other - 100` %. */
const compareRaw = (other: number, notes: EditorialNotes = noNotes) =>
  compareSources(
    "XXX",
    "gdp",
    { sourceId: "worldbank", queryUrl: "https://a.example/wb", value: 100 },
    { sourceId: "imf", queryUrl: "https://a.example/imf", value: other },
    2025,
    notes,
  );

/** The cross-check of a gap that is published: a withheld one fails the test. */
const compareWith = (other: number, notes: EditorialNotes = noNotes) => {
  const result = compareRaw(other, notes);
  if (isWithheld(result)) throw new Error("écart non publié");
  return result;
};

describe("note d'écart par gabarit", () => {
  it("ZAF.gdp sans note humaine : le gabarit exact, avec les vrais chiffres", () => {
    const r = clone(raw("ZAF"));
    r.notes = { ...r.notes, crosscheck: {} };
    const { gdp } = buildProfile(r, ASOF).economy;
    const queries = `${gdp.queryUrl} ; ${gdp.crossCheck?.queryUrl}`;
    expect(gdp.crossCheck?.note?.replaceAll("\u00a0", " ")).toBe(
      `Écart mesuré de 5,01 % en 2025 (tolérance 5 %) : 449,66 milliards de dollars US selon la Banque mondiale (PIB), 427,14 milliards de dollars US selon le FMI (PIB). Requêtes : ${queries}. La cause de l'écart n'est pas établie. La valeur affichée est celle de la Banque mondiale.`,
    );
    expect(gdp.confidence).toBe("faible");
  });

  it("la note humaine passe avant le gabarit : les 4 notes du dépôt restent telles quelles", () => {
    const written = JSON.parse(
      readFileSync("data/editorial-notes.json", "utf8"),
    ).crosscheck as Record<string, { note: string }>;
    const { gdp, importsGoods } = buildProfile(raw("ZAF"), ASOF).economy;
    expect(gdp.crossCheck?.note).toBe(written["ZAF.gdp"]?.note);
    expect(present(importsGoods).crossCheck?.note).toBe(
      written["ZAF.importsGoods"]?.note,
    );
    const mar = buildProfile(raw("MAR"), ASOF).economy;
    expect(present(mar.exportsGoods).crossCheck?.note).toBe(
      written["MAR.exportsGoods"]?.note,
    );
    expect(present(mar.importsGoods).crossCheck?.note).toBe(
      written["MAR.importsGoods"]?.note,
    );
  });

  it("le gabarit ne propose jamais de cause", () => {
    const note = compareWith(140).note ?? "";
    expect(note).toContain("La cause de l'écart n'est pas établie.");
    expect(note).not.toMatch(
      /probablement|sans doute|peut-être|dû|parce que|en raison/,
    );
  });

  it("l'écart de 50 % exactement reçoit encore le gabarit", () => {
    const check = compareWith(150);
    expect(check.deltaPct).toBe(50);
    expect(check.status).toBe("divergent");
    expect(check.note).toContain("Écart mesuré de 50 %");
  });

  it("un écart ok n'a pas de note", () => {
    expect(compareWith(102).note).toBeUndefined();
  });
});

describe("écart au-delà de 50 %", () => {
  it("sans relecture humaine : la valeur n'est pas publiée, avec ce qui a été mesuré", () => {
    const result = compareRaw(209);
    expect(isWithheld(result)).toBe(true);
    expect(result).toMatchObject({
      kind: "withheld",
      noteKey: "XXX.gdp",
      deltaPct: 109,
      refYear: 2025,
      primary: { sourceId: "worldbank", value: 100 },
      secondary: { sourceId: "imf", value: 209 },
    });
  });

  it("avec une relecture qui décrit cet écart : publié, confiance faible, gabarit", () => {
    const notes: EditorialNotes = {
      ...noNotes,
      acknowledged: {
        "XXX.gdp": { refYear: 2025, deltaPct: 109, reviewedAt: "2027-01-02" },
      },
    };
    const check = compareWith(209, notes);
    expect(check.status).toBe("divergent");
    expect(check.note).toContain("Écart mesuré de 109 %");
  });

  it("une relecture d'un autre écart : « relire »", () => {
    const notes: EditorialNotes = {
      ...noNotes,
      acknowledged: {
        "XXX.gdp": { refYear: 2025, deltaPct: 80, reviewedAt: "2027-01-02" },
      },
    };
    expect(() => compareWith(209, notes)).toThrow(/relire l'écart/);
  });

  it("une note humaine suffit à publier, quel que soit l'écart", () => {
    const notes: EditorialNotes = {
      ...noNotes,
      crosscheck: {
        "XXX.gdp": { refYear: 2025, deltaPct: 109, note: "Note écrite." },
      },
    };
    expect(compareWith(209, notes).note).toBe("Note écrite.");
  });

  it("une relecture sur un écart sous la limite est refusée", () => {
    const notes: EditorialNotes = {
      ...noNotes,
      acknowledged: {
        "XXX.gdp": { refYear: 2025, deltaPct: 40, reviewedAt: "2027-01-02" },
      },
    };
    expect(() => compareWith(140, notes)).toThrow(/inutile|supprimer/);
  });

  it("une relecture en plus d'une note humaine est refusée", () => {
    const notes: EditorialNotes = {
      ...noNotes,
      crosscheck: {
        "XXX.gdp": { refYear: 2025, deltaPct: 109, note: "Note écrite." },
      },
      acknowledged: {
        "XXX.gdp": { refYear: 2025, deltaPct: 80, reviewedAt: "2027-01-02" },
      },
    };
    expect(() => compareWith(209, notes)).toThrow(/relecture inutile/);
  });
});
