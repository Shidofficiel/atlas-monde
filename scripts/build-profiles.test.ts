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
import {
  BuildError,
  buildAll,
  buildProfile,
  editorialNotes,
  loadNames,
  loadRaw,
  type RawCountry,
} from "./build-profiles.ts";
import { MVP_ISO3 } from "./fetch/common.ts";
import { validateAll } from "./validate.ts";

const ASOF = "2027-01-02";
const names = loadNames(".");
const notes = editorialNotes.parse(
  JSON.parse(readFileSync("data/editorial-notes.json", "utf8")),
);
const raw = (iso3: string): RawCountry => loadRaw(".", iso3, names, notes);
const clone = <T>(v: T): T => structuredClone(v);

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
      [...MVP_ISO3.map((c) => `${c}.json`), "index.json"].sort(),
    );
    expect(readAll(".")).toEqual(fresh);
  });

  it("les 10 fiches passent validate", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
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

  it("l'index liste les 10 pays avec leur nom français", () => {
    const root = sandbox();
    buildAll(root);
    const index = JSON.parse(readAll(root)["index.json"] ?? "");
    expect(index.generatedAt).toBe(ASOF);
    expect(index.countries).toHaveLength(10);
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

describe("buildProfile : confiance et recoupement", () => {
  it("recoupement ok : confiance élevée, sans note", () => {
    const { gdp } = buildProfile(raw("FRA"), ASOF).economy;
    expect(gdp.confidence).toBe("élevée");
    expect(gdp.crossCheck?.status).toBe("ok");
    expect(gdp.crossCheck?.note).toBeUndefined();
  });

  it("pas de valeur de recoupement à la même année : confiance moyenne", () => {
    const r = clone(raw("FRA"));
    const obs = r.worldbank.indicators.exportsGoods?.observations;
    if (!obs) throw new Error("fixture");
    r.worldbank.indicators.exportsGoods = {
      ...(r.worldbank.indicators.exportsGoods as object),
      observations: obs.filter((o) => o.year !== r.comtrade.refYear),
    } as never;
    const { exportsGoods } = buildProfile(r, ASOF).economy;
    expect(exportsGoods.confidence).toBe("moyenne");
    expect(exportsGoods.crossCheck).toBeUndefined();
  });

  it("les parts sectorielles n'ont qu'une source : confiance moyenne", () => {
    const { sectorShares } = buildProfile(raw("FRA"), ASOF).economy;
    for (const s of Object.values(sectorShares))
      expect(s.confidence).toBe("moyenne");
  });

  it("ZAF PIB 2025 : divergent, confiance faible, note humaine avec l'écart mesuré", () => {
    const { gdp } = buildProfile(raw("ZAF"), ASOF).economy;
    expect(gdp.refYear).toBe(2025);
    expect(gdp.confidence).toBe("faible");
    expect(gdp.crossCheck?.status).toBe("divergent");
    expect(gdp.crossCheck?.deltaPct).toBe(5.01);
    expect(gdp.crossCheck?.note).toContain("5,01 %");
    expect(gdp.crossCheck?.note).toContain("n'est pas établie");
  });

  it("un écart divergent sans note fait échouer le build", () => {
    const r = clone(raw("ZAF"));
    r.notes = { ...r.notes, crosscheck: {} };
    expect(() => buildProfile(r, ASOF)).toThrow(BuildError);
    expect(() => buildProfile(r, ASOF)).toThrow(/sans note/);
  });

  it("une note qui ne correspond plus aux données fait échouer le build", () => {
    const r = clone(raw("ZAF"));
    const entry = r.notes.crosscheck["ZAF.gdp"];
    if (!entry) throw new Error("fixture");
    r.notes = {
      ...r.notes,
      crosscheck: {
        ...r.notes.crosscheck,
        "ZAF.gdp": { ...entry, deltaPct: 6 },
      },
    };
    expect(() => buildProfile(r, ASOF)).toThrow(/relire la note/);
  });

  it("une note devenue inutile (écart ok) fait échouer le build", () => {
    const r = clone(raw("FRA"));
    r.notes = {
      ...r.notes,
      crosscheck: {
        ...r.notes.crosscheck,
        "FRA.gdp": { refYear: 2025, deltaPct: 0.08, note: "obsolète" },
      },
    };
    expect(() => buildProfile(r, ASOF)).toThrow(/la supprimer/);
  });

  it("la confiance des classements suit celle du total du même flux", () => {
    const mar = buildProfile(raw("MAR"), ASOF).economy;
    expect(mar.exportsGoods.confidence).toBe("faible");
    expect(mar.topExports.confidence).toBe("faible");
    expect(mar.exportPartners.confidence).toBe("faible");
    const fra = buildProfile(raw("FRA"), ASOF).economy;
    expect(fra.topExports.confidence).toBe("moyenne");
  });
});

describe("buildProfile : fidélité aux sources", () => {
  it("garde la vraie année de référence (MAR : commerce 2024, le reste 2025)", () => {
    const { economy } = buildProfile(raw("MAR"), ASOF);
    expect(economy.exportsGoods.refYear).toBe(2024);
    expect(economy.topExports.refYear).toBe(2024);
    expect(economy.gdp.refYear).toBe(2025);
  });

  it("les valeurs viennent des snapshots, sans retouche", () => {
    const r = raw("JPN");
    const { economy } = buildProfile(r, ASOF);
    expect(economy.exportsGoods.value).toBe(r.comtrade.exports.totalUsd);
    expect(economy.exportsGoods.retrievedAt).toBe(r.comtrade.retrievedAt);
    expect(economy.topImports.items.map((i) => i.valueUsd)).toEqual(
      r.comtrade.imports.topProducts.items.map((i) => i.valueUsd),
    );
  });

  it("nomme les partenaires en français (Natural Earth) et garde l'ISO3 sans nom", () => {
    const r = clone(raw("FRA"));
    const first = buildProfile(r, ASOF).economy.exportPartners.items[0];
    expect(first?.labelFr).toBe(names[first?.code ?? ""]);
    expect(first?.labelFr).not.toBe(first?.code);

    r.names = { ...r.names };
    delete r.names[first?.code ?? ""];
    const again = buildProfile(r, ASOF).economy.exportPartners.items[0];
    expect(again?.labelFr).toBe(first?.code);
  });

  it("affiche la part des agrégats écartés, dont « Other Asia, nes » avec sa note", () => {
    const { exportPartners } = buildProfile(raw("SAU"), ASOF).economy;
    const asia = exportPartners.excluded?.find((e) => e.code === 490);
    expect(asia?.label).toBe("Other Asia, nes");
    expect(asia?.sharePct).toBeGreaterThan(49);
    expect(asia?.note).toContain("Taïwan");
  });

  it("ne produit pas de section politique (T10) mais reste valide", () => {
    expect(buildProfile(raw("FRA"), ASOF).politics).toBeUndefined();
  });

  it("refuse des snapshots de pays différents", () => {
    const r = clone(raw("FRA"));
    r.imf.iso3 = "CHE";
    expect(() => buildProfile(r, ASOF)).toThrow(BuildError);
  });
});
