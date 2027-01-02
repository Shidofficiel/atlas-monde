import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  alignImf,
  fetchImfCountry,
  IMF_METADATA_URL,
  imfQueryUrl,
  parseImf,
  parseImfMetadata,
  refreshImf,
  vintageYear,
} from "./imf.ts";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", name), "utf8"));
const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const okFetch = async (input: string | URL | Request) => {
  const url = String(input);
  if (url === IMF_METADATA_URL) return json(fixture("imf-indicators.json"));
  return url.includes("/NGDPD/")
    ? json(fixture("imf-ngdpd.json"))
    : json(fixture("imf-lp.json"));
};
const meta = parseImfMetadata(fixture("imf-indicators.json"));

describe("imfQueryUrl", () => {
  it("construit la requête exacte, en https", () => {
    expect(imfQueryUrl("NGDPD", "FRA")).toBe(
      "https://www.imf.org/external/datamapper/api/v1/NGDPD/FRA",
    );
  });
});

describe("parseImf", () => {
  it("extrait la série du pays demandé, triée par année décroissante", () => {
    const obs = parseImf(fixture("imf-ngdpd.json"), {
      iso3: "FRA",
      indicatorId: "NGDPD",
    });
    expect(obs[0]).toEqual({ year: 2031, value: 4069.413 });
    expect(obs.find((o) => o.year === 2025)?.value).toBe(3382.595);
  });

  it("refuse un pays absent de la réponse", () => {
    expect(() =>
      parseImf(fixture("imf-ngdpd.json"), {
        iso3: "JPN",
        indicatorId: "NGDPD",
      }),
    ).toThrow(/JPN/);
  });

  it("refuse un indicateur absent de la réponse", () => {
    expect(() =>
      parseImf(fixture("imf-ngdpd.json"), { iso3: "FRA", indicatorId: "LP" }),
    ).toThrow(/LP/);
  });

  it("refuse une forme inattendue", () => {
    expect(() =>
      parseImf({ nope: true }, { iso3: "FRA", indicatorId: "NGDPD" }),
    ).toThrow();
  });
});

describe("alignImf", () => {
  const gdp = async () =>
    fetchImfCountry(okFetch, "FRA", "2027-01-02", meta, ["gdp"]);

  it("aligne le FMI sur la même refYear et convertit en USD", async () => {
    const snap = await gdp();
    expect(alignImf(snap, "gdp", 2025)).toEqual({
      refYear: 2025,
      value: 3382.595e9,
    });
  });

  it("convertit la population de millions en personnes", async () => {
    const snap = await fetchImfCountry(okFetch, "FRA", "2027-01-02", meta, [
      "population",
    ]);
    expect(alignImf(snap, "population", 2025)).toEqual({
      refYear: 2025,
      value: 68.852e6,
    });
  });

  it("ne remplace jamais une année absente par une autre", async () => {
    const snap = await gdp();
    expect(alignImf(snap, "gdp", 2010)).toBeUndefined();
  });

  it("refuse une projection (année >= année de l'édition du WEO)", async () => {
    const snap = await gdp();
    expect(snap.indicators.gdp?.vintage).toBe(
      "World Economic Outlook (October 2026)",
    );
    expect(alignImf(snap, "gdp", 2025)?.refYear).toBe(2025);
    expect(alignImf(snap, "gdp", 2026)).toBeUndefined();
    expect(alignImf(snap, "gdp", 2027)).toBeUndefined();
    expect(alignImf(snap, "gdp", 2031)).toBeUndefined();
  });

  it("refuse une clé d'indicateur non récupérée", async () => {
    const snap = await gdp();
    expect(alignImf(snap, "population", 2025)).toBeUndefined();
  });
});

describe("parseImfMetadata", () => {
  it("lit l'unité et l'édition du WEO", () => {
    expect(meta.gdp).toEqual({
      unit: "Billions of U.S. dollars",
      vintage: "World Economic Outlook (October 2026)",
    });
    expect(vintageYear(meta.population.vintage)).toBe(2026);
  });

  it("refuse une unité inattendue (le multiplicateur serait faux)", () => {
    const body = structuredClone(fixture("imf-indicators.json")) as {
      indicators: { NGDPD: { unit: string } };
    };
    body.indicators.NGDPD.unit = "Millions of U.S. dollars";
    expect(() => parseImfMetadata(body)).toThrow(/NGDPD/);
  });

  it("refuse une édition illisible", () => {
    expect(() => vintageYear("WEO")).toThrow(/illisible/);
  });
});

describe("fetchImfCountry / refreshImf", () => {
  it("enregistre la requête exacte et la date de récupération", async () => {
    const snap = await fetchImfCountry(okFetch, "FRA", "2027-01-02", meta);
    expect(snap.sourceId).toBe("imf");
    expect(snap.retrievedAt).toBe("2027-01-02");
    expect(snap.indicators.gdp?.queryUrl).toBe(imfQueryUrl("NGDPD", "FRA"));
    expect(snap.indicators.population?.queryUrl).toBe(imfQueryUrl("LP", "FRA"));
  });

  it("lève une exception sur une erreur HTTP", async () => {
    const failing = async () => new Response("boom", { status: 502 });
    await expect(
      fetchImfCountry(failing, "FRA", "2027-01-02", meta),
    ).rejects.toThrow(/HTTP 502/);
  });

  it("n'écrase pas le snapshot existant quand l'API échoue", async () => {
    const dir = mkdtempSync(join(tmpdir(), "imf-"));
    dirs.push(dir);
    const file = join(dir, "FRA.json");
    writeFileSync(file, '{"previous":true}\n');
    const failing = async () => new Response("boom", { status: 500 });
    await expect(
      refreshImf(failing, ["FRA"], "2027-01-02", dir),
    ).rejects.toThrow(/HTTP 500/);
    expect(readFileSync(file, "utf8")).toBe('{"previous":true}\n');
  });

  it("écrit un snapshot par pays", async () => {
    const dir = mkdtempSync(join(tmpdir(), "imf-"));
    dirs.push(dir);
    await refreshImf(okFetch, ["FRA", "CHE"], "2027-01-02", dir);
    const fra = JSON.parse(readFileSync(join(dir, "FRA.json"), "utf8"));
    const che = JSON.parse(readFileSync(join(dir, "CHE.json"), "utf8"));
    expect(fra.iso3).toBe("FRA");
    expect(che.indicators.gdp.observations.length).toBeGreaterThan(0);
  });
});
