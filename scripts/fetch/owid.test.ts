import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchOwid,
  OWID_CSV_URL,
  OWID_METADATA_URL,
  parseOwidCsv,
  parseOwidMetadata,
  ROW_CLASSES,
  refreshOwid,
  rowFromLabel,
} from "./owid.ts";

const read = (name: string): string =>
  readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");
const csv = read("owid-political-regime.csv");
const metadata: unknown = JSON.parse(read("owid-metadata.json"));

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("Regimes of the World : codes 0 à 3 et libellés français", () => {
  it("associe chaque classe V-Dem à son code et à son libellé", () => {
    expect(rowFromLabel("Closed autocracy")).toEqual({
      code: 0,
      labelFr: "autocratie fermée",
    });
    expect(rowFromLabel("Electoral autocracy")).toEqual({
      code: 1,
      labelFr: "autocratie électorale",
    });
    expect(rowFromLabel("Electoral democracy")).toEqual({
      code: 2,
      labelFr: "démocratie électorale",
    });
    expect(rowFromLabel("Liberal democracy")).toEqual({
      code: 3,
      labelFr: "démocratie libérale",
    });
    expect(Object.values(ROW_CLASSES).map((c) => c.code)).toEqual([0, 1, 2, 3]);
  });

  it("refuse une classe inconnue", () => {
    expect(() => rowFromLabel("Hybrid regime")).toThrow(/Hybrid regime/);
  });
});

describe("parseOwidCsv (réponse enregistrée)", () => {
  it("lit l'historique de chaque pays, année la plus récente d'abord", () => {
    const out = parseOwidCsv(csv, ["FRA", "USA", "MAR"]);
    expect(out.FRA?.entity).toBe("France");
    expect(out.FRA?.observations[0]).toEqual({
      year: 2025,
      code: 3,
      label: "Liberal democracy",
    });
    // Les États-Unis changent de classe en 2025 : l'historique le montre.
    expect(out.USA?.observations.slice(0, 2)).toEqual([
      { year: 2025, code: 2, label: "Electoral democracy" },
      { year: 2024, code: 3, label: "Liberal democracy" },
    ]);
    expect(out.MAR?.observations[0]?.code).toBe(0);
  });

  it("refuse un pays absent du fichier", () => {
    expect(() => parseOwidCsv(csv, ["FRA", "BRA"])).toThrow(/BRA/);
  });

  it("refuse un en-tête ou une classe inattendus", () => {
    expect(() => parseOwidCsv("a,b\n1,2\n", ["FRA"])).toThrow(/en-tête/);
    expect(() =>
      parseOwidCsv(
        "entity,code,year,regime_row_owid\nFrance,FRA,2025,Hybrid regime\n",
        ["FRA"],
      ),
    ).toThrow(/Hybrid regime/);
  });

  it("lit un nom de pays entre guillemets contenant une virgule", () => {
    const text =
      'entity,code,year,regime_row_owid\n"Korea, South",KOR,2025,Liberal democracy\n';
    expect(parseOwidCsv(text, ["KOR"]).KOR?.entity).toBe("Korea, South");
  });
});

describe("parseOwidMetadata", () => {
  it("lit la date de mise à jour et la citation de la série", () => {
    expect(parseOwidMetadata(metadata)).toEqual({
      lastUpdated: "2026-03-17",
      citation: "V-Dem (2026) – processed by Our World in Data",
    });
  });

  it("refuse une forme inattendue", () => {
    expect(() => parseOwidMetadata({ columns: {} })).toThrow();
  });
});

describe("fetchOwid", () => {
  const stub = () =>
    vi.fn(async (url: string) =>
      url === OWID_CSV_URL
        ? new Response(csv)
        : url === OWID_METADATA_URL
          ? new Response(JSON.stringify(metadata))
          : new Response("", { status: 500 }),
    );

  it("enregistre la requête exacte, la date et l'historique récent", async () => {
    const files = await fetchOwid(stub(), ["FRA", "MAR"], "2027-01-02");
    const fra = files.find((f) => f.iso3 === "FRA")?.data;
    expect(fra).toMatchObject({
      sourceId: "owid-vdem",
      iso3: "FRA",
      retrievedAt: "2027-01-02",
      queryUrl: OWID_CSV_URL,
      metadataUrl: OWID_METADATA_URL,
      lastUpdated: "2026-03-17",
    });
    expect(fra?.observations[0]?.year).toBe(2025);
  });

  it("échoue sur une réponse HTTP en erreur", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 503 }));
    await expect(fetchOwid(fetchFn, ["FRA"], "2027-01-02")).rejects.toThrow(
      /503/,
    );
  });

  it("écrit les snapshots avec refreshOwid", async () => {
    const dir = mkdtempSync(join(tmpdir(), "owid-"));
    dirs.push(dir);
    await refreshOwid(stub(), ["FRA", "MAR"], "2027-01-02", dir);
    const fra = JSON.parse(readFileSync(join(dir, "FRA.json"), "utf8"));
    expect(fra.observations[0].label).toBe("Liberal democracy");
  });
});
