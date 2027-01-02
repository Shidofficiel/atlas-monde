import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchWorldBankCountry,
  parseWorldBank,
  refreshWorldBank,
  WB_INDICATORS,
  worldBankQueryUrl,
} from "./worldbank.ts";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", name), "utf8"));

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

const dirs: string[] = [];
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), "wb-"));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("worldBankQueryUrl", () => {
  it("construit la requête exacte, en https", () => {
    expect(worldBankQueryUrl("FRA", "NY.GDP.MKTP.CD")).toBe(
      "https://api.worldbank.org/v2/country/FRA/indicator/NY.GDP.MKTP.CD?format=json&per_page=30",
    );
  });
});

describe("parseWorldBank", () => {
  it("lit la dernière année non nulle (PIB de la France)", () => {
    const obs = parseWorldBank(fixture("worldbank-gdp-fra.json"), {
      iso3: "FRA",
      indicatorId: "NY.GDP.MKTP.CD",
    });
    expect(obs.latest).toEqual({ year: 2025, value: 3379842729586.78 });
    expect(obs.observations).toHaveLength(6);
  });

  it("saute les années nulles récentes (part de l'agriculture aux États-Unis)", () => {
    const obs = parseWorldBank(fixture("worldbank-agri-usa-null-latest.json"), {
      iso3: "USA",
      indicatorId: "NV.AGR.TOTL.ZS",
    });
    expect(obs.observations[0]).toEqual({ year: 2025, value: null });
    expect(obs.latest).toEqual({ year: 2024, value: 0.941326635359196 });
  });

  it("refuse une réponse d'erreur de l'API (HTTP 200 avec message)", () => {
    const body = [
      {
        message: [
          {
            id: "120",
            key: "Invalid value",
            value: "The provided parameter value is not valid",
          },
        ],
      },
    ];
    expect(() =>
      parseWorldBank(body, { iso3: "XXX", indicatorId: "SP.POP.TOTL" }),
    ).toThrow(/Invalid value/);
  });

  it("refuse une réponse pour un autre pays ou un autre indicateur", () => {
    const body = fixture("worldbank-gdp-fra.json");
    expect(() =>
      parseWorldBank(body, { iso3: "CHE", indicatorId: "NY.GDP.MKTP.CD" }),
    ).toThrow(/CHE/);
    expect(() =>
      parseWorldBank(body, { iso3: "FRA", indicatorId: "SP.POP.TOTL" }),
    ).toThrow(/SP\.POP\.TOTL/);
  });

  it("refuse une réponse sans aucune valeur non nulle", () => {
    const body = structuredClone(fixture("worldbank-gdp-fra.json")) as [
      unknown,
      { value: number | null }[],
    ];
    for (const row of body[1]) row.value = null;
    expect(() =>
      parseWorldBank(body, { iso3: "FRA", indicatorId: "NY.GDP.MKTP.CD" }),
    ).toThrow(/aucune valeur/);
  });

  it("refuse une forme inattendue", () => {
    expect(() =>
      parseWorldBank(
        { foo: 1 },
        { iso3: "FRA", indicatorId: "NY.GDP.MKTP.CD" },
      ),
    ).toThrow();
  });
});

describe("fetchWorldBankCountry", () => {
  const stub = () =>
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("NY.GDP.MKTP.CD"))
        return json(fixture("worldbank-gdp-fra.json"));
      if (url.includes("SP.POP.TOTL"))
        return json(fixture("worldbank-population-fra.json"));
      return json(fixture("worldbank-gdp-fra.json"), 503);
    });

  it("enregistre la requête exacte et la date de récupération", async () => {
    const fetchFn = stub();
    const only = {
      gdp: WB_INDICATORS.gdp,
      population: WB_INDICATORS.population,
    };
    const snap = await fetchWorldBankCountry(
      fetchFn,
      "FRA",
      "2027-01-02",
      only,
    );
    expect(snap.sourceId).toBe("worldbank");
    expect(snap.retrievedAt).toBe("2027-01-02");
    expect(snap.indicators.gdp?.queryUrl).toBe(
      worldBankQueryUrl("FRA", "NY.GDP.MKTP.CD"),
    );
    expect(snap.indicators.population?.observations[0]?.year).toBe(2025);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("lève une exception sur une erreur HTTP", async () => {
    await expect(
      fetchWorldBankCountry(stub(), "FRA", "2027-01-02"),
    ).rejects.toThrow(/HTTP 503/);
  });
});

describe("refreshWorldBank", () => {
  const okFetch = async (input: string | URL | Request) =>
    String(input).includes("NY.GDP.MKTP.CD")
      ? json(fixture("worldbank-gdp-fra.json"))
      : json(fixture("worldbank-population-fra.json"));
  const only = { gdp: WB_INDICATORS.gdp, population: WB_INDICATORS.population };

  it("écrit un snapshot par pays", async () => {
    const dir = tmp();
    await refreshWorldBank(okFetch, ["FRA"], "2027-01-02", dir, only);
    const written = JSON.parse(readFileSync(join(dir, "FRA.json"), "utf8"));
    expect(written.iso3).toBe("FRA");
    expect(written.indicators.gdp.queryUrl).toMatch(
      /^https:\/\/api\.worldbank\.org\//,
    );
  });

  it("n'écrase pas le snapshot existant quand l'API échoue", async () => {
    const dir = tmp();
    mkdirSync(dir, { recursive: true });
    const file = join(dir, "FRA.json");
    writeFileSync(file, '{"previous":true}\n');
    const failing = async () => new Response("boom", { status: 500 });
    await expect(
      refreshWorldBank(failing, ["FRA"], "2027-01-02", dir, only),
    ).rejects.toThrow(/HTTP 500/);
    expect(readFileSync(file, "utf8")).toBe('{"previous":true}\n');
  });

  it("n'écrit aucun fichier si un pays échoue en cours de route", async () => {
    const dir = tmp();
    const failOnCHE = async (input: string | URL | Request) =>
      String(input).includes("/CHE/")
        ? new Response("x", { status: 500 })
        : okFetch(input);
    await expect(
      refreshWorldBank(failOnCHE, ["FRA", "CHE"], "2027-01-02", dir, only),
    ).rejects.toThrow(/HTTP 500/);
    expect(() => readFileSync(join(dir, "FRA.json"))).toThrow();
  });
});
