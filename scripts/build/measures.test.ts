import { describe, expect, it } from "vitest";
import { buildProfile } from "../build-profiles.ts";
import { BuildError } from "./shared.ts";
import { ASOF, clone, raw } from "./test-support.ts";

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
