import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountApp } from "./app.ts";
import type { CardOptions } from "./card/card.ts";
import { parseCountries } from "./geo/countries.ts";
import { countryProfile } from "./schema/profile.ts";
import type { Withheld } from "./schema/withheld.ts";
import {
  fakeProfile,
  trackHashListeners,
  visibleText,
  withheldRussia,
} from "./testing.ts";

const realProfile = (iso3: string) =>
  countryProfile.parse(
    JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
  );

const countries = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);

let forgetHashListeners = (): void => {};
beforeEach(() => {
  forgetHashListeners = trackHashListeners();
});
afterEach(() => forgetHashListeners());

function mount(
  withCountries = false,
  load: CardOptions["load"] = () => Promise.reject(new Error("HTTP 404")),
  coverage: ReadonlySet<string> | null = null,
  withheld: Withheld = new Map(),
): HTMLElement {
  // La sélection s'écrit dans l'adresse : chaque test repart sans lien direct.
  history.replaceState(null, "", "/");
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app manquant");
  mountApp(root, withCountries ? countries : [], {
    card: { load },
    coverage,
    withheld,
  });
  return root;
}

describe("mountApp", () => {
  it("affiche le titre dans #app", () => {
    expect(mount().querySelector("h1")?.textContent).toBe("Atlas Monde");
  });

  it("monte la carte dans la zone principale, à côté de la barre du haut", () => {
    const root = mount(true);
    expect(root.querySelector("header.topbar h1")?.textContent).toBe(
      "Atlas Monde",
    );
    expect(root.querySelector("main svg.map")).not.toBeNull();
    const links = [...root.querySelectorAll("header.topbar nav a")];
    expect(links.map((a) => a.textContent)).toEqual([
      "Méthodologie",
      "Crédits",
    ]);
  });

  it("affiche une ligne courte sur les frontières contestées, texte complet à la demande", () => {
    const note = mount().querySelector<HTMLElement>(".borders-line");
    expect(note?.textContent).toContain("Natural Earth");
    expect(note?.textContent).toContain("contest");
    const button = note?.querySelector("button");
    const full = note?.querySelector<HTMLElement>(
      `#${button?.getAttribute("aria-describedby")}`,
    );
    expect(full?.hidden).toBe(true);
    button?.click();
    expect(button?.getAttribute("aria-expanded")).toBe("true");
    expect(full?.hidden).toBe(false);
    expect(full?.textContent).toContain("Cachemire");
  });

  it("la fiche est fermée tant que rien n'est choisi ; une zone d'état annonce l'ouverture et la fermeture", () => {
    const root = mount(true);
    const card = root.querySelector<HTMLElement>("aside.card");
    const status = root.querySelector<HTMLElement>('[role="status"]');
    expect(card?.hidden).toBe(true);
    expect(status?.getAttribute("aria-live")).toBe("polite");
    expect(status?.textContent).toBe("");
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(status?.textContent).toBe("Fiche ouverte : France");
    card?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(status?.textContent).toBe("");
  });

  it("le bouton Fermer remet la sélection à null et rend le focus au pays", async () => {
    const root = mount(true, () => Promise.resolve(fakeProfile()));
    const fra = root.querySelector<SVGPathElement>('path[data-iso3="FRA"]');
    fra?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const card = root.querySelector<HTMLElement>("aside.card");
    expect(card?.hidden).toBe(false);
    await vi.waitFor(() =>
      expect(card?.querySelector("h2")?.textContent).toContain("Pays Fictif"),
    );
    const close = [...(card?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent === "Fermer",
    );
    close?.click();
    expect(card?.hidden).toBe(true);
    expect(card?.querySelector("h2")).toBeNull();
    expect(fra?.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(fra);
  });

  it("Échap dans la fiche la ferme", async () => {
    const root = mount(true, () => Promise.resolve(fakeProfile()));
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const card = root.querySelector<HTMLElement>("aside.card");
    card?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(card?.hidden).toBe(true);
  });

  it("affiche « Fiche indisponible » au clic sur un pays sans fiche, et Échap désélectionne", async () => {
    const root = mount(true);
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(root.querySelector("aside.card")?.textContent).toContain(
        "Fiche indisponible",
      ),
    );
    expect(root.querySelector("aside.card")?.textContent).toContain("France");
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    expect(root.querySelector("aside.card")?.textContent).not.toContain(
      "France",
    );
  });

  it("affiche la fiche chargée avec ses sources au clic sur un pays", async () => {
    const root = mount(true, () => Promise.resolve(fakeProfile()));
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(
        root.querySelectorAll("aside.card [data-fact] a[data-source]").length,
      ).toBeGreaterThan(10),
    );
    expect(root.querySelector("aside.card h2")?.textContent).toContain(
      "Pays Fictif",
    );
  });

  it("un nouveau clic sur le même pays retente le chargement de la fiche", async () => {
    const load = vi
      .fn<NonNullable<CardOptions["load"]>>()
      .mockRejectedValueOnce(new Error("HTTP 503"))
      .mockResolvedValue(fakeProfile());
    const root = mount(true, load);
    const click = () =>
      root
        .querySelector('path[data-iso3="FRA"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    click();
    await vi.waitFor(() =>
      expect(root.querySelector("aside.card")?.textContent).toContain(
        "Fiche indisponible",
      ),
    );
    click();
    await vi.waitFor(() =>
      expect(root.querySelector("aside.card h2")?.textContent).toContain(
        "Pays Fictif",
      ),
    );
  });

  describe("pays sans fiche", () => {
    const coverage = new Set(["FRA"]);

    it("un clic sur l'Allemagne ne charge rien et affiche un message court", async () => {
      const load = vi.fn<NonNullable<CardOptions["load"]>>();
      const root = mount(true, load, coverage);
      root
        .querySelector('path[data-iso3="DEU"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(load).not.toHaveBeenCalled();
      expect(root.querySelector("aside.card")?.hasAttribute("hidden")).toBe(
        true,
      );
      await vi.waitFor(() =>
        expect(root.querySelector(".toast")?.textContent).toBe(
          "Allemagne : pas encore de fiche.",
        ),
      );
    });

    it("un clic sur la Russie, vérifiée, affiche sa raison sourcée avec le lien", async () => {
      const load = vi.fn<NonNullable<CardOptions["load"]>>();
      const root = mount(
        true,
        load,
        coverage,
        new Map([["RUS", withheldRussia()]]),
      );
      root
        .querySelector('path[data-iso3="RUS"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(load).not.toHaveBeenCalled();
      await vi.waitFor(() =>
        expect(visibleText(root.querySelector(".toast"))).toBe(
          "Russie : pas de fiche. Pas de chiffres du commerce publiés par l'ONU (UN Comtrade) après 2021. Vérifié le 2 janvier 2027. Source : UN Comtrade, 2024",
        ),
      );
      expect(root.querySelector(".toast a")?.getAttribute("href")).toBe(
        withheldRussia().queryUrl,
      );
    });

    it("la légende compte les pays avec fiche d'après l'index", () => {
      const legend = mount(true, undefined, coverage).querySelector(".legend");
      expect(legend?.textContent).toContain("Fiche disponible (1 pays)");
    });

    it("la France reste cliquable et l'Allemagne est hors de l'ordre de tabulation", () => {
      const root = mount(true, undefined, coverage);
      expect(
        root.querySelector('path[data-iso3="FRA"]')?.getAttribute("tabindex"),
      ).toBe("0");
      const deu = root.querySelector('path[data-iso3="DEU"]');
      expect(deu?.getAttribute("tabindex")).toBe("-1");
      expect(deu?.getAttribute("aria-disabled")).toBe("true");
    });

    it("la légende montre les deux états", () => {
      const legend = mount(true, undefined, coverage).querySelector(".legend");
      expect(legend?.textContent).toContain("Fiche disponible");
      expect(legend?.textContent).toContain("Pas de fiche");
    });
  });

  describe("flèches du commerce", () => {
    const openFrance = async () => {
      const root = mount(true, () => Promise.resolve(realProfile("FRA")));
      root
        .querySelector('path[data-iso3="FRA"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await vi.waitFor(() =>
        expect(root.querySelectorAll(".flow-hit")).toHaveLength(5),
      );
      return root;
    };
    const partners = (root: HTMLElement) =>
      [...root.querySelectorAll(".flow-hit")].map((hit) =>
        hit.getAttribute("data-partner"),
      );

    it("aucune flèche tant que rien n'est choisi", () => {
      const root = mount(true, () => Promise.resolve(realProfile("FRA")));
      expect(root.querySelectorAll(".flow-hit")).toHaveLength(0);
      expect(root.querySelector<HTMLElement>(".flows-legend")?.hidden).toBe(
        true,
      );
    });

    it("FRA : 5 flèches vers les clients déclarés, entre les pays et les noms", async () => {
      const root = await openFrance();
      expect(partners(root)).toEqual(["DEU", "USA", "ITA", "ESP", "BEL"]);
      const layers = [
        ...(root.querySelector("svg.map > g")?.children ?? []),
      ].map((child) => child.getAttribute("class"));
      expect(layers).toEqual(["countries", "flows", "country-labels"]);
      expect(root.querySelector<HTMLElement>(".flows-legend")?.hidden).toBe(
        false,
      );
    });

    it("le zoom vers les flèches compte la légende comme un obstacle, déjà montrée", async () => {
      const root = mount(true, () => Promise.resolve(realProfile("FRA")));
      const flowsLegend = root.querySelector<HTMLElement>(".flows-legend");
      const legendWasShown: boolean[] = [];
      const measure = vi
        .spyOn(HTMLElement.prototype, "getBoundingClientRect")
        .mockImplementation(function (this: HTMLElement) {
          if (this.classList.contains("legend")) {
            legendWasShown.push(flowsLegend?.hidden === false);
          }
          return new DOMRect();
        });
      root
        .querySelector('path[data-iso3="FRA"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await vi.waitFor(() => expect(legendWasShown).not.toHaveLength(0));
      measure.mockRestore();
      expect(legendWasShown).toEqual([true]);
    });

    it("la bascule Achats dessine les fournisseurs déclarés", async () => {
      const root = await openFrance();
      root
        .querySelector<HTMLButtonElement>('button[data-flow="buys"]')
        ?.click();
      expect(partners(root)).toEqual(["DEU", "CHN", "USA", "ITA", "ESP"]);
      expect(
        root
          .querySelector('button[data-flow="buys"]')
          ?.getAttribute("aria-pressed"),
      ).toBe("true");
      expect(
        root.querySelector(".flows-legend")?.getAttribute("data-flow"),
      ).toBe("buys");
    });

    it("survoler une ligne de la fiche met en avant la flèche, la quitter l'éteint", async () => {
      const root = await openFrance();
      root
        .querySelector("li[data-partner='ITA']")
        ?.dispatchEvent(new PointerEvent("pointerenter"));
      expect(
        root.querySelector(".flow[data-active]")?.getAttribute("data-partner"),
      ).toBe("ITA");
      root
        .querySelector("li[data-partner='ITA']")
        ?.dispatchEvent(new PointerEvent("pointerleave"));
      expect(root.querySelector(".flow[data-active]")).toBeNull();
    });

    it("survoler une flèche allume sa ligne dans la fiche et ne recharge pas la fiche", async () => {
      const load = vi.fn(() => Promise.resolve(realProfile("FRA")));
      const root = mount(true, load);
      root
        .querySelector('path[data-iso3="FRA"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await vi.waitFor(() =>
        expect(root.querySelectorAll(".flow-hit")).toHaveLength(5),
      );
      root
        .querySelector(".flow-hit[data-partner='USA']")
        ?.dispatchEvent(new FocusEvent("focus"));
      expect(
        root.querySelector(".flow[data-active]")?.getAttribute("data-partner"),
      ).toBe("USA");
      expect(load).toHaveBeenCalledTimes(1);
    });

    it("fiche en erreur : aucune flèche", async () => {
      const root = mount(true);
      root
        .querySelector('path[data-iso3="FRA"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await vi.waitFor(() =>
        expect(root.querySelector("aside.card")?.textContent).toContain(
          "Fiche indisponible",
        ),
      );
      expect(root.querySelectorAll(".flow-hit")).toHaveLength(0);
      expect(root.querySelector<HTMLElement>(".flows-legend")?.hidden).toBe(
        true,
      );
    });

    it("fermer la fiche efface les flèches", async () => {
      const root = await openFrance();
      root
        .querySelector("aside.card")
        ?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      expect(root.querySelectorAll(".flow-hit")).toHaveLength(0);
    });

    it("changer de pays efface les flèches de l'ancien avant l'arrivée de la nouvelle fiche", async () => {
      const load = (iso3: string) =>
        iso3 === "FRA"
          ? Promise.resolve(realProfile("FRA"))
          : new Promise<never>(() => {});
      const root = mount(true, load);
      const click = (iso3: string) =>
        root
          .querySelector(`path[data-iso3="${iso3}"]`)
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      click("FRA");
      await vi.waitFor(() => expect(partners(root)).toHaveLength(5));
      click("SAU");
      expect(partners(root)).toEqual([]);
    });
  });
});

describe("survol et état des échanges", () => {
  it("survoler une flèche ne reconstruit ni le panneau ni la pastille ouverte", async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.querySelector<HTMLElement>("#app") as HTMLElement;
    mountApp(root, countries, {
      card: { load: () => Promise.resolve(realProfile("SAU")) },
    });
    root
      .querySelector('path[data-iso3="SAU"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(root.querySelectorAll(".flow-hit")).toHaveLength(5),
    );
    const note = root.querySelector<HTMLDetailsElement>(".flow-chip-note");
    if (!note) throw new Error("pastille avec note absente");
    note.open = true;
    const row = root.querySelector(".flow-list li");
    root
      .querySelector(".flow-hit[data-partner='IND']")
      ?.dispatchEvent(new FocusEvent("focus"));
    expect(root.querySelector(".flow-chip-note")).toBe(note);
    expect(note.open).toBe(true);
    expect(root.querySelector(".flow-list li")).toBe(row);
  });
});
