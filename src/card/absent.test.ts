import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildFlowModel } from "../flows/model.ts";
import type { Country } from "../geo/countries.ts";
import { absentFact } from "../schema/fixtures.ts";
import { fakeProfile, visibleText } from "../testing.ts";
import { createFlowsLegend } from "../ui/flows-legend.ts";
import { createCard } from "./card.ts";
import { createFlowsPanel } from "./flows.ts";
import { createTradeRecap } from "./recap.ts";
import { renderSourcesNote } from "./sources-note.ts";

const country = { iso3: "XYZ", nameFr: "Pays Fictif" } as unknown as Country;
const TODAY = new Date("2026-12-20T00:00:00Z");
const SENTENCE =
  "Donnée récente indisponible : la Banque mondiale n'a pas publié de parts récentes pour les trois secteurs. Dernière année connue : 2022.";
const CONTRADICTION = "les deux sources se contredisent trop (écart de 109 %)";
const flat = (node: Element | null) =>
  visibleText(node)
    .replace(/\s+/g, " ")
    .replace(/\u00a0/g, " ")
    .trim();

const comtradeAbsent = () =>
  absentFact({
    sourceId: "comtrade",
    reason: CONTRADICTION,
    lastYear: undefined,
  });

/** Une fiche dont le total des ventes et ses classements sont retenus (écart de plus de 50 %). */
const withoutSales = () =>
  fakeProfile({
    "economy.exportsGoods": comtradeAbsent(),
    "economy.topExports": comtradeAbsent(),
    "economy.exportPartners": comtradeAbsent(),
  });

let host: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<aside id="host"></aside>';
  host = document.querySelector<HTMLElement>("#host") as HTMLElement;
});

async function show(profile = fakeProfile()) {
  const card = createCard(host, {
    load: vi.fn().mockResolvedValue(profile),
    today: () => TODAY,
  });
  await card.show(country);
  return card;
}

describe("parts des secteurs absentes", () => {
  beforeEach(async () => {
    await show(fakeProfile({ "economy.sectorShares": absentFact() }));
  });

  it("le fait dit la phrase simple, sans aucun chiffre de secteur", () => {
    const fact = host.querySelector("[data-fact='economy.sectorShares']");
    expect(flat(fact?.querySelector("[data-value]") ?? null)).toBe(SENTENCE);
    expect(
      host.querySelector("[data-fact^='economy.sectorShares.']"),
    ).toBeNull();
    expect(fact?.querySelector("[data-exact]")).toBeNull();
  });

  it("garde la source, le lien et la date de vérification, sans fiabilité inventée", () => {
    const fact = host.querySelector("[data-fact='economy.sectorShares']");
    const link = fact?.querySelector("a[data-source]");
    expect(link?.getAttribute("href")).toBe("https://example.org/worldbank");
    expect(flat(link ?? null)).toBe("Banque mondiale");
    expect(fact?.querySelector("[data-retrieved]")?.textContent).toMatch(
      /\d{2}\/\d{2}\/\d{4}/,
    );
    expect(fact?.querySelector("[data-confidence]")).toBeNull();
    expect(fact?.querySelector("[data-ref-year]")).toBeNull();
  });

  it("la vue courte reste complète : tuiles, phrase, tailles, dirigeants, sources", () => {
    const short = host.querySelector("[data-short]");
    expect(short?.querySelectorAll("[data-figure]")).toHaveLength(4);
    for (const selector of ["[data-sentence]", ".sizes", "[data-sources-note]"])
      expect(short?.querySelector(selector), selector).not.toBeNull();
  });

  it("chaque fait, présent ou absent, garde sa source et sa date", () => {
    for (const fact of host.querySelectorAll("[data-fact]")) {
      expect(
        fact.querySelector("a[data-source]"),
        fact.outerHTML,
      ).not.toBeNull();
      expect(fact.querySelector("[data-retrieved]")).not.toBeNull();
    }
  });
});

describe("ventes retenues (écart de plus de 50 %)", () => {
  beforeEach(async () => {
    await show(withoutSales());
  });

  it("les tuiles des ventes disent la raison, celles des achats gardent leurs chiffres", () => {
    for (const name of ["sells-top", "sells-partners"]) {
      const tile = host.querySelector(`[data-figure='${name}']`);
      expect(flat(tile)).toContain(
        `Donnée récente indisponible : ${CONTRADICTION}.`,
      );
      expect(tile?.querySelector("[data-absent]")).not.toBeNull();
    }
    expect(
      host.querySelector("[data-figure='buys-top'] .figure-value"),
    ).not.toBeNull();
    expect(
      host.querySelectorAll("[data-figure='buys-partners'] li"),
    ).toHaveLength(2);
  });

  it("la phrase de spécialité, qui cite les produits vendus, disparaît", () => {
    expect(host.querySelector("[data-sentence='specialty']")).toBeNull();
  });

  it("ne lève aucun avertissement de désaccord sur ce qui n'est pas publié", () => {
    expect(
      host.querySelector("[data-figure='sells-top'] [data-flag]"),
    ).toBeNull();
  });

  it("les détails gardent un fait absent par ligne, avec sa source", () => {
    for (const id of ["exportsGoods", "topExports", "exportPartners"]) {
      const fact = host.querySelector(`[data-fact='economy.${id}']`);
      expect(flat(fact?.querySelector("[data-absent]") ?? null)).toContain(
        CONTRADICTION,
      );
      expect(fact?.querySelector("a[data-source='comtrade']")).not.toBeNull();
    }
  });

  it("la note des sources ne compte pas l'année d'un fait absent", () => {
    const bubble = flat(
      renderSourcesNote(withoutSales()).querySelector(".term-bubble"),
    );
    expect(bubble).toMatch(/Données de \d{4}( à \d{4})? ;/);
  });
});

describe("flèches et résumé quand les ventes sont retenues", () => {
  const profile = withoutSales();

  it("pas de flèche, mais un modèle : la bascule Ventes / Achats reste utilisable", () => {
    const model = buildFlowModel(profile, "sells", () => true);
    expect(model).toMatchObject({
      flow: "sells",
      source: null,
      arrows: [],
      offMap: [],
    });
    expect(
      buildFlowModel(profile, "buys", () => true).arrows.length,
    ).toBeGreaterThan(0);
  });

  it("le résumé dit la raison une seule fois, puis qu'il n'y a pas de flèche", () => {
    const recap = createTradeRecap();
    document.body.replaceChildren(recap.element);
    recap.update(
      profile,
      buildFlowModel(profile, "sells", () => true),
    );
    const lines = [...recap.element.querySelectorAll("[data-recap-line]")].map(
      (l) => [l.getAttribute("data-recap-line"), flat(l)],
    );
    expect(lines.map(([name]) => name)).toEqual(["amount", "arrows", "source"]);
    expect(lines[0]?.[1]).toBe(
      `Donnée récente indisponible : ${CONTRADICTION}.`,
    );
    expect(lines[1]?.[1]).toBe("Aucune flèche à dessiner pour ce pays.");
    expect(lines[2]?.[1]).not.toContain("Fiabilité du total");
  });

  it("le résumé des achats reste celui d'avant", () => {
    const recap = createTradeRecap();
    recap.update(
      profile,
      buildFlowModel(profile, "buys", () => true),
    );
    expect(recap.element.querySelector("[data-absent]")).toBeNull();
    expect(
      flat(recap.element.querySelector("[data-recap-line='source']")),
    ).toContain("Fiabilité du total");
  });

  it("le panneau et la légende n'affichent aucune flèche ni source inventée", () => {
    const model = buildFlowModel(profile, "sells", () => true);
    const panel = createFlowsPanel({ onHighlight: vi.fn() });
    panel.update(model);
    expect(panel.element.querySelectorAll("li[data-partner]")).toHaveLength(0);
    expect(flat(panel.element.querySelector("[data-provenance]"))).toContain(
      "Aucune flèche",
    );
    const legend = createFlowsLegend();
    legend.update(model);
    expect(legend.element.hidden).toBe(false);
    expect(flat(legend.element)).toContain("Aucune flèche à dessiner");
    expect(legend.element.querySelector("[data-sample]")).toBeNull();
  });
});

describe("note du déclarant Comtrade", () => {
  const note = "France, Monaco";
  const profile = fakeProfile({ "economy.exportsGoods.reporterNote": note });

  it("s'affiche à côté du total dans le résumé, en mots simples", () => {
    const recap = createTradeRecap();
    recap.update(
      profile,
      buildFlowModel(profile, "sells", () => true),
    );
    expect(
      flat(recap.element.querySelector("[data-recap-line='amount']")),
    ).toContain(
      "Ce total est celui du groupe « France, Monaco », tel que l'ONU le déclare",
    );
  });

  it("s'affiche dans le détail du total, et pas ailleurs", async () => {
    await show(profile);
    expect(
      host.querySelector(
        "[data-fact='economy.exportsGoods'] [data-reporter-note]",
      ),
    ).not.toBeNull();
    expect(host.querySelectorAll("[data-reporter-note]")).toHaveLength(1);
  });

  it("ne s'affiche pas quand Comtrade n'en donne pas", async () => {
    await show();
    expect(host.querySelector("[data-reporter-note]")).toBeNull();
  });
});

describe("format de fiche inconnu", () => {
  it("la carte dit « fiche indisponible » au lieu de lire la moitié d'une fiche", async () => {
    const card = createCard(host, {
      load: vi.fn().mockRejectedValue(new Error("format 3")),
      today: () => TODAY,
    });
    await card.show(country);
    expect(flat(host)).toContain("Fiche indisponible pour ce pays.");
  });
});
