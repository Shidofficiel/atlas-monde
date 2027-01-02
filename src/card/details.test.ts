import { beforeEach, describe, expect, it } from "vitest";
import { fakeProfile, visibleText } from "../testing.ts";
import { renderDetails } from "./details.ts";

const today = new Date("2027-01-02T00:00:00Z");

let host: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = "<aside></aside>";
  host = document.querySelector("aside") as HTMLElement;
});

const text = (el: Element | null) =>
  visibleText(el)
    .replace(/\s+/g, " ")
    .replace(/\u00a0/g, " ");

function show(overrides: Record<string, unknown> = {}): void {
  host.replaceChildren(renderDetails(fakeProfile(overrides), today));
}

const must = (selector: string): Element => {
  const found = host.querySelector(selector);
  if (!found) throw new Error(`introuvable : ${selector}`);
  return found;
};

describe("renderDetails, partie politique", () => {
  it("rend le régime comme une classification « Selon V-Dem (année) : … », jamais seule", () => {
    show();
    const regime = must('[data-fact="politics.regime"]');
    const t = text(regime);
    expect(t).toContain("Selon V-Dem (2025) : démocratie libérale");
    expect(t.toLowerCase()).toContain("classification");
    expect(t).toContain("traitée par Our World in Data");
    const source = must('[data-fact="politics.regime"] a[data-source]');
    expect(source.getAttribute("href")).toMatch(/^https:\/\//);
    expect(text(source)).toContain("V-Dem");
    expect(
      must('[data-fact="politics.regime"] a[data-definition]').getAttribute(
        "href",
      ),
    ).toMatch(/^https:\/\//);
    expect(text(regime)).toMatch(/année 2025/);
    expect(text(regime)).toMatch(/récupéré le/);
  });

  it("aucune valeur politique n'est rendue hors d'un fait sourcé", () => {
    show();
    const values = host.querySelectorAll(
      '[data-fact^="politics."] [data-value]',
    );
    expect(values).toHaveLength(4);
    for (const v of host.querySelectorAll("[data-value]")) {
      expect(v.closest("[data-fact]")).not.toBeNull();
    }
  });

  it("date les dirigeants : « Chef de l'État au <date de récupération> »", () => {
    show();
    expect(text(must('[data-fact="politics.headOfState"]'))).toContain(
      "Chef de l'État au 10/12/2026 :",
    );
    expect(text(must('[data-fact="politics.headOfGovernment"]'))).toContain(
      "Chef du gouvernement au 10/12/2026 :",
    );
  });

  it("montre séparément la forme constitutionnelle, avec sa source Wikidata", () => {
    show();
    const form = must('[data-fact="politics.constitutionalForm"]');
    expect(text(form)).toContain("république semi-présidentielle");
    expect(form.querySelector('a[data-source="wikidata"]')).not.toBeNull();
    expect(form.querySelector('[data-fact="politics.regime"]')).toBeNull();
  });

  it("un écart entre la classe V-Dem et la forme constitutionnelle est affiché tel quel, avec une mention neutre", () => {
    show({
      "politics.regime.code": 0,
      "politics.regime.labelFr": "autocratie fermée",
      "politics.constitutionalForm.value": "monarchie constitutionnelle",
    });
    expect(text(must('[data-fact="politics.regime"]'))).toContain(
      "Selon V-Dem (2025) : autocratie fermée",
    );
    expect(text(must('[data-fact="politics.constitutionalForm"]'))).toContain(
      "monarchie constitutionnelle",
    );
    const note = text(must("[data-politics-note]"));
    expect(note).toContain("sources différentes");
    expect(note).toContain("sans rapprochement");
    expect(note).not.toMatch(/mais|contradict|paradox|en réalité|cependant/i);
  });

  it("la mention neutre n'est pas répétée", () => {
    show();
    expect(host.querySelectorAll("[data-politics-note]")).toHaveLength(1);
  });

  it("affiche la note d'une surcharge ou d'un recoupement, avec la source de la valeur", () => {
    show({
      "politics.headOfGovernment.value": "Mohammed ben Salmane",
      "politics.headOfGovernment.sourceId": "spa",
      "politics.headOfGovernment.note":
        "Cette valeur remplace celle de Wikidata.",
      "politics.regime.note": "Recoupé avec V-Dem lui-même.",
    });
    const hog = must('[data-fact="politics.headOfGovernment"]');
    expect(text(hog.querySelector("[data-fact-note]"))).toBe(
      "Note : Cette valeur remplace celle de Wikidata.",
    );
    expect(text(hog)).toContain("Agence de presse saoudienne");
    expect(
      text(must('[data-fact="politics.regime"] [data-fact-note]')),
    ).toContain("Recoupé avec V-Dem");
  });

  it("sans note, aucune note n'est rendue", () => {
    show();
    expect(host.querySelector("[data-fact-note]")).toBeNull();
  });
});
