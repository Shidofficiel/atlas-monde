import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Country } from "../geo/countries.ts";
import type { Withheld } from "../schema/withheld.ts";
import { withheldRussia } from "../testing.ts";
import { createSearch } from "./search.ts";

const country = (iso3: string, nameFr: string): Country => ({
  iso3,
  nameFr,
  feature: {
    type: "Feature",
    properties: { ISO_A3_EH: iso3, NAME_FR: nameFr },
    geometry: { type: "Point", coordinates: [0, 0] },
  },
});

const countries = [
  country("DEU", "Allemagne"),
  country("FRA", "France"),
  country("GUF", "Guyane française"),
  country("JPN", "Japon"),
];

function mount(
  coverage: ReadonlySet<string> | null = new Set(["FRA", "JPN"]),
  withheld: Withheld = new Map(),
) {
  const onChoose = vi.fn<(iso3: string) => void>();
  const root = createSearch({
    countries,
    coverage: () => coverage,
    withheld: () => withheld,
    onChoose,
  });
  document.body.replaceChildren(root);
  const input = root.querySelector<HTMLInputElement>('input[role="combobox"]');
  const listbox = root.querySelector<HTMLElement>('[role="listbox"]');
  const status = root.querySelector<HTMLElement>("[aria-live]");
  if (!input || !listbox || !status) throw new Error("recherche incomplète");
  const type = (text: string): void => {
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const press = (key: string): KeyboardEvent => {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(event);
    return event;
  };
  const options = (): string[] =>
    [...listbox.querySelectorAll('[role="option"]')].map(
      (option) => option.textContent ?? "",
    );
  return { root, input, listbox, status, onChoose, type, press, options };
}

describe("createSearch", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("est un combobox ARIA nommé, fermé au départ", () => {
    const { input, listbox } = mount();
    expect(input.getAttribute("aria-label")).toBe("Chercher un pays");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.getAttribute("aria-autocomplete")).toBe("list");
    expect(input.getAttribute("aria-controls")).toBe(listbox.id);
    expect(listbox.hidden).toBe(true);
  });

  it("taper « fra » propose France, marquée comme ayant une fiche", () => {
    const { input, type, options } = mount();
    type("fra");
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(options()[0]).toContain("France");
    expect(options()[0]).toContain("Fiche");
    expect(options()[0]).not.toContain("Pas de fiche");
  });

  it("marque Allemagne « Pas de fiche » et liste les pays avec fiche d'abord", () => {
    const { type, options } = mount();
    type("a");
    const listed = options();
    expect(listed.findIndex((o) => o.includes("Japon"))).toBeLessThan(
      listed.findIndex((o) => o.includes("Allemagne")),
    );
    expect(listed.find((o) => o.includes("Allemagne"))).toContain(
      "Pas de fiche",
    );
  });

  it("un pays retenu montre sa raison courte sous son nom, un pays non vérifié aucune", () => {
    const { type, options } = mount(
      new Set(["FRA", "JPN"]),
      new Map([["DEU", withheldRussia()]]),
    );
    type("a");
    const listed = options();
    expect(listed.find((o) => o.includes("Allemagne"))).toBe(
      "Allemagnepas de chiffres récents du commerce (ONU)Pas de fiche",
    );
    expect(listed.find((o) => o.includes("Guyane"))).toBe(
      "Guyane françaisePas de fiche",
    );
  });

  it("ne marque rien quand la couverture est inconnue", () => {
    const { type, options } = mount(null);
    type("all");
    expect(options()).toEqual(["Allemagne"]);
  });

  it("annonce le nombre de résultats", () => {
    const { type, status } = mount();
    type("fra");
    expect(status.textContent).toBe("2 résultats");
    type("france");
    expect(status.textContent).toBe("1 résultat");
    type("zzz");
    expect(status.textContent).toBe("Aucun résultat");
  });

  it("les flèches déplacent le choix (avec retour au début) et mettent à jour aria-activedescendant", () => {
    const { input, listbox, type, press } = mount();
    type("fra");
    const active = (): string | null =>
      listbox
        .querySelector('[aria-selected="true"]')
        ?.getAttribute("data-iso3") ?? null;
    expect(active()).toBeNull();
    press("ArrowDown");
    expect(active()).toBe("FRA");
    expect(input.getAttribute("aria-activedescendant")).toBe(
      listbox.querySelector('[aria-selected="true"]')?.id,
    );
    press("ArrowDown");
    expect(active()).toBe("GUF");
    press("ArrowDown");
    expect(active()).toBe("FRA");
    press("ArrowUp");
    expect(active()).toBe("GUF");
  });

  it("Entrée choisit le pays actif puis vide la saisie et ferme la liste", () => {
    const { input, listbox, type, press, onChoose } = mount();
    type("fra");
    press("ArrowDown");
    press("ArrowDown");
    press("Enter");
    expect(onChoose).toHaveBeenCalledExactlyOnceWith("GUF");
    expect(input.value).toBe("");
    expect(listbox.hidden).toBe(true);
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("Entrée sans flèche choisit le premier résultat", () => {
    const { type, press, onChoose } = mount();
    type("fra");
    press("Enter");
    expect(onChoose).toHaveBeenCalledExactlyOnceWith("FRA");
  });

  it("choisir un pays sans fiche le signale aussi (l'appelant décide quoi afficher)", () => {
    const { type, press, onChoose } = mount();
    type("allem");
    press("Enter");
    expect(onChoose).toHaveBeenCalledExactlyOnceWith("DEU");
  });

  it("Entrée ne fait rien quand il n'y a aucun résultat", () => {
    const { type, press, onChoose } = mount();
    type("zzz");
    press("Enter");
    expect(onChoose).not.toHaveBeenCalled();
  });

  it("un clic sur un résultat le choisit", () => {
    const { type, listbox, onChoose } = mount();
    type("jap");
    listbox
      .querySelector('[role="option"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith("JPN");
  });

  it("Échap ferme la liste, puis vide la saisie", () => {
    const { input, listbox, type, press } = mount();
    type("fra");
    const first = press("Escape");
    expect(first.defaultPrevented).toBe(true);
    expect(listbox.hidden).toBe(true);
    expect(input.value).toBe("fra");
    press("Escape");
    expect(input.value).toBe("");
  });

  it("flèche bas sur une saisie vide liste les pays avec fiche", () => {
    const { press, options, status } = mount();
    press("ArrowDown");
    expect(options().map((o) => o.replace("Fiche", ""))).toEqual([
      "France",
      "Japon",
    ]);
    expect(status.textContent).toBe("2 résultats");
  });

  it("la liste se ferme quand le focus sort de la recherche", () => {
    const { root, input, listbox, type } = mount();
    const outside = document.createElement("button");
    document.body.append(outside);
    type("fra");
    input.dispatchEvent(
      new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }),
    );
    expect(listbox.hidden).toBe(true);
    expect(root.isConnected).toBe(true);
  });

  it("le bouton loupe (mobile) déplie le champ et met le focus dedans", () => {
    const { root, input } = mount();
    const toggle = root.querySelector<HTMLButtonElement>(".search-toggle");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    toggle?.click();
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(input);
  });
});
