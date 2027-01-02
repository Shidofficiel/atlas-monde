import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { mountApp } from "./app.ts";
import type { CardOptions } from "./card/card.ts";
import { parseCountries } from "./geo/countries.ts";
import { fakeProfile } from "./testing.ts";

const countries = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);

function mount(
  withCountries = false,
  load: CardOptions["load"] = () => Promise.reject(new Error("HTTP 404")),
  coverage: ReadonlySet<string> | null = null,
): HTMLElement {
  // La sélection s'écrit dans l'adresse : chaque test repart sans lien direct.
  history.replaceState(null, "", "/");
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app manquant");
  mountApp(root, withCountries ? countries : [], { card: { load }, coverage });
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
    const note = mount().querySelector<HTMLElement>('[role="note"]');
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

    it("un clic sur l'Allemagne ne charge rien et affiche un message court", () => {
      const load = vi.fn<NonNullable<CardOptions["load"]>>();
      const root = mount(true, load, coverage);
      root
        .querySelector('path[data-iso3="DEU"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(load).not.toHaveBeenCalled();
      expect(root.querySelector("aside.card")?.hasAttribute("hidden")).toBe(
        true,
      );
      expect(root.querySelector(".toast")?.textContent).toBe(
        "Pas encore de données pour Allemagne",
      );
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
});
