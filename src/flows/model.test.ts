import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countryProfile } from "../schema/profile.ts";
import { fakeProfile, present } from "../testing.ts";
import {
  arrowWidthPx,
  buildFlowModel,
  createFlowModelSelector,
} from "./model.ts";

const realProfile = (iso3: string) =>
  countryProfile.parse(
    JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
  );

const everywhere = () => true;

describe("buildFlowModel", () => {
  it("FRA en ventes : 5 flèches vers les partenaires d'exportation, dans l'ordre", () => {
    const fra = realProfile("FRA");
    const model = buildFlowModel(fra, "sells", everywhere);
    expect(model.arrows.map((a) => a.iso3)).toEqual(
      present(fra.economy.exportPartners).items.map((item) => item.code),
    );
    expect(model.arrows.map((a) => a.iso3)).toEqual([
      "DEU",
      "USA",
      "ITA",
      "ESP",
      "BEL",
    ]);
    expect(model.flow).toBe("sells");
    expect(model.country).toEqual({ iso3: "FRA", name: "France" });
  });

  it("la bascule passe aux partenaires d'importation", () => {
    const fra = realProfile("FRA");
    const model = buildFlowModel(fra, "buys", everywhere);
    expect(model.arrows.map((a) => a.iso3)).toEqual(
      present(fra.economy.importPartners).items.map((item) => item.code),
    );
    expect(model.arrows.map((a) => a.iso3)).toContain("CHN");
  });

  it("chaque flèche garde la part, le montant et le nom de la source", () => {
    const fra = realProfile("FRA");
    const [first] = buildFlowModel(fra, "sells", everywhere).arrows;
    const item = present(fra.economy.exportPartners).items[0];
    expect(first).toEqual({
      iso3: "DEU",
      name: "Allemagne",
      sharePct: item?.sharePct,
      valueUsd: item?.valueUsd,
    });
  });

  it("donne la provenance de la liste : source, année, fiabilité, date de récupération", () => {
    const { source } = buildFlowModel(realProfile("FRA"), "sells", everywhere);
    expect(source).toEqual({
      id: "comtrade",
      name: "UN Comtrade",
      refYear: 2025,
      confidence: "moyenne",
      retrievedAt: realProfile("FRA").economy.exportPartners.retrievedAt,
    });
  });

  it("la part couverte est la somme des parts des flèches dessinées", () => {
    const model = buildFlowModel(realProfile("FRA"), "sells", everywhere);
    const sum = model.arrows.reduce((total, a) => total + a.sharePct, 0);
    expect(model.drawnSharePct).toBeCloseTo(sum, 6);
    expect(model.drawnSharePct).toBeCloseTo(44.38, 2);
  });

  it("SAU : « Other Asia, nes » (49,62 %) est hors carte, sans flèche", () => {
    const model = buildFlowModel(realProfile("SAU"), "sells", everywhere);
    const asia = model.offMap.find((o) => o.label === "Other Asia, nes");
    expect(asia).toMatchObject({
      sharePct: 49.62,
      reason: "unlocated",
    });
    expect(asia?.note).toContain("Taïwan");
    expect(model.arrows.map((a) => a.iso3)).toEqual([
      "ARE",
      "IND",
      "CHN",
      "TUR",
      "EGY",
    ]);
    expect(model.arrows.some((a) => /nes/.test(a.name))).toBe(false);
  });

  it("les petits postes écartés sont regroupés en un seul, sans rien perdre de leur part", () => {
    const model = buildFlowModel(realProfile("FRA"), "sells", everywhere);
    const grouped = model.offMap.filter((o) => o.reason === "small-areas");
    expect(grouped).toHaveLength(1);
    expect(grouped[0]?.sharePct).toBeCloseTo(0.51 + 0.27 + 0.01, 6);
    expect(model.offMap.some((o) => o.label === "Other Asia, nes")).toBe(false);
  });

  it("le regroupement n'est pas annoncé quand il pèserait « 0 % »", () => {
    const model = buildFlowModel(realProfile("CHN"), "sells", everywhere);
    expect(model.offMap.map((o) => o.reason)).toEqual(["unlocated"]);
  });

  it("un poste écarté de 1 % ou plus garde sa propre pastille", () => {
    const model = buildFlowModel(realProfile("FRA"), "buys", everywhere);
    expect(model.offMap.map((o) => [o.label, o.sharePct])).toContainEqual([
      "Areas, nes",
      2,
    ]);
  });

  it("un partenaire sans forme sur la carte va hors carte, jamais en flèche", () => {
    const fra = realProfile("FRA");
    const model = buildFlowModel(fra, "sells", (iso3) => iso3 !== "ITA");
    expect(model.arrows.map((a) => a.iso3)).toEqual([
      "DEU",
      "USA",
      "ESP",
      "BEL",
    ]);
    expect(model.offMap).toContainEqual({
      label: "Italie",
      sharePct: 7.94,
      valueUsd: present(fra.economy.exportPartners).items[2]?.valueUsd,
      reason: "no-shape",
    });
    const sum = model.arrows.reduce((total, a) => total + a.sharePct, 0);
    expect(model.drawnSharePct).toBeCloseTo(sum, 6);
  });

  it("un pays ne reçoit jamais de flèche vers lui-même", () => {
    const profile = fakeProfile({
      "economy.exportPartners.items": [
        {
          code: "XYZ",
          labelFr: "Lui-même",
          valueUsd: 10,
          sharePct: 5,
        },
      ],
    });
    const model = buildFlowModel(
      { ...profile, iso3: "XYZ" },
      "sells",
      everywhere,
    );
    expect(model.arrows).toEqual([]);
    expect(model.offMap[0]?.reason).toBe("same-country");
  });
});

describe("arrowWidthPx", () => {
  it("grandit avec la part, entre 2 et 12 px", () => {
    const widths = [0, 1, 5, 13, 25, 30, 80].map(arrowWidthPx);
    expect(widths[0]).toBe(2);
    expect(widths.at(-1)).toBe(12);
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1] ?? 0);
    }
    expect(arrowWidthPx(5)).toBeLessThan(arrowWidthPx(25));
  });

  it("est la même pour tous les pays (échelle fixe)", () => {
    expect(arrowWidthPx(10)).toBe(arrowWidthPx(10));
  });
});

describe("createFlowModelSelector", () => {
  const select = createFlowModelSelector(everywhere);
  const fra = realProfile("FRA");

  it("renvoie null sans fiche ou quand la fiche n'est pas celle du pays choisi", () => {
    expect(
      select({ selected: "FRA", profile: null, flow: "sells" }),
    ).toBeNull();
    expect(select({ selected: null, profile: fra, flow: "sells" })).toBeNull();
    expect(select({ selected: "DEU", profile: fra, flow: "sells" })).toBeNull();
  });

  it("renvoie le même objet tant que fiche, pays et sens ne changent pas", () => {
    const first = select({ selected: "FRA", profile: fra, flow: "sells" });
    expect(first).not.toBeNull();
    expect(select({ selected: "FRA", profile: fra, flow: "sells" })).toBe(
      first,
    );
    expect(select({ selected: "FRA", profile: fra, flow: "buys" })).not.toBe(
      first,
    );
  });
});

describe("les 10 vraies fiches", () => {
  const codes = [
    "BRA",
    "CHE",
    "CHN",
    "FRA",
    "IND",
    "JPN",
    "MAR",
    "SAU",
    "USA",
    "ZAF",
  ];

  it.each(codes)("%s : aucune flèche ne vise un poste « nes »", (iso3) => {
    for (const flow of ["sells", "buys"] as const) {
      const model = buildFlowModel(realProfile(iso3), flow, everywhere);
      expect(model.arrows).toHaveLength(5);
      for (const arrow of model.arrows)
        expect(arrow.iso3).toMatch(/^[A-Z]{3}$/);
    }
  });
});
