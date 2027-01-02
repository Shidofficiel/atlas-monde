import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildFlowModel } from "../flows/model.ts";
import type { Country } from "../geo/countries.ts";
import { fakeProfile, visibleText } from "../testing.ts";
import { createCard, STALE_BANNER_TEXT } from "./card.ts";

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
  visibleText(el)
    .replace(/\s+/g, " ")
    .replace(/\u00a0/g, " ");

async function show(
  profileOverrides: Record<string, unknown> = {},
  today = new Date("2027-01-02T00:00:00Z"),
) {
  const load = vi.fn().mockResolvedValue(fakeProfile(profileOverrides));
  const card = createCard(host, { load, today: () => today });
  await card.show(country);
  return { card, load };
}

describe("createCard", () => {
  it("reste vide quand rien n'est sélectionné", async () => {
    const card = createCard(host, { load: vi.fn() });
    await card.show(null);
    expect(host.childElementCount).toBe(0);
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

  it("formate les valeurs à la française, en milliards, avec la valeur exacte à côté", async () => {
    await show({
      "economy.gdp.value": 1_234_000_000_000,
      "economy.population.value": 68_000_000,
      "economy.sectorShares.industry.value": 19.5,
    });
    const gdp = must('[data-fact="economy.gdp"]');
    expect(text(must("[data-value]", gdp))).toContain(
      "1 234 milliards de dollars US",
    );
    expect(text(must("[data-exact]", gdp))).toContain(
      "valeur exacte : 1 234 000 000 000 USD",
    );
    expect(text(must('[data-fact="economy.population"]'))).toContain(
      "68 millions de personnes",
    );
    expect(text(must('[data-fact="economy.sectorShares.industry"]'))).toContain(
      "19,5 %",
    );
  });

  it("dit la fiabilité en mots simples et montre le recoupement, sans info-bulle title", async () => {
    await show();
    const gdp = must('[data-fact="economy.gdp"]');
    expect(text(must("[data-confidence]", gdp))).toContain(
      "fiabilité : bonne (2 sources d'accord)",
    );
    expect(must("[data-confidence]", gdp).getAttribute("data-confidence")).toBe(
      "élevée",
    );
    expect(text(must("[data-crosscheck-detail]", gdp))).toContain(
      "accepté jusqu'à 5 %",
    );
    expect(gdp.querySelector("[title]")).toBeNull();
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
    expect(text(must("[data-confidence]", gdp))).toContain(
      "faible (sources en désaccord)",
    );
    const note = must("[data-crosscheck-note]", gdp);
    expect(text(note)).toContain("Écart de périmètre entre les deux sources");
    expect(must("[data-crosscheck]", gdp).getAttribute("data-status")).toBe(
      "divergent",
    );
    const shortGdp = must('[data-short] [data-size="gdp"]');
    expect(text(must('[data-flag="faible"]', shortGdp))).toContain(
      "Sources en désaccord",
    );
  });

  it("affiche « fiche indisponible » quand le chargement échoue", async () => {
    const load = vi.fn().mockRejectedValue(new Error("HTTP 404"));
    const card = createCard(host, { load });
    await card.show(country);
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
    expect(host.querySelector('.stale-banner[role="status"]')).not.toBeNull();
  });

  it("affiche la classification comme telle, avec sa source et sa définition", async () => {
    await show();
    const regime = must('[data-fact="politics.regime"]');
    const t = text(regime);
    expect(t.toLowerCase()).toContain("classification");
    expect(t).toContain("Selon V-Dem (2025) : démocratie libérale");
    expect(must("a[data-definition]", regime)).not.toBeNull();
    expect(must("a[data-source]", regime)).not.toBeNull();
  });

  const excludedArea = (sharePct: number) => ({
    code: 490,
    label: "Other Asia, nes",
    valueUsd: 50,
    sharePct,
    note: "Note de test.",
  });

  it("garde visible, dans les détails, la part des postes écartés du classement, avec leur note", async () => {
    await show({ "economy.exportPartners.excluded": [excludedArea(8.4)] });
    const t = text(
      must('[data-fact="economy.exportPartners"] [data-excluded]'),
    );
    expect(t).toContain("Other Asia, nes");
    expect(t).toContain("8,4 %");
    expect(t).toContain("Note de test.");
  });

  it("signale aussi dans la vue courte que les clients sont incomplets quand les postes écartés pèsent 5 % ou plus", async () => {
    await show({ "economy.exportPartners.excluded": [excludedArea(8.4)] });
    const clients = must('[data-short] [data-figure="sells-partners"]');
    expect(text(must('[data-flag="hors-classement"]', clients))).toContain(
      "n'est pas rattachée à un pays",
    );
    await show({ "economy.exportPartners.excluded": [excludedArea(4.9)] });
    expect(host.querySelector('[data-flag="hors-classement"]')).toBeNull();
  });

  it("dit « une grande partie » quand les postes écartés pèsent le quart ou plus", async () => {
    await show({ "economy.importPartners.excluded": [excludedArea(30)] });
    const suppliers = must('[data-short] [data-figure="buys-partners"]');
    expect(text(must('[data-flag="hors-classement"]', suppliers))).toContain(
      "Une grande partie de ses achats de produits à l'étranger n'est pas rattachée à un pays",
    );
  });

  it("met les chiffres clés et une phrase simple avant les détails repliés", async () => {
    await show();
    const short = must("[data-short]");
    const details = must("details[data-details]");
    expect(
      short.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect((details as HTMLDetailsElement).open).toBe(false);
    expect(text(must("summary", details))).toBe(
      "Voir les détails et les sources",
    );
    expect(text(must('[data-sentence="specialty"]'))).toBe(
      "Ses trois premiers produits vendus : machines et appareils mécaniques ; véhicules terrestres et pièces.",
    );
    expect(text(must('[data-figure="sells-top"]'))).toContain(
      "Machines et appareils mécaniques",
    );
    expect(text(must('[data-figure="sells-top"]'))).toContain("50 %");
    expect(host.querySelectorAll("[data-short] [data-fact]")).toHaveLength(0);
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
    const card = createCard(host, { load });
    const first = card.show(country);
    await card.show({ ...country, iso3: "ABC", nameFr: "Autre" });
    resolveFirst(fakeProfile());
    await first;
    expect(host.querySelector("h2")?.textContent).toBe("Autre");
  });
});

describe("createCard, échanges", () => {
  it("prévient l'application de la fiche chargée, pas d'une fiche en erreur", async () => {
    const onProfile = vi.fn();
    const profile = fakeProfile();
    await createCard(host, {
      load: () => Promise.resolve(profile),
      onProfile,
    }).show(country);
    expect(onProfile).toHaveBeenCalledExactlyOnceWith(profile);

    onProfile.mockClear();
    await createCard(host, {
      load: () => Promise.reject(new Error("HTTP 404")),
      onProfile,
    }).show(country);
    expect(onProfile).not.toHaveBeenCalled();
    expect(host.querySelector("[data-flows]")).toBeNull();
  });

  it("place le panneau des échanges entre les chiffres clés et les détails, masqué sans modèle", async () => {
    const { card } = await show();
    const panel = must("[data-flows]");
    expect((panel as HTMLElement).hidden).toBe(true);
    const order = [...host.children].map((child) =>
      ["data-short", "data-flows", "data-details"].find((attribute) =>
        child.hasAttribute(attribute),
      ),
    );
    expect(order.filter(Boolean)).toEqual([
      "data-short",
      "data-flows",
      "data-details",
    ]);
    card.setFlows(buildFlowModel(fakeProfile(), "sells", () => true));
    expect((panel as HTMLElement).hidden).toBe(false);
    card.setFlows(null);
    expect((panel as HTMLElement).hidden).toBe(true);
  });

  it("un modèle reçu avant la fin du chargement s'affiche dès que la fiche est là", async () => {
    const card = createCard(host, {
      load: () => Promise.resolve(fakeProfile()),
    });
    card.setFlows(buildFlowModel(fakeProfile(), "buys", () => true));
    await card.show(country);
    expect((must("[data-flows]") as HTMLElement).hidden).toBe(false);
  });

  it("le résumé des échanges ouvre la fiche, avant les chiffres clés, et suit le sens choisi", async () => {
    const { card } = await show();
    const recap = must("[data-recap]") as HTMLElement;
    expect(recap.hidden).toBe(true);
    const order = [...host.children].map((child) =>
      ["data-recap", "data-short"].find((a) => child.hasAttribute(a)),
    );
    expect(order.filter(Boolean)).toEqual(["data-recap", "data-short"]);
    card.setFlows(buildFlowModel(fakeProfile(), "sells", () => true));
    expect(recap.hidden).toBe(false);
    expect(text(must('[data-recap-line="amount"]'))).toContain("a vendu");
    card.setFlows(buildFlowModel(fakeProfile(), "buys", () => true));
    expect(text(must('[data-recap-line="amount"]'))).toContain("a acheté");
    card.setFlows(null);
    expect(recap.hidden).toBe(true);
  });

  it("dit « produits » et non « biens » : le mot « biens » ne reste que dans la bulle du terme", async () => {
    const { card } = await show();
    card.setFlows(buildFlowModel(fakeProfile(), "sells", () => true));
    expect(text(host)).not.toMatch(/\bbiens\b/);
    expect(text(must('[data-figure="sells-top"]'))).toContain(
      "de ses ventes de produits à l'étranger",
    );
    expect(
      must('[data-figure="sells-top"] .term-bubble').textContent,
    ).toContain("biens");
  });
});
