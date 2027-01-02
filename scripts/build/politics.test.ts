import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildProfile } from "../build-profiles.ts";
import { loadCountries, publishedIso3 } from "../countries.ts";
import { owidSnapshot } from "../fetch/owid.ts";
import { BuildError } from "./shared.ts";
import { ASOF, clone, raw } from "./test-support.ts";

const PUBLISHED = publishedIso3(loadCountries());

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
    for (const iso3 of PUBLISHED) {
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

  it("sans surcharge, aucun pays ne porte de note sur ses dirigeants ni sa forme", () => {
    const { overrides } = raw("FRA");
    for (const iso3 of PUBLISHED) {
      const p = buildProfile(raw(iso3), ASOF).politics;
      for (const field of [
        "constitutionalForm",
        "headOfState",
        "headOfGovernment",
      ] as const)
        if (overrides[field][iso3] === undefined)
          expect(p[field], `${iso3} ${field}`).not.toHaveProperty("note");
    }
  });

  it("chaque surcharge porte une note citée qui dit qu'elle remplace Wikidata, et remplace la valeur exacte de Wikidata", () => {
    const { overrides } = raw("FRA");
    for (const field of [
      "constitutionalForm",
      "headOfState",
      "headOfGovernment",
    ] as const)
      for (const [iso3, o] of Object.entries(overrides[field])) {
        const fact = buildProfile(raw(iso3), ASOF).politics[field];
        expect(fact, `${iso3} ${field}`).toMatchObject({
          value: o.value,
          sourceId: o.sourceId,
          confidence: "moyenne",
        });
        expect(fact.note).toMatch(/remplace.*Wikidata|Wikidata.*remplace/);
        expect(fact.humanUrl).toMatch(/^https:\/\//);
      }
  });

  it("une valeur Wikidata vide sans surcharge fait échouer le build, avec une surcharge elle est remplacée", () => {
    const r = clone(raw("FRA"));
    r.wikidata.headOfState = [];
    expect(() => buildProfile(r, ASOF)).toThrow(
      /FRA chef de l'État.*aucune valeur courante.*surcharge/,
    );
    r.overrides.headOfState.FRA = {
      replaces: "",
      value: "Emmanuel Macron",
      wikidataQid: "Q3052772",
      sourceId: "wikidata",
      queryUrl: "https://example.org/q",
      humanUrl: "https://example.org/h",
      refYear: 2026,
      retrievedAt: ASOF,
      note: "Cette valeur remplace l'absence de valeur courante dans Wikidata.",
    };
    expect(buildProfile(r, ASOF).politics.headOfState).toMatchObject({
      value: "Emmanuel Macron",
      sourceId: "wikidata",
    });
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
