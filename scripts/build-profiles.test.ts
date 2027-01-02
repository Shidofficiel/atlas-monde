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
import { owidSnapshot } from "./fetch/owid.ts";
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

  it("une surcharge sur un pays sans fiche fait échouer le build", () => {
    const root = sandbox();
    const file = join(root, "data/editorial-overrides.json");
    const o = JSON.parse(readFileSync(file, "utf8"));
    o.headOfGovernment.XXX = o.headOfGovernment.SAU;
    writeFileSync(file, JSON.stringify(o));
    expect(buildAll(root).join("\n")).toMatch(
      /XXX : surcharge inutilisée dans data\/editorial-overrides.json/,
    );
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

describe("buildProfile : politique", () => {
  it("régime : classification V-Dem de l'année la plus récente, code et libellé français", () => {
    const { regime } = buildProfile(raw("FRA"), ASOF).politics;
    expect(regime).toMatchObject({
      kind: "classification",
      scheme: "V-Dem RoW",
      sourceId: "owid-vdem",
      refYear: 2025,
      code: 3,
      labelFr: "démocratie libérale",
      confidence: "moyenne",
      retrievedAt: raw("FRA").owid.retrievedAt,
      queryUrl: raw("FRA").owid.queryUrl,
    });
    expect(regime.definitionUrl).toMatch(/^https:\/\//);
    expect(regime.humanUrl).toContain("FRA");
  });

  it("forme constitutionnelle et dirigeants : libellés Wikidata, confiance moyenne, requête exacte", () => {
    const { politics: p } = buildProfile(raw("FRA"), ASOF);
    const w = raw("FRA").wikidata;
    expect(p.constitutionalForm.value).toBe("régime semi-présidentiel");
    expect(p.headOfState.value).toBe("Emmanuel Macron");
    expect(p.headOfGovernment.value).toBe("Sébastien Lecornu");
    for (const f of [p.constitutionalForm, p.headOfState, p.headOfGovernment]) {
      expect(f).toMatchObject({
        sourceId: "wikidata",
        confidence: "moyenne",
        queryUrl: w.queryUrl,
        retrievedAt: w.retrievedAt,
        refYear: Number(w.retrievedAt.slice(0, 4)),
      });
      expect(f.humanUrl).toBe(`https://www.wikidata.org/wiki/${w.countryQid}`);
    }
  });

  it("plusieurs valeurs courantes : toutes affichées, séparées par un point-virgule", () => {
    const { politics } = buildProfile(raw("SAU"), ASOF);
    expect(politics.constitutionalForm.value).toBe(
      "monarchie ; monarchie absolue ; théocratie islamique",
    );
  });

  it("un écart entre la classe V-Dem et la forme constitutionnelle est gardé tel quel, sans explication", () => {
    const { politics } = buildProfile(raw("MAR"), ASOF);
    expect(politics.regime.labelFr).toBe("autocratie fermée");
    expect(politics.constitutionalForm.value).toBe(
      "monarchie constitutionnelle",
    );
    // Aucune note n'explique l'écart entre régime et forme constitutionnelle.
    expect(politics.constitutionalForm).not.toHaveProperty("note");
    expect(politics.regime.note).not.toMatch(/monarchie/i);
  });

  it("régime : recoupé avec le tableau 1 du Democracy Report 2026 de V-Dem (page 15)", () => {
    for (const iso3 of MVP_ISO3) {
      const { regime } = buildProfile(raw(iso3), ASOF).politics;
      expect(regime.refYear).toBe(2025);
      expect(regime.note).toContain("Democracy Report 2026");
      expect(regime.note).toContain("page 15");
      expect(regime.note).toContain(
        "https://www.v-dem.net/documents/75/V-Dem_Institute_Democracy_Report_2026_lowres.pdf",
      );
    }
    // Valeurs relues dans le PDF de V-Dem : MAR CA, SAU CA, CHN CA, IND EA, USA ED+, FRA LD-.
    const label = (c: string) => buildProfile(raw(c), ASOF).politics.regime;
    expect(label("MAR").labelFr).toBe("autocratie fermée");
    expect(label("IND").labelFr).toBe("autocratie électorale");
    expect(label("ZAF").labelFr).toBe("démocratie électorale");
  });

  it("régime : la zone grise signalée par V-Dem (+ ou -) est reprise dans la note", () => {
    expect(buildProfile(raw("USA"), ASOF).politics.regime.note).toMatch(
      /zone grise.*démocratie libérale/,
    );
    expect(buildProfile(raw("FRA"), ASOF).politics.regime.note).toMatch(
      /zone grise.*démocratie électorale/,
    );
    expect(buildProfile(raw("MAR"), ASOF).politics.regime.note).not.toMatch(
      /zone grise/,
    );
  });

  it("régime : une classe OWID qui contredit V-Dem (artefact « sans élection prévue ») fait échouer le build", () => {
    const r = clone(raw("MAR"));
    r.owid.observations[0] = {
      year: 2025,
      code: 1,
      label: "Electoral autocracy",
    };
    expect(() => buildProfile(r, ASOF)).toThrow(
      /MAR.*OWID.*autocratie électorale.*V-Dem.*autocratie fermée/,
    );
  });

  it("régime : une année OWID plus récente que la référence V-Dem est ignorée, l'année affichée reste 2025", () => {
    const r = clone(raw("FRA"));
    r.owid.observations.unshift({
      year: 2026,
      code: 2,
      label: "Electoral democracy",
    });
    const { regime } = buildProfile(r, ASOF).politics;
    expect(regime.refYear).toBe(2025);
    expect(regime.labelFr).toBe("démocratie libérale");
  });

  it("régime : sans ligne de référence V-Dem pour le pays, aucune fiche", () => {
    const r = clone(raw("FRA"));
    delete r.vdemRow.countries.FRA;
    expect(() => buildProfile(r, ASOF)).toThrow(/FRA.*référence V-Dem/);
  });

  it("chef du gouvernement saoudien : surcharge éditoriale citée (SPA, Reuters), confiance moyenne, note qui dit qu'elle remplace Wikidata", () => {
    const { headOfGovernment, headOfState } = buildProfile(
      raw("SAU"),
      ASOF,
    ).politics;
    expect(raw("SAU").wikidata.headOfGovernment.map((s) => s.label)).toEqual([
      "Salmane ben Abdelaziz Al Saoud",
    ]);
    expect(headOfGovernment).toMatchObject({
      kind: "label",
      value: "Mohammed ben Salmane ben Abdelaziz Al Saoud",
      sourceId: "spa",
      confidence: "moyenne",
      refYear: 2026,
      retrievedAt: ASOF,
    });
    expect(headOfGovernment.humanUrl).toMatch(
      /^https:\/\/www\.spa\.gov\.sa\/en\/N\d+$/,
    );
    expect(headOfGovernment.note).toMatch(/remplace.*Wikidata/);
    expect(headOfGovernment.note).toContain("27 septembre 2022");
    expect(headOfGovernment.note).toContain("Reuters");
    // Le chef de l'État reste celui de Wikidata.
    expect(headOfState).toMatchObject({
      sourceId: "wikidata",
      value: "Salmane ben Abdelaziz Al Saoud",
    });
    expect(headOfState).not.toHaveProperty("note");
  });

  it("sans surcharge, aucun autre pays ne porte de note sur ses dirigeants", () => {
    for (const iso3 of MVP_ISO3.filter((c) => c !== "SAU")) {
      const p = buildProfile(raw(iso3), ASOF).politics;
      expect(p.headOfGovernment).not.toHaveProperty("note");
      expect(p.headOfState).not.toHaveProperty("note");
    }
  });

  it("une surcharge dont la valeur Wikidata remplacée a changé fait échouer le build", () => {
    const r = clone(raw("SAU"));
    r.wikidata.headOfGovernment = [
      {
        qid: "Q6892571",
        label: "Mohammed ben Salmane ben Abdelaziz Al Saoud",
        labelLang: "fr",
        rank: "preferred",
      },
    ];
    expect(() => buildProfile(r, ASOF)).toThrow(
      /SAU.*surcharge.*Wikidata.*relire/,
    );
  });

  it("V-Dem périmé (hors fenêtre de 2 ans) : aucune fiche", () => {
    const r = clone(raw("FRA"));
    r.owid.observations = r.owid.observations.filter((o) => o.year <= 2022);
    expect(() => buildProfile(r, ASOF)).toThrow(/FRA.*V-Dem/);
  });

  it("refuse un snapshot V-Dem dont le code ne correspond pas au libellé", () => {
    const r = clone(raw("FRA"));
    const file = JSON.parse(readFileSync("data/raw/owid/FRA.json", "utf8"));
    file.observations[0].code = 0;
    expect(owidSnapshot.safeParse(file).success).toBe(false);
    expect(owidSnapshot.safeParse(r.owid).success).toBe(true);
  });

  it("refuse des snapshots de pays différents (V-Dem, Wikidata)", () => {
    const a = clone(raw("FRA"));
    a.owid.iso3 = "CHE";
    expect(() => buildProfile(a, ASOF)).toThrow(BuildError);
    const b = clone(raw("FRA"));
    b.wikidata.iso3 = "CHE";
    expect(() => buildProfile(b, ASOF)).toThrow(BuildError);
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

  it("refuse des snapshots de pays différents", () => {
    const r = clone(raw("FRA"));
    r.imf.iso3 = "CHE";
    expect(() => buildProfile(r, ASOF)).toThrow(BuildError);
  });
});
