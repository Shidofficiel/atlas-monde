import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countryProfile } from "../schema/profile.ts";
import { buildFlowModel } from "./model.ts";
import { describeArrow, flowCoverageText } from "./text.ts";

const fra = countryProfile.parse(
  JSON.parse(readFileSync("public/data/countries/FRA.json", "utf8")),
);
const sells = buildFlowModel(fra, "sells", () => true);
const buys = buildFlowModel(fra, "buys", () => true);

const plain = (text: string) => text.replace(/\u00a0/g, " ");

describe("describeArrow", () => {
  it("dit le partenaire, la part, le montant, la source, l'année et la fiabilité", () => {
    const [first] = sells.arrows;
    if (!first) throw new Error("aucune flèche");
    const { title, facts, label } = describeArrow(sells, first);
    expect(title).toBe("Client : Allemagne");
    expect(facts.map(plain)).toEqual([
      "13,4 % de ses ventes de produits à l'étranger",
      expect.stringMatching(/^[\d,]+ milliards de dollars US$/),
      "Source : UN Comtrade, 2025",
      "Fiabilité : moyenne (1 source)",
    ]);
    expect(plain(label)).toBe(
      `France : client Allemagne. ${facts.map(plain).join(". ")}.`,
    );
  });

  it("en achats, le partenaire est un fournisseur", () => {
    const [first] = buys.arrows;
    if (!first) throw new Error("aucune flèche");
    const { title, facts } = describeArrow(buys, first);
    expect(title).toBe("Fournisseur : Allemagne");
    expect(plain(facts[0] ?? "")).toBe(
      "12,4 % de ses achats de produits à l'étranger",
    );
  });
});

describe("flowCoverageText", () => {
  it("annonce la part couverte par les flèches et que le reste n'est pas dessiné", () => {
    expect(plain(flowCoverageText(sells))).toBe(
      "Ces 5 flèches couvrent 44,4 % de ses ventes de produits à l'étranger. Le reste n'est pas dessiné.",
    );
  });

  it("accorde « flèche » quand il n'y en a qu'une", () => {
    const one = { ...sells, arrows: sells.arrows.slice(0, 1) };
    expect(flowCoverageText(one)).toMatch(/^Cette flèche couvre /);
  });
});
