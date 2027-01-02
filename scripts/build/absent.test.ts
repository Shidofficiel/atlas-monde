import { describe, expect, it } from "vitest";
import { isAbsent } from "../../src/schema/profile.ts";
import { buildProfile, buildProfileWithReport } from "../build-profiles.ts";
import { buildReport } from "./report.ts";
import { BuildError } from "./shared.ts";
import { ASOF, clone, present, raw } from "./test-support.ts";

/** FRA as if the World Bank had stopped publishing the sector shares after 2022 (like CAN). */
function withOldSectors() {
  const r = clone(raw("FRA"));
  for (const key of ["agriShare", "industryShare", "servicesShare"] as const) {
    const indicator = r.worldbank.indicators[key];
    if (!indicator) throw new Error("fixture");
    indicator.observations = indicator.observations.filter(
      (o) => o.year <= 2022,
    );
  }
  return r;
}

/** FRA with a goods-export total three times the World Bank's: a gap of about 200 %. */
function withContradictedExports() {
  const r = clone(raw("FRA"));
  r.comtrade.exports.totalUsd *= 3;
  return r;
}

describe("parts des secteurs absentes (CAN : 2022)", () => {
  it("donne un fait absent avec la dernière année, la source et la requête", () => {
    const r = withOldSectors();
    const { sectorShares } = buildProfile(r, ASOF).economy;
    expect(sectorShares).toMatchObject({
      kind: "absent",
      lastYear: 2022,
      sourceId: "worldbank",
      queryUrl: r.worldbank.indicators.agriShare?.queryUrl,
      retrievedAt: r.worldbank.retrievedAt,
    });
    expect(isAbsent(sectorShares) && sectorShares.reason).toMatch(
      /Banque mondiale.*trois secteurs/,
    );
  });

  it("sans aucune année commune, la dernière année n'est pas inventée", () => {
    const r = withOldSectors();
    for (const indicator of Object.values(r.worldbank.indicators))
      if (indicator.indicatorId.includes("ZS")) indicator.observations = [];
    const { sectorShares } = buildProfile(r, ASOF).economy;
    expect(sectorShares).toMatchObject({ kind: "absent" });
    expect(sectorShares).not.toHaveProperty("lastYear");
  });

  it("le reste de la fiche est inchangé", () => {
    const normal = buildProfile(raw("FRA"), ASOF);
    const partial = buildProfile(withOldSectors(), ASOF);
    expect({ ...partial.economy, sectorShares: 0 }).toEqual({
      ...normal.economy,
      sectorShares: 0,
    });
    expect(partial.politics).toEqual(normal.politics);
  });
});

describe("écart de plus de 50 % sans relecture", () => {
  it("retient le total et les classements du flux, pour ce pays seulement", () => {
    const { profile, withheld } = buildProfileWithReport(
      withContradictedExports(),
      ASOF,
    );
    const { economy } = profile;
    for (const fact of [
      economy.exportsGoods,
      economy.topExports,
      economy.exportPartners,
    ]) {
      expect(fact).toMatchObject({
        kind: "absent",
        sourceId: "comtrade",
        reason: expect.stringMatching(
          /^les deux sources se contredisent trop \(écart de \d+(,\d+)? %\)$/,
        ),
      });
      expect(fact).not.toHaveProperty("lastYear");
    }
    expect(economy.importsGoods.kind).toBe("measure");
    expect(present(economy.topImports).kind).toBe("ranked");
    expect(withheld).toHaveLength(1);
  });

  it("garde les valeurs mesurées et les sources dans le rapport, pas dans la fiche", () => {
    const r = withContradictedExports();
    const { profile, withheld } = buildProfileWithReport(r, ASOF);
    const [entry] = buildReport(withheld).withheld;
    expect(entry).toMatchObject({
      key: "FRA.exportsGoods",
      refYear: r.comtrade.refYear,
      primary: { sourceId: "comtrade", value: r.comtrade.exports.totalUsd },
      secondary: { sourceId: "worldbank" },
      toAcknowledge: { refYear: r.comtrade.refYear },
    });
    expect(entry?.primary.queryUrl).toMatch(/^https:/);
    expect(JSON.stringify(profile)).not.toContain(
      String(r.comtrade.exports.totalUsd),
    );
  });

  it("une relecture humaine le publie comme avant, en confiance faible", () => {
    const r = withContradictedExports();
    const [entry] = buildReport(
      buildProfileWithReport(r, ASOF).withheld,
    ).withheld;
    if (!entry) throw new Error("fixture");
    r.notes = {
      ...r.notes,
      acknowledged: {
        "FRA.exportsGoods": {
          ...entry.toAcknowledge,
          reviewedAt: ASOF,
        },
      },
    };
    const { profile, withheld } = buildProfileWithReport(r, ASOF);
    expect(withheld).toEqual([]);
    const exportsGoods = present(profile.economy.exportsGoods);
    expect(exportsGoods.confidence).toBe("faible");
    expect(exportsGoods.crossCheck?.status).toBe("divergent");
    expect(present(profile.economy.topExports).kind).toBe("ranked");
  });

  it("une note humaine le publie aussi", () => {
    const r = withContradictedExports();
    const [entry] = buildReport(
      buildProfileWithReport(r, ASOF).withheld,
    ).withheld;
    if (!entry) throw new Error("fixture");
    r.notes = {
      ...r.notes,
      crosscheck: {
        "FRA.exportsGoods": {
          refYear: entry.refYear,
          deltaPct: entry.deltaPct,
          note: "Note écrite.",
        },
      },
    };
    const { exportsGoods } = buildProfile(r, ASOF).economy;
    expect(present(exportsGoods).crossCheck?.note).toBe("Note écrite.");
  });

  it("une relecture qui ne décrit plus l'écart reste une erreur : relire", () => {
    const r = withContradictedExports();
    r.notes = {
      ...r.notes,
      acknowledged: {
        "FRA.exportsGoods": {
          refYear: r.comtrade.refYear,
          deltaPct: 99,
          reviewedAt: ASOF,
        },
      },
    };
    expect(() => buildProfile(r, ASOF)).toThrow(/relire l'écart/);
  });

  it("le PIB ne peut pas être retenu : la fiche n'est pas publiable, l'erreur nomme l'entrée", () => {
    const r = clone(raw("FRA"));
    r.imf.indicators.gdp = {
      ...(r.imf.indicators.gdp as object),
      observations: r.imf.indicators.gdp?.observations.map((o) => ({
        ...o,
        value: (o.value ?? 0) * 3,
      })),
    } as never;
    expect(() => buildProfile(r, ASOF)).toThrow(BuildError);
    expect(() => buildProfile(r, ASOF)).toThrow(/FRA\.gdp.*acknowledged/);
  });
});

describe("note du déclarant Comtrade", () => {
  it("figure sur les totaux du commerce quand le snapshot en porte une", () => {
    const r = clone(raw("FRA"));
    r.comtrade.reporterNote = "France, Monaco";
    const { exportsGoods, importsGoods, gdp } = buildProfile(r, ASOF).economy;
    expect(present(exportsGoods).reporterNote).toBe("France, Monaco");
    expect(present(importsGoods).reporterNote).toBe("France, Monaco");
    expect(gdp).not.toHaveProperty("reporterNote");
  });

  it("n'apparaît pas sans note dans le snapshot", () => {
    const { exportsGoods } = buildProfile(raw("JPN"), ASOF).economy;
    expect(exportsGoods).not.toHaveProperty("reporterNote");
  });
});
