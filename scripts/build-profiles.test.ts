import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ASOF } from "./build/test-support.ts";
import { buildAll } from "./build-profiles.ts";
import { loadCountries, publishedIso3 } from "./countries.ts";
import { validateAll } from "./validate.ts";

const PUBLISHED = publishedIso3(loadCountries());
const roots: string[] = [];
/** Copie jetable des entrées du build (snapshots, géodonnées, registre, notes). */
function sandbox(): string {
  const root = mkdtempSync(join(tmpdir(), "atlas-build-"));
  roots.push(root);
  cpSync("data", join(root, "data"), { recursive: true });
  mkdirSync(join(root, "public/geo"), { recursive: true });
  cpSync(
    "public/geo/world-50m.topo.json",
    join(root, "public/geo/world-50m.topo.json"),
  );
  return root;
}
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

const readAll = (root: string): Record<string, string> => {
  const dir = join(root, "public/data/countries");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => [f, readFileSync(join(dir, f), "utf8")]),
  );
};

const readReport = (root: string) =>
  JSON.parse(readFileSync(join(root, "data/build-report.json"), "utf8"));

describe("buildAll", () => {
  it("deux exécutions donnent des octets identiques", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    const first = readAll(root);
    expect(buildAll(root)).toEqual([]);
    expect(readAll(root)).toEqual(first);
  });

  it("les fiches versionnées sont exactement celles que les snapshots produisent", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    const fresh = readAll(root);
    expect(Object.keys(fresh)).toEqual(
      [...PUBLISHED.map((c) => `${c}.json`), "index.json"].sort(),
    );
    expect(readAll(".")).toEqual(fresh);
  });

  it("les 10 fiches passent validate", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    expect(validateAll(root)).toEqual([]);
  });

  it("sans valeur retenue, le rapport de build est vide", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    expect(readReport(root)).toEqual({ withheld: [] });
    expect(readFileSync("data/build-report.json", "utf8")).toBe(
      readFileSync(join(root, "data/build-report.json"), "utf8"),
    );
  });

  it("un écart de plus de 50 % sans relecture retient ce pays seulement : le build réussit", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    const normal = readAll(root);
    const file = join(root, "data/raw/comtrade/FRA.json");
    const snap = JSON.parse(readFileSync(file, "utf8"));
    snap.exports.totalUsd *= 3;
    writeFileSync(file, JSON.stringify(snap));
    expect(buildAll(root)).toEqual([]);

    const fiches = readAll(root);
    const fra = JSON.parse(fiches["FRA.json"] ?? "");
    expect(fra.economy.exportsGoods.kind).toBe("absent");
    expect(fra.economy.exportsGoods.reason).toMatch(/se contredisent trop/);
    expect(fra.economy.importsGoods.kind).toBe("measure");
    for (const [name, content] of Object.entries(fiches))
      if (name !== "FRA.json") expect(content).toBe(normal[name]);
    expect(readReport(root).withheld).toMatchObject([
      { key: "FRA.exportsGoods", primary: { value: snap.exports.totalUsd } },
    ]);
    expect(validateAll(root)).toEqual([]);
  });

  it("une note sans écart divergent correspondant fait échouer le build", () => {
    const root = sandbox();
    const file = join(root, "data/editorial-notes.json");
    const n = JSON.parse(readFileSync(file, "utf8"));
    n.crosscheck["XXX.gdp"] = { refYear: 2025, deltaPct: 1, note: "orpheline" };
    writeFileSync(file, JSON.stringify(n));
    expect(buildAll(root).join("\n")).toMatch(/XXX\.gdp : note inutilisée/);
  });

  it("une relecture sans écart divergent correspondant fait échouer le build", () => {
    const root = sandbox();
    const file = join(root, "data/editorial-notes.json");
    const n = JSON.parse(readFileSync(file, "utf8"));
    n.acknowledged["XXX.gdp"] = {
      refYear: 2025,
      deltaPct: 60,
      reviewedAt: "2027-01-02",
    };
    writeFileSync(file, JSON.stringify(n));
    expect(buildAll(root).join("\n")).toMatch(
      /XXX\.gdp : relecture inutilisée/,
    );
  });

  it("une surcharge sur un pays sans fiche fait échouer le build", () => {
    const root = sandbox();
    const file = join(root, "data/editorial-overrides.json");
    const o = JSON.parse(readFileSync(file, "utf8"));
    o.headOfGovernment.XXX = o.headOfGovernment.SAU;
    writeFileSync(file, JSON.stringify(o));
    expect(buildAll(root).join("\n")).toMatch(
      /XXX : surcharge \(headOfGovernment\) inutilisée dans data\/editorial-overrides.json/,
    );
  });

  describe("registre des pays (data/countries.json)", () => {
    const withCountries = (countries: unknown[]): string => {
      const root = sandbox();
      writeFileSync(
        join(root, "data/countries.json"),
        JSON.stringify({ countries }),
      );
      return root;
    };
    const published = PUBLISHED.map((iso3) => ({ iso3, wave: 1 }));

    it("un ISO3 sans nom Natural Earth fait échouer le build sans rien écrire", () => {
      const root = withCountries([...published, { iso3: "XXX", wave: 1 }]);
      expect(buildAll(root).join("\n")).toMatch(/XXX.*Natural Earth/);
      expect(existsSync(join(root, "public/data/countries"))).toBe(false);
    });

    it("un ISO3 en double fait échouer le build en le nommant", () => {
      const root = withCountries([...published, { iso3: "FRA", wave: 2 }]);
      expect(buildAll(root).join("\n")).toMatch(/FRA en double/);
      expect(existsSync(join(root, "public/data/countries"))).toBe(false);
    });

    it("un pays retenu sans code de raison connu fait échouer le build", () => {
      const root = withCountries([
        ...published,
        { iso3: "RUS", status: "withheld", reason: "sanctions" },
      ]);
      expect(buildAll(root).join("\n")).toMatch(/reason/);
    });

    it("un pays retenu n'a pas de fiche et n'entre pas dans l'index", () => {
      const root = withCountries([
        ...published,
        { iso3: "RUS", status: "withheld", reason: "trade-not-reported" },
      ]);
      expect(buildAll(root)).toEqual([]);
      expect(Object.keys(readAll(root))).not.toContain("RUS.json");
    });
  });

  describe("éligibilité (data/eligibility.json)", () => {
    type EligibilityJson = {
      eligible: string[];
      withheld: Record<string, unknown>;
    };
    const editEligibility = (
      root: string,
      edit: (file: EligibilityJson) => void,
    ) => {
      const path = join(root, "data/eligibility.json");
      const file: EligibilityJson = JSON.parse(readFileSync(path, "utf8"));
      edit(file);
      writeFileSync(path, JSON.stringify(file));
    };

    it("un pays publié qui n'est plus éligible fait échouer le build, en nommant data/countries.json", () => {
      const root = sandbox();
      editEligibility(root, (file) => {
        file.eligible = file.eligible.filter((c) => c !== "FRA");
        file.withheld.FRA = file.withheld.RUS;
      });
      const errors = buildAll(root).join("\n");
      expect(errors).toMatch(/FRA.*withheld.*data\/countries\.json/);
      expect(existsSync(join(root, "public/data/countries"))).toBe(false);
    });

    it("l'index liste les pays retenus avec leur raison sourcée, triés", () => {
      const root = sandbox();
      expect(buildAll(root)).toEqual([]);
      const { withheld } = JSON.parse(readAll(root)["index.json"] ?? "");
      const rus = withheld.find((w: { iso3: string }) => w.iso3 === "RUS");
      expect(rus).toMatchObject({
        iso3: "RUS",
        reason: "trade-not-reported",
        source: "UN Comtrade",
        yearChecked: 2024,
      });
      expect(rus.queryUrl).toMatch(/^https:\/\/comtradeapi\.un\.org/);
      const codes = withheld.map((w: { iso3: string }) => w.iso3);
      expect(codes).toEqual([...codes].sort());
      expect(codes).not.toContain("FRA");
    });
  });

  it("l'index liste les 40 pays avec leur nom français", () => {
    const root = sandbox();
    buildAll(root);
    const index = JSON.parse(readAll(root)["index.json"] ?? "");
    expect(index.generatedAt).toBe(ASOF);
    expect(index.countries).toHaveLength(40);
    expect(index.countries).toContainEqual({ iso3: "FRA", nameFr: "France" });
  });

  it("sans donnée dans la fenêtre : aucune fiche, erreur et code de sortie non nul", () => {
    const root = sandbox();
    const file = join(root, "data/raw/comtrade/FRA.json");
    const snap = JSON.parse(readFileSync(file, "utf8"));
    snap.refYear = 2020;
    writeFileSync(file, JSON.stringify(snap));
    const errors = buildAll(root);
    expect(errors.join("\n")).toMatch(/FRA.*aucune donnée Comtrade/);
    expect(existsSync(join(root, "public/data/countries"))).toBe(false);

    const run = spawnSync(
      process.execPath,
      [resolve("scripts/build-profiles.ts")],
      { cwd: root, encoding: "utf8" },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("rien n'a été écrit");
    expect(existsSync(join(root, "public/data/countries"))).toBe(false);
  });
});
