import { describe, expect, it } from "vitest";
import { decide, type Evidence } from "./decide.ts";

const evidence = (over: Partial<Evidence> = {}): Evidence => ({
  checkedAt: "2027-01-02",
  oldestYear: 2024,
  tradeSearch: { from: 2019, to: 2026 },
  reporters: {
    FRA: { code: 251, name: "France" },
    RUS: { code: 643, name: "Russian Federation" },
    VNM: { code: 704, name: "Viet Nam" },
    CAN: { code: 124, name: "Canada" },
  },
  tradeLastYear: new Map([
    ["FRA", 2025],
    ["RUS", 2021],
    ["VNM", 2023],
    ["CAN", 2025],
  ]),
  gdpYear: new Map([
    ["FRA", 2025],
    ["RUS", 2025],
    ["VNM", 2025],
    ["CAN", 2025],
    ["CUB", 2020],
  ]),
  populationYear: new Map([
    ["FRA", 2025],
    ["RUS", 2025],
    ["VNM", 2025],
    ["CAN", 2025],
    ["CUB", 2025],
  ]),
  sectorsYear: new Map([
    ["FRA", 2025],
    ["RUS", 2025],
    ["VNM", 2025],
    ["CAN", 2022],
  ]),
  vdem: {
    iso3s: new Set(["FRA", "RUS", "VNM", "CAN", "CUB"]),
    year: 2025,
    url: "https://www.v-dem.net/report.pdf",
  },
  ...over,
});

const withheld = (iso3: string, e = evidence()) => {
  const verdict = decide(iso3, e);
  if (verdict.status !== "withheld") throw new Error(`${iso3} est éligible`);
  return verdict.entry;
};

describe("decide", () => {
  it("accepte un pays dont toutes les données récentes sont là", () => {
    expect(decide("FRA", evidence())).toEqual({ status: "eligible" });
  });

  it("RUS : dernier commerce en 2021, aucun chiffre depuis (trade-not-reported)", () => {
    const entry = withheld("RUS");
    expect(entry).toMatchObject({
      reason: "trade-not-reported",
      source: "UN Comtrade",
      yearChecked: 2024,
      checkedAt: "2027-01-02",
    });
    expect(entry.sentence).toContain("après 2021");
    expect(entry.queryUrl).toContain("reporterCode=643");
    expect(entry.queryUrl).toContain("period=2024");
  });

  it("VNM : dernier commerce en 2023, juste avant la fenêtre (trade-too-old)", () => {
    const entry = withheld("VNM");
    expect(entry.reason).toBe("trade-too-old");
    expect(entry.sentence).toContain("2023");
    expect(entry.sentence).toContain("2024");
  });

  it("dernier commerce en 2022 : deux ans avant la fenêtre, donc trade-not-reported", () => {
    const e = evidence({ tradeLastYear: new Map([["RUS", 2022]]) });
    const entry = withheld("RUS", e);
    expect(entry.reason).toBe("trade-not-reported");
    expect(entry.sentence).toContain("après 2022");
  });

  it("aucun chiffre sur toute la recherche : dit les années cherchées", () => {
    const e = evidence({ tradeLastYear: new Map() });
    expect(withheld("RUS", e).sentence).toContain("de 2019 à 2026");
  });

  it("sans déclarant Comtrade : trade-not-reported, source = liste des déclarants", () => {
    const e = evidence();
    for (const years of [e.gdpYear, e.populationYear, e.sectorsYear])
      (years as Map<string, number>).set("ZZZ", 2025);
    (e.vdem.iso3s as Set<string>).add("ZZZ");
    const entry = withheld("ZZZ", e);
    expect(entry.reason).toBe("trade-not-reported");
    expect(entry.queryUrl).toMatch(/Reporters\.json$/);
  });

  it("TWN : absente de la Banque mondiale (no-worldbank), même sans V-Dem ni commerce", () => {
    const entry = withheld("TWN");
    expect(entry.reason).toBe("no-worldbank");
    expect(entry.source).toBe("Banque mondiale");
    expect(entry.sentence).toContain("aucun chiffre pour ce pays depuis 2019");
    expect(entry.queryUrl).toContain("/country/TWN/indicator/NY.GDP.MKTP.CD");
  });

  it("un PIB trop ancien est no-worldbank et dit la dernière année", () => {
    const e = evidence({
      reporters: { ...evidence().reporters, CUB: { code: 192, name: "Cuba" } },
      tradeLastYear: new Map([["CUB", 2025]]),
    });
    const entry = withheld("CUB", e);
    expect(entry.reason).toBe("no-worldbank");
    expect(entry.sentence).toContain("PIB (dernier : 2020)");
    expect(entry.sentence).not.toContain("population");
  });

  it("pas de ligne V-Dem : no-vdem, avec l'année du rapport", () => {
    const e = evidence({
      vdem: { iso3s: new Set(["RUS"]), year: 2025, url: "https://v-dem.net/r" },
    });
    const entry = withheld("FRA", e);
    expect(entry).toMatchObject({
      reason: "no-vdem",
      source: "V-Dem",
      yearChecked: 2025,
      queryUrl: "https://v-dem.net/r",
    });
  });

  it("parts des secteurs trop anciennes : éligible, marqué partiel avec la dernière année", () => {
    expect(decide("CAN", evidence())).toEqual({
      status: "eligible",
      partial: { reason: "sectors-too-old", lastYear: 2022 },
    });
  });

  it("parts des secteurs introuvables : partiel, dernière année inconnue", () => {
    const e = evidence({ sectorsYear: new Map() });
    expect(decide("CAN", e)).toEqual({
      status: "eligible",
      partial: { reason: "sectors-too-old", lastYear: null },
    });
  });

  it("la Banque mondiale passe avant V-Dem et le commerce", () => {
    const e = evidence({
      gdpYear: new Map(),
      vdem: { iso3s: new Set(), year: 2025, url: "https://v-dem.net/r" },
    });
    expect(withheld("RUS", e).reason).toBe("no-worldbank");
  });
});
