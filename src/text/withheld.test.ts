import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { WithheldEntry } from "../schema/withheld.ts";
import { visibleText, withheldRussia } from "../testing.ts";
import {
  KNOWN_REASONS,
  noFicheLabel,
  noFicheMessage,
  shortReason,
} from "./withheld.ts";

const rus = withheldRussia();

const render = (parts: readonly (string | Node)[]): HTMLElement => {
  const host = document.createElement("p");
  host.append(...parts);
  return host;
};

describe("les raisons des données", () => {
  const eligibility: { withheld: Record<string, { reason: string }> } =
    JSON.parse(readFileSync("data/eligibility.json", "utf8"));
  const codes = new Set(
    Object.values(eligibility.withheld).map(({ reason }) => reason),
  );

  it("chaque code de data/eligibility.json a son rappel court", () => {
    expect(codes.size).toBeGreaterThan(0);
    for (const code of codes) expect(KNOWN_REASONS).toContain(code);
  });

  it("chaque pays retenu de la donnée donne une phrase sourcée et un nom accessible", () => {
    for (const [iso3, raw] of Object.entries(eligibility.withheld)) {
      const entry = { ...rus, ...raw, iso3 } as WithheldEntry;
      expect(shortReason(entry), iso3).toBeTruthy();
      expect(visibleText(render(noFicheMessage("Pays", entry)))).toContain(
        entry.sentence,
      );
    }
  });
});

describe("noFicheMessage", () => {
  it("dit la raison sourcée de la Russie, avec la date et le lien vers la requête", () => {
    const host = render(noFicheMessage("Russie", rus));
    expect(visibleText(host)).toBe(
      "Russie : pas de fiche. Pas de chiffres du commerce publiés par l'ONU (UN Comtrade) après 2021. Vérifié le 2 janvier 2027. Source : UN Comtrade, 2024",
    );
    const link = host.querySelector("a");
    expect(link?.getAttribute("href")).toBe(rus.queryUrl);
    expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("explique V-Dem et PIB par le terme du lexique, sans changer la phrase", () => {
    const vdem = {
      ...rus,
      reason: "no-vdem",
      sentence: "V-Dem ne classe pas ce pays dans son rapport sur 2025.",
    };
    const host = render(noFicheMessage("Andorre", vdem));
    expect(
      [...host.querySelectorAll(".term-button")].map((b) => b.textContent),
    ).toEqual(["V-Dem"]);
    expect(visibleText(host)).toContain(vdem.sentence);
  });

  it("un pays non vérifié n'a que « pas encore de fiche »", () => {
    const host = render(noFicheMessage("Allemagne", undefined));
    expect(host.textContent).toBe("Allemagne : pas encore de fiche.");
    expect(host.querySelector("a")).toBeNull();
  });

  it("un code inconnu donne le message simple, jamais une phrase reprise telle quelle", () => {
    const entry = { ...rus, reason: "code-du-futur" };
    expect(render(noFicheMessage("Russie", entry)).textContent).toBe(
      "Russie : pas encore de fiche.",
    );
  });
});

describe("noFicheLabel", () => {
  it("ajoute la raison courte au nom accessible", () => {
    expect(noFicheLabel("Russie", rus)).toBe(
      "Russie (pas de fiche : pas de chiffres récents du commerce (ONU))",
    );
  });

  it("reste « pas de fiche » sans raison connue", () => {
    expect(noFicheLabel("Allemagne", undefined)).toBe(
      "Allemagne (pas de fiche)",
    );
    expect(noFicheLabel("Russie", { ...rus, reason: "x" })).toBe(
      "Russie (pas de fiche)",
    );
  });
});
