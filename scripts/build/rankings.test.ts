import { describe, expect, it } from "vitest";
import { buildProfile } from "../build-profiles.ts";
import { BuildError } from "./shared.ts";
import { ASOF, clone, names, present, raw } from "./test-support.ts";

describe("buildProfile : fidélité aux sources", () => {
  it("garde la vraie année de référence (MAR : commerce 2024, le reste 2025)", () => {
    const { economy } = buildProfile(raw("MAR"), ASOF);
    expect(present(economy.exportsGoods).refYear).toBe(2024);
    expect(present(economy.topExports).refYear).toBe(2024);
    expect(economy.gdp.refYear).toBe(2025);
  });

  it("les valeurs viennent des snapshots, sans retouche", () => {
    const r = raw("JPN");
    const { economy } = buildProfile(r, ASOF);
    expect(present(economy.exportsGoods).value).toBe(
      r.comtrade.exports.totalUsd,
    );
    expect(economy.exportsGoods.retrievedAt).toBe(r.comtrade.retrievedAt);
    expect(present(economy.topImports).items.map((i) => i.valueUsd)).toEqual(
      r.comtrade.imports.topProducts.items.map((i) => i.valueUsd),
    );
  });

  it("nomme les partenaires en français (Natural Earth) et garde l'ISO3 sans nom", () => {
    const r = clone(raw("FRA"));
    const first = present(buildProfile(r, ASOF).economy.exportPartners)
      .items[0];
    expect(first?.labelFr).toBe(names[first?.code ?? ""]);
    expect(first?.labelFr).not.toBe(first?.code);

    r.names = { ...r.names };
    delete r.names[first?.code ?? ""];
    const again = present(buildProfile(r, ASOF).economy.exportPartners)
      .items[0];
    expect(again?.labelFr).toBe(first?.code);
  });

  it("affiche la part des agrégats écartés, dont « Other Asia, nes » avec sa note", () => {
    const { exportPartners } = buildProfile(raw("SAU"), ASOF).economy;
    const asia = present(exportPartners).excluded?.find((e) => e.code === 490);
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
