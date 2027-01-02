import { describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../panel/testing.ts";
import { loadCoverage } from "./coverage.ts";

const index = {
  generatedAt: "2027-01-02",
  countries: [
    { iso3: "FRA", nameFr: "France" },
    { iso3: "JPN", nameFr: "Japon" },
  ],
};

describe("loadCoverage", () => {
  it("renvoie les ISO3 ayant une fiche, lus au bon chemin", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(index));
    const coverage = await loadCoverage(fetchFn, "/base/");
    expect(coverage).toEqual(new Set(["FRA", "JPN"]));
    expect(fetchFn).toHaveBeenCalledWith("/base/data/countries/index.json");
  });

  it("renvoie null sur 404", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({}, 404));
    expect(await loadCoverage(fetchFn, "/")).toBeNull();
  });

  it("renvoie null quand le réseau échoue", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("offline"));
    expect(await loadCoverage(fetchFn, "/")).toBeNull();
  });

  it("renvoie null quand l'index est illisible", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ countries: 3 }));
    expect(await loadCoverage(fetchFn, "/")).toBeNull();
  });
});
