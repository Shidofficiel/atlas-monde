import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AppOptions, mountApp } from "./app.ts";
import { parseCountries } from "./geo/countries.ts";
import {
  fakeProfile,
  trackHashListeners,
  visibleText,
  withheldRussia,
} from "./testing.ts";

const countries = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);
const coverage = new Set(["FRA", "JPN"]);

type Load = NonNullable<NonNullable<AppOptions["card"]>["load"]>;

/** Un chargement qui n'aboutit jamais : on ne teste ici que quel pays est demandé. */
const pendingLoad = () => vi.fn<Load>(() => new Promise(() => {}));

function mount(load: Load = pendingLoad()): HTMLElement {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app manquant");
  mountApp(root, countries, {
    coverage,
    withheld: new Map([["RUS", withheldRussia()]]),
    card: { load },
  });
  return root;
}

function search(root: HTMLElement, text: string): void {
  const input = root.querySelector<HTMLInputElement>('[role="combobox"]');
  if (!input) throw new Error("recherche manquante");
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
  );
}

const cardIsOpen = (root: HTMLElement): boolean =>
  root.querySelector<HTMLElement>("aside.card")?.hidden === false;

function goTo(hash: string): void {
  history.replaceState(null, "", `/${hash}`);
  window.dispatchEvent(new Event("hashchange"));
}

let forgetHashListeners = (): void => {};
beforeEach(() => {
  history.replaceState(null, "", "/");
  forgetHashListeners = trackHashListeners();
});
afterEach(() => {
  forgetHashListeners();
  history.replaceState(null, "", "/");
});

describe("recherche", () => {
  it("la barre du haut contient le champ de recherche", () => {
    expect(mount().querySelector(".topbar [role='combobox']")).not.toBeNull();
  });

  it("choisir France ouvre sa fiche et met #FRA dans l'adresse", () => {
    const load = pendingLoad();
    const root = mount(load);
    search(root, "fra");
    expect(cardIsOpen(root)).toBe(true);
    expect(load).toHaveBeenCalledExactlyOnceWith("FRA");
    expect(location.hash).toBe("#FRA");
  });

  it("choisir l'Allemagne (sans fiche) affiche le même message qu'un clic, sans fiche ni hash", async () => {
    const load = pendingLoad();
    const root = mount(load);
    search(root, "allemagne");
    expect(load).not.toHaveBeenCalled();
    expect(cardIsOpen(root)).toBe(false);
    await vi.waitFor(() =>
      expect(root.querySelector(".toast")?.textContent).toBe(
        "Allemagne : pas encore de fiche.",
      ),
    );
    expect(location.hash).toBe("");
  });
});

describe("recherche d'un pays retenu", () => {
  it("choisir la Russie (Entrée) dit pourquoi elle n'a pas de fiche, sans rien ouvrir", async () => {
    const root = mount();
    search(root, "russie");
    expect(cardIsOpen(root)).toBe(false);
    await vi.waitFor(() =>
      expect(visibleText(root.querySelector(".toast"))).toContain(
        "Pas de chiffres du commerce publiés par l'ONU (UN Comtrade) après 2021.",
      ),
    );
    expect(location.hash).toBe("");
  });
});

describe("lien direct", () => {
  it("#JPN ouvre le Japon au chargement", () => {
    history.replaceState(null, "", "/#JPN");
    const load = pendingLoad();
    const root = mount(load);
    expect(load).toHaveBeenCalledExactlyOnceWith("JPN");
    expect(cardIsOpen(root)).toBe(true);
    expect(
      root.querySelector('path[data-iso3="JPN"]')?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(root.querySelector('[role="status"]')?.textContent).toBe(
      "Fiche ouverte : Japon",
    );
  });

  it.each(["#XXX", "#nimporte-quoi", "#"])(
    "%s est ignoré sans erreur",
    (hash) => {
      history.replaceState(null, "", `/${hash}`);
      const load = pendingLoad();
      const root = mount(load);
      expect(load).not.toHaveBeenCalled();
      expect(cardIsOpen(root)).toBe(false);
      expect(root.querySelector(".toast")?.textContent).toBe("");
    },
  );

  it("#DEU (sans fiche) affiche le message au lieu d'une fiche", async () => {
    history.replaceState(null, "", "/#DEU");
    const root = mount();
    expect(cardIsOpen(root)).toBe(false);
    await vi.waitFor(() =>
      expect(root.querySelector(".toast")?.textContent).toBe(
        "Allemagne : pas encore de fiche.",
      ),
    );
  });

  it("#DEU au chargement : le hash est vidé, puisqu'aucune fiche n'est ouverte", () => {
    history.replaceState(null, "", "/#DEU");
    mount();
    expect(location.hash).toBe("");
  });

  it("#DEU collé pendant qu'une fiche est ouverte : le hash redit la fiche ouverte, sans nouvelle entrée", () => {
    const root = mount();
    goTo("#FRA");
    const length = history.length;
    goTo("#DEU");
    expect(cardIsOpen(root)).toBe(true);
    expect(root.querySelector('[role="status"]')?.textContent).toBe(
      "Fiche ouverte : France",
    );
    expect(location.hash).toBe("#FRA");
    expect(history.length).toBe(length);
  });

  it("le hash suit la sélection : clic sur un pays, puis fermeture", () => {
    const root = mount();
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(location.hash).toBe("#FRA");
    root
      .querySelector("aside.card")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    expect(location.hash).toBe("");
    expect(location.href).not.toContain("#");
  });

  it("le bouton retour (hashchange) change de pays puis ferme la fiche", () => {
    const load = pendingLoad();
    const root = mount(load);
    goTo("#FRA");
    expect(load).toHaveBeenLastCalledWith("FRA");
    goTo("#JPN");
    expect(load).toHaveBeenLastCalledWith("JPN");
    goTo("");
    expect(cardIsOpen(root)).toBe(false);
  });

  it("une fiche qui finit de charger entre le retour arrière et son hashchange ne remet pas l'ancien pays dans l'adresse", async () => {
    let finishJapan: (profile: ReturnType<typeof fakeProfile>) => void =
      () => {};
    const load = vi.fn<Load>(
      (iso3) =>
        new Promise((resolve) => {
          if (iso3 === "JPN") finishJapan = resolve;
        }),
    );
    mount(load);
    goTo("#FRA");
    goTo("#JPN");
    const entries = history.length;
    // Le navigateur a déjà reculé ; son `hashchange` n'est pas encore arrivé.
    history.replaceState(null, "", "/#FRA");
    finishJapan(fakeProfile());
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(location.hash).toBe("#FRA");
    expect(history.length).toBe(entries);
  });

  it("un hash invalide reçu en cours de route ne ferme pas la fiche ouverte", () => {
    const root = mount();
    goTo("#FRA");
    goTo("#XXX");
    expect(cardIsOpen(root)).toBe(true);
  });
});
