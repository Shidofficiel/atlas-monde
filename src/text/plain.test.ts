import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countryProfile } from "../schema/profile.ts";
import { fakeProfile, present } from "../testing.ts";
import { productName, reliabilityText, specialtySentence } from "./plain.ts";

const PROFILES_DIR = "public/data/countries";
const realProfiles = readdirSync(PROFILES_DIR)
  .filter((name) => /^[A-Z]{3}\.json$/.test(name))
  .map((name) =>
    countryProfile.parse(
      JSON.parse(readFileSync(`${PROFILES_DIR}/${name}`, "utf8")),
    ),
  );

const flat = (text: string) => text.replace(/\s/g, " ");
const wordCount = (text: string) =>
  text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;

describe("phrases simples", () => {
  it("remplit le gabarit avec les 3 premiers produits vendus", () => {
    expect(flat(specialtySentence(fakeProfile()) ?? "")).toBe(
      "Ses trois premiers produits vendus : machines et appareils mécaniques ; véhicules terrestres et pièces.",
    );
  });

  it("la phrase de chacune des 10 vraies fiches tient en 20 mots au plus", () => {
    expect(realProfiles).toHaveLength(10);
    for (const profile of realProfiles) {
      const sentence = specialtySentence(profile) ?? "";
      expect(wordCount(sentence), sentence).toBeLessThanOrEqual(20);
    }
  });

  it("chaque produit des 10 vraies fiches a un nom simple écrit à la main", () => {
    for (const profile of realProfiles) {
      const { topExports, topImports } = profile.economy;
      for (const item of [
        ...present(topExports).items,
        ...present(topImports).items,
      ]) {
        expect(productName(item), `${profile.iso3} SH ${item.code}`).not.toBe(
          item.labelFr,
        );
      }
    }
  });

  it("un produit inconnu garde le début de son intitulé officiel", () => {
    const item = {
      code: "99",
      labelFr: "Objets rares; et autres",
      valueUsd: 1,
      sharePct: 1,
    };
    expect(productName(item)).toBe("objets rares");
  });
});

describe("reliabilityText", () => {
  it("dit ce que la fiabilité signifie, dans les trois cas", () => {
    expect(reliabilityText("élevée")).toBe("bonne (2 sources d'accord)");
    expect(reliabilityText("moyenne")).toBe("moyenne (1 source)");
    expect(reliabilityText("faible")).toBe("faible (sources en désaccord)");
  });
});
