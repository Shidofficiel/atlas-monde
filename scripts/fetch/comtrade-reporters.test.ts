import { describe, expect, it } from "vitest";
import { refs } from "./comtrade-fixtures.ts";
import { parseReporters, reporterOf } from "./comtrade-reporters.ts";

describe("reporters de référence (data/ref/comtrade-reporters.json)", () => {
  it("donne le code Comtrade, pas le code M49 : IND 699, FRA 251", async () => {
    const { reporters } = await refs();
    expect(reporterOf(reporters, "IND").code).toBe(699);
    expect(reporterOf(reporters, "FRA").code).toBe(251);
    expect(reporterOf(reporters, "USA").code).toBe(842);
  });

  it("garde la note du déclarant quand elle dit ce qu'il couvre en plus", async () => {
    const { reporters } = await refs();
    expect(reporterOf(reporters, "FRA").note).toBe("France, Monaco");
    expect(reporterOf(reporters, "CHE").note).toBe(
      "Switzerland, Liechtenstein",
    );
    expect(reporterOf(reporters, "BRA").note).toBeUndefined();
  });

  it("ignore une note qui n'est que le nom long du pays (aucun territoire de plus)", async () => {
    const { reporters } = await refs();
    expect(reporterOf(reporters, "KOR").note).toBeUndefined();
    expect(reporterOf(reporters, "USA").note).toMatch(/Puerto Rico/);
  });

  it("un code Comtrade ne désigne qu'un seul pays", async () => {
    const { reporters } = await refs();
    const codes = Object.values(reporters).map((r) => r.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("recoupe le tableau des zones partenaires : même pays pour le même code", async () => {
    const { reporters, countries } = await refs();
    for (const [iso3, { code }] of Object.entries(reporters)) {
      if (countries[String(code)] !== undefined)
        expect(countries[String(code)], `code ${code}`).toBe(iso3);
    }
  });

  it("refuse un ISO3 sans déclarant en le nommant", async () => {
    const { reporters } = await refs();
    expect(() => reporterOf(reporters, "XXX")).toThrow(
      /XXX.*déclarant Comtrade/,
    );
  });

  it("refuse un fichier dont deux pays ont le même code", () => {
    expect(() =>
      parseReporters({
        reporters: {
          AAA: { code: 1, name: "A" },
          BBB: { code: 1, name: "B" },
        },
      }),
    ).toThrow(/code 1/);
  });
});
