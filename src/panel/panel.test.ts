import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Country } from "../geo/countries.ts";
import { createPanel, STALE_BANNER_TEXT } from "./panel.ts";
import { fakeProfile } from "./testing.ts";

const country = {
  iso3: "XYZ",
  nameFr: "Pays Fictif",
  feature: {},
} as unknown as Country;

let host: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<aside id="host"></aside>';
  const el = document.querySelector<HTMLElement>("#host");
  if (!el) throw new Error("host manquant");
  host = el;
});

function must(selector: string, root: ParentNode = host): Element {
  const found = root.querySelector(selector);
  if (!found) throw new Error(`introuvable : ${selector}`);
  return found;
}

const text = (el: Element | null) =>
  (el?.textContent ?? "").replace(/\s+/g, " ");

async function show(
  profileOverrides: Record<string, unknown> = {},
  today = new Date("2027-01-02T00:00:00Z"),
) {
  const load = vi.fn().mockResolvedValue(fakeProfile(profileOverrides));
  const panel = createPanel(host, { load, today: () => today });
  await panel.show(country);
  return { panel, load };
}

describe("createPanel", () => {
  it("invite à choisir un pays quand rien n'est sélectionné", async () => {
    const panel = createPanel(host, { load: vi.fn() });
    await panel.show(null);
    expect(text(host)).toContain("Sélectionnez un pays");
  });

  it("chaque fait rendu a un lien de source, une année et une date de récupération", async () => {
    await show();
    const facts = host.querySelectorAll("[data-fact]");
    expect(facts.length).toBeGreaterThanOrEqual(15);
    for (const fact of facts) {
      const link = fact.querySelector("a[data-source]");
      expect(link?.getAttribute("href")).toMatch(/^https:\/\//);
      expect(fact.querySelector("[data-ref-year]")?.textContent).toMatch(
        /\d{4}/,
      );
      expect(fact.querySelector("[data-retrieved]")?.textContent).toMatch(
        /\d{2}\/\d{2}\/\d{4}/,
      );
      expect(fact.querySelector("[data-confidence]")).not.toBeNull();
    }
    // Aucune valeur numérique hors d'un fait sourcé.
    for (const v of host.querySelectorAll("[data-value]")) {
      expect(v.closest("[data-fact]")).not.toBeNull();
    }
  });

  it("formate les valeurs à la française avec leur unité", async () => {
    await show({
      "economy.gdp.value": 1_234_000_000_000,
      "economy.population.value": 68_000_000,
      "economy.sectorShares.industry.value": 19.5,
    });
    const gdp = must('[data-fact="economy.gdp"]');
    expect(text(must("[data-value]", gdp))).toContain(
      "1,23 billion de dollars US",
    );
    expect(text(must('[data-fact="economy.population"]'))).toContain(
      "68 millions de personnes",
    );
    expect(text(must('[data-fact="economy.sectorShares.industry"]'))).toContain(
      "19,5 %",
    );
  });

  it("affiche le recoupement ok avec une confiance élevée", async () => {
    await show();
    const gdp = must('[data-fact="economy.gdp"]');
    expect(text(must("[data-confidence]", gdp))).toContain("élevée");
    expect(must("[data-crosscheck]", gdp).getAttribute("title")).toContain("5");
  });

  it("montre le badge « faible » et la note si le recoupement diverge", async () => {
    const base = fakeProfile();
    await show({
      "economy.gdp.confidence": "faible",
      "economy.gdp.crossCheck": {
        ...base.economy.gdp.crossCheck,
        status: "divergent",
        deltaPct: 12,
        note: "Écart de périmètre entre les deux sources (fictif).",
      },
    });
    const gdp = must('[data-fact="economy.gdp"]');
    expect(text(must("[data-confidence]", gdp))).toContain("faible");
    const note = must("[data-crosscheck-note]", gdp);
    expect(text(note)).toContain("Écart de périmètre entre les deux sources");
    expect(must("[data-crosscheck]", gdp).getAttribute("data-status")).toBe(
      "divergent",
    );
  });

  it("affiche « fiche indisponible » quand le chargement échoue", async () => {
    const load = vi.fn().mockRejectedValue(new Error("HTTP 404"));
    const panel = createPanel(host, { load });
    await panel.show(country);
    expect(text(host)).toContain("Pays Fictif");
    expect(text(host)).toContain("Fiche indisponible");
    expect(host.querySelector("[data-fact]")).toBeNull();
  });

  it("le bandeau d'obsolescence apparaît à 181 jours, pas à 180", async () => {
    // generatedAt = 2026-12-15 ; +180 j = 2027-06-13, +181 j = 2027-06-14
    await show({}, new Date("2027-06-13T12:00:00Z"));
    expect(text(host)).not.toContain(STALE_BANNER_TEXT);
    await show({}, new Date("2027-06-14T12:00:00Z"));
    expect(text(host)).toContain(STALE_BANNER_TEXT);
    expect(
      host.querySelector('[role="alert"], [role="status"]'),
    ).not.toBeNull();
  });

  it("affiche la classification comme telle, avec sa source et sa définition", async () => {
    await show();
    const regime = must('[data-fact="politics.regime"]');
    const t = text(regime);
    expect(t.toLowerCase()).toContain("classification");
    expect(t).toContain("V-Dem");
    expect(t).toContain("démocratie libérale");
    expect(must("a[data-definition]", regime)).not.toBeNull();
    expect(must("a[data-source]", regime)).not.toBeNull();
  });

  it("n'affiche pas de section politique quand la fiche n'en a pas encore", async () => {
    await show({ politics: undefined });
    expect(text(host)).not.toContain("Politique");
    expect(host.querySelector('[data-fact^="politics."]')).toBeNull();
    expect(host.querySelector('[data-fact="economy.gdp"]')).not.toBeNull();
  });

  it("rend visible la part des postes écartés du classement, avec leur note", async () => {
    await show({
      "economy.exportPartners.excluded": [
        {
          code: 490,
          label: "Other Asia, nes",
          valueUsd: 50,
          sharePct: 8.4,
          note: "Note de test.",
        },
      ],
    });
    const t = text(
      must('[data-fact="economy.exportPartners"] [data-excluded]'),
    );
    expect(t).toContain("Other Asia, nes");
    expect(t).toContain("8,4 %");
    expect(t).toContain("Note de test.");
  });

  it("affiche la spécialité issue du gabarit, avec le détail sourcé des exportations", async () => {
    await show();
    expect(text(must("[data-specialty]"))).toContain(
      "Premières exportations : Machines (HS84, 50 %)",
    );
  });

  it("ignore une réponse périmée quand la sélection a changé", async () => {
    let resolveFirst: (p: ReturnType<typeof fakeProfile>) => void = () => {};
    const load = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(fakeProfile({ iso3: "ABC", nameFr: "Autre" }));
    const panel = createPanel(host, { load });
    const first = panel.show(country);
    await panel.show({ ...country, iso3: "ABC", nameFr: "Autre" });
    resolveFirst(fakeProfile());
    await first;
    expect(host.querySelector("h2")?.textContent).toBe("Autre");
  });
});
