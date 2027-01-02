import { describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../testing.ts";
import { loadCatalog } from "./coverage.ts";

const rus = {
  iso3: "RUS",
  reason: "trade-not-reported",
  sentence:
    "Pas de chiffres du commerce publiés par l'ONU (UN Comtrade) après 2021.",
  source: "UN Comtrade",
  queryUrl:
    "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=643",
  yearChecked: 2024,
  checkedAt: "2027-01-02",
};
const index = {
  generatedAt: "2027-01-02",
  countries: [
    { iso3: "FRA", nameFr: "France" },
    { iso3: "JPN", nameFr: "Japon" },
  ],
  withheld: [rus],
};

describe("loadCatalog", () => {
  it("renvoie les ISO3 ayant une fiche et les pays retenus, lus au bon chemin", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(index));
    const { coverage, withheld } = await loadCatalog(fetchFn, "/base/");
    expect(coverage).toEqual(new Set(["FRA", "JPN"]));
    expect(withheld.get("RUS")).toEqual(rus);
    expect(fetchFn).toHaveBeenCalledWith("/base/data/countries/index.json");
  });

  it("garde la couverture quand l'index n'a pas de liste de pays retenus", async () => {
    const { countries } = index;
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ countries }));
    const { coverage, withheld } = await loadCatalog(fetchFn, "/");
    expect(coverage).toEqual(new Set(["FRA", "JPN"]));
    expect(withheld.size).toBe(0);
  });

  it("ignore une entrée retenue illisible, sans perdre les autres", async () => {
    const broken = { ...rus, iso3: "VNM", queryUrl: "javascript:alert(1)" };
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({ ...index, withheld: [broken, rus] }));
    const { withheld } = await loadCatalog(fetchFn, "/");
    expect([...withheld.keys()]).toEqual(["RUS"]);
  });

  it.each([
    ["404", () => Promise.resolve(jsonResponse({}, 404))],
    ["réseau en panne", () => Promise.reject(new TypeError("offline"))],
    ["index illisible", () => Promise.resolve(jsonResponse({ countries: 3 }))],
  ])("couverture inconnue (%s)", async (_name, answer) => {
    const { coverage, withheld } = await loadCatalog(vi.fn(answer), "/");
    expect(coverage).toBeNull();
    expect(withheld.size).toBe(0);
  });
});
