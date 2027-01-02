import { describe, expect, it } from "vitest";
import { fakeProfile, visibleText } from "../testing.ts";
import { regimeNode, sourceAreaLabel, withTerms } from "./inline-terms.ts";

function render(parts: readonly (string | Node)[]): HTMLElement {
  const host = document.createElement("p");
  host.append(...parts);
  return host;
}

describe("withTerms", () => {
  it("rend chaque mot difficile cliquable sans changer le texte lu", () => {
    const host = render(withTerms("Un PIB en dollars, code SH, rubrique nes."));
    expect(visibleText(host)).toBe("Un PIB en dollars, code SH, rubrique nes.");
    expect(
      [...host.querySelectorAll(".term-button")].map((b) => b.textContent),
    ).toEqual(["PIB", "SH", "nes"]);
  });

  it("laisse intact un texte sans mot difficile, et ne coupe pas les mots plus longs", () => {
    const host = render(withTerms("Les régimes de Shanghai, sans PIBs."));
    expect(host.querySelector(".term")).toBeNull();
    expect(host.textContent).toBe("Les régimes de Shanghai, sans PIBs.");
  });
});

describe("sourceAreaLabel", () => {
  it("garde le libellé de la source et explique « nes »", () => {
    const host = render(sourceAreaLabel("Other Asia, nes"));
    expect(visibleText(host)).toBe("Other Asia, nes");
    expect(host.querySelector(".term-button")?.textContent).toBe("nes");
  });

  it("ne touche pas un libellé sans « nes »", () => {
    const host = render(sourceAreaLabel("Bunkers"));
    expect(host.querySelector(".term")).toBeNull();
  });
});

describe("regimeNode", () => {
  it("rend la catégorie V-Dem cliquable quand son nom est celui du lexique", () => {
    const { regime } = fakeProfile().politics;
    const host = render([regimeNode(regime)]);
    expect(host.querySelector(".term-button")?.textContent).toBe(
      "démocratie libérale",
    );
  });

  it("reste du texte si le libellé n'est pas celui du lexique", () => {
    const { regime } = fakeProfile().politics;
    const host = render([regimeNode({ ...regime, labelFr: "autre nom" })]);
    expect(host.querySelector(".term")).toBeNull();
    expect(host.textContent).toBe("autre nom");
  });
});
