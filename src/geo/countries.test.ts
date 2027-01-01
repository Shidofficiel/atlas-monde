import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type Country,
  indexByIso3,
  loadCountries,
  parseCountries,
} from "./countries.ts";

const GEO_PATH = resolve("public/geo/world-50m.topo.json");
const topology: unknown = JSON.parse(readFileSync(GEO_PATH, "utf8"));

const MVP_ISO3 = [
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
];

describe("world-50m topology", () => {
  const countries = parseCountries(topology);

  it("has at least 170 entities", () => {
    expect(countries.length).toBeGreaterThanOrEqual(170);
  });

  it("gives every entity a 3-letter ISO3 and a non-empty French name", () => {
    for (const c of countries) {
      expect(c.iso3).toMatch(/^[A-Z]{3}$/);
      expect(c.nameFr.trim()).not.toBe("");
    }
  });

  it("has unique ISO3 codes", () => {
    const codes = countries.map((c) => c.iso3);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("resolves France to FRA, not -99", () => {
    const fra = indexByIso3(countries).get("FRA");
    expect(fra?.nameFr).toBe("France");
    expect(indexByIso3(countries).has("-99")).toBe(false);
  });

  it("contains the 10 MVP countries", () => {
    const index = indexByIso3(countries);
    for (const iso3 of MVP_ISO3) {
      expect(index.has(iso3), iso3).toBe(true);
    }
  });

  it("keeps only the ISO3 and French name properties", () => {
    for (const c of countries) {
      expect(Object.keys(c.feature.properties).sort()).toEqual([
        "ISO_A3_EH",
        "NAME_FR",
      ]);
    }
  });
});

describe("parseCountries", () => {
  it("rejects a value that is not a topology", () => {
    expect(() => parseCountries({ type: "nope" })).toThrow();
    expect(() => parseCountries(null)).toThrow();
  });

  it("rejects an entity with an invalid ISO3", () => {
    const bad = structuredClone(topology) as {
      objects: Record<
        string,
        { geometries: { properties: { ISO_A3_EH: string } }[] }
      >;
    };
    const first = Object.values(bad.objects)[0]?.geometries[0];
    if (first) first.properties.ISO_A3_EH = "-99";
    expect(() => parseCountries(bad)).toThrow(/ISO3/);
  });
});

describe("indexByIso3", () => {
  it("throws on duplicate codes", () => {
    const [first] = parseCountries(topology);
    expect(first).toBeDefined();
    expect(() => indexByIso3([first, first] as Country[])).toThrow(
      /duplicate/i,
    );
  });
});

describe("loadCountries", () => {
  it("fetches and parses the topology", async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify(topology))) as typeof fetch;
    const countries = await loadCountries(
      "/geo/world-50m.topo.json",
      fakeFetch,
    );
    expect(countries.length).toBeGreaterThanOrEqual(170);
  });

  it("rejects on HTTP error", async () => {
    const fakeFetch = (async () =>
      new Response("", { status: 404 })) as typeof fetch;
    await expect(loadCountries("/x", fakeFetch)).rejects.toThrow(/404/);
  });
});
