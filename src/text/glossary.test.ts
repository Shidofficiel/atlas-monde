import { describe, expect, it } from "vitest";
import { entryOf, GLOSSARY, TERM_IDS, VDEM_CATEGORY_IDS } from "./glossary.ts";

const MAX_DEFINITION_LENGTH = 200;

describe("glossaire", () => {
  it.each(TERM_IDS)("%s : un libellé et une définition courte", (id) => {
    const { label, definition } = GLOSSARY[id];
    expect(label.trim()).not.toBe("");
    expect(definition.trim()).not.toBe("");
    expect(definition.length).toBeLessThanOrEqual(MAX_DEFINITION_LENGTH);
  });

  it("aucune définition ne contient de chiffre (pas de nombre inventé)", () => {
    for (const id of TERM_IDS)
      expect(GLOSSARY[id].definition).not.toMatch(/\d/);
  });

  it("couvre les termes difficiles de la fiche", () => {
    expect(TERM_IDS).toEqual(
      expect.arrayContaining([
        "pib",
        "exportation",
        "importation",
        "biens",
        "sh",
        "partenaire",
        "recoupement",
        "fiabilite",
        "vdem",
        "formeConstitutionnelle",
        "nes",
      ]),
    );
  });

  it("les 4 catégories V-Dem gardent leur nom officiel et ont un lien https", () => {
    expect(VDEM_CATEGORY_IDS.map((id) => GLOSSARY[id].label)).toEqual([
      "autocratie fermée",
      "autocratie électorale",
      "démocratie électorale",
      "démocratie libérale",
    ]);
    for (const id of VDEM_CATEGORY_IDS) {
      expect(entryOf(id).moreUrl?.startsWith("https://")).toBe(true);
    }
  });
});
