import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type CountryProfile,
  countryProfile,
  isAbsent,
} from "../../src/schema/profile.ts";
import { summarizeCountry } from "./summary.ts";

const load = (iso3: string): CountryProfile =>
  countryProfile.parse(
    JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
  );
/** The text with plain spaces: the formats use no-break spaces. */
const text = (lines: string[]) =>
  lines.join("\n").replace(/[\u00a0\u202f]/g, " ");

describe("summarizeCountry", () => {
  it("gives the key values with year and confidence, and the divergent measures with their gap", () => {
    const lines = summarizeCountry(load("ZAF"), 1, []);
    expect(lines[0]).toBe("ZAF Afrique du Sud (vague 1)");
    expect(text(lines)).toContain(
      "PIB 449,66 milliards de dollars US (2025, fiabilité faible)",
    );
    expect(text(lines)).toContain(
      "population 64,75 millions de personnes (2025, fiabilité élevée)",
    );
    expect(text(lines)).toContain(
      "écart PIB : 5,01 % avec imf (tolérance 5 %)",
    );
    expect(text(lines)).toContain(
      "écart imports : 22,17 % avec worldbank (tolérance 10 %)",
    );
    expect(text(lines)).toContain("chef d'État Cyril Ramaphosa");
    expect(text(lines)).not.toContain("À RELIRE");
  });

  it("says when no measure diverges", () => {
    const profile = load("ZAF");
    for (const key of ["gdp", "importsGoods"] as const) {
      const fact = profile.economy[key];
      if (!isAbsent(fact)) delete fact.crossCheck;
    }
    expect(text(summarizeCountry(profile, 1, []))).toContain("écarts : aucun");
  });

  it("lists an absent fact with its reason and last known year", () => {
    const profile = load("ZAF");
    profile.economy.sectorShares = {
      kind: "absent",
      sourceId: "worldbank",
      queryUrl:
        "https://api.worldbank.org/v2/country/ZAF/indicator/NV.AGR.TOTL.ZS",
      humanUrl: "https://data.worldbank.org/indicator/NV.AGR.TOTL.ZS",
      retrievedAt: "2027-01-02",
      reason: "données récentes indisponibles",
      lastYear: 2022,
    };
    expect(text(summarizeCountry(profile, 1, []))).toContain(
      "absent : parts des secteurs (données récentes indisponibles, dernière année connue 2022)",
    );
  });

  it("flags for a human a gap above 50 % that was not published", () => {
    const report = [
      {
        key: "ZAF.importsGoods",
        refYear: 2025,
        deltaPct: 109,
        tolerancePct: 10,
        primary: {
          sourceId: "comtrade",
          queryUrl: "https://example.org/a",
          value: 1,
        },
        secondary: {
          sourceId: "worldbank",
          queryUrl: "https://example.org/b",
          value: 2,
        },
        toAcknowledge: { refYear: 2025, deltaPct: 109 },
      },
    ];
    expect(text(summarizeCountry(load("ZAF"), 1, report))).toContain(
      "À RELIRE : ZAF.importsGoods : écart de 109 %",
    );
    expect(text(summarizeCountry(load("FRA"), 1, report))).not.toContain(
      "À RELIRE",
    );
  });

  it("flags several leaders and a bare identifier as suspicious", () => {
    const profile = load("FRA");
    profile.politics.headOfState.value = "A ; B";
    profile.politics.headOfGovernment.value = "Q42";
    const out = text(summarizeCountry(profile, 1, []));
    expect(out).toContain("À RELIRE : chef d'État : « A ; B » (Wikidata)");
    expect(out).toContain(
      "À RELIRE : chef du gouvernement : « Q42 » (Wikidata)",
    );
  });
});
