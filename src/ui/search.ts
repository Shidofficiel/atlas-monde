import { el, svgEl } from "../dom.ts";
import type { Country } from "../geo/countries.ts";
import { NO_WITHHELD, type Withheld } from "../schema/withheld.ts";
import { shortReason } from "../text/withheld.ts";
import { createCountryFinder, type SearchResult } from "./search-match.ts";

export type SearchOptions = {
  countries: readonly Country[];
  /** Lue à chaque frappe : la couverture peut arriver après le montage. */
  coverage: () => ReadonlySet<string> | null;
  /** Les pays vérifiés et retenus : leur raison courte se lit sous leur nom. */
  withheld?: () => Withheld;
  /** Un pays a été choisi, avec ou sans fiche : c'est à l'appelant de décider quoi afficher. */
  onChoose: (iso3: string) => void;
};

const FIELD_ID = "search-field";
const LIST_ID = "search-list";

const BADGES = new Map<boolean | null, string>([
  [true, "Fiche"],
  [false, "Pas de fiche"],
]);

/**
 * Champ « Chercher un pays » : un combobox ARIA (saisie + liste de choix).
 * Sur petit écran, une loupe déplie le champ au-dessus de la barre.
 */
export function createSearch({
  countries,
  coverage,
  withheld = () => NO_WITHHELD,
  onChoose,
}: SearchOptions): HTMLElement {
  const find = createCountryFinder(countries);

  const toggle = el("button", undefined, {
    type: "button",
    class: "search-toggle",
    "aria-label": "Chercher un pays",
    "aria-controls": FIELD_ID,
    "aria-expanded": "false",
  });
  toggle.append(magnifier());
  const input = el("input", undefined, {
    type: "text",
    role: "combobox",
    "aria-label": "Chercher un pays",
    placeholder: "Chercher un pays",
    "aria-autocomplete": "list",
    "aria-controls": LIST_ID,
    "aria-expanded": "false",
    autocomplete: "off",
    spellcheck: "false",
    class: "search-input",
  });
  const listbox = el("ul", undefined, {
    id: LIST_ID,
    role: "listbox",
    "aria-label": "Pays trouvés",
    class: "search-list",
  });
  listbox.hidden = true;
  // Annonce le nombre de résultats. Pas de `role="status"` : la fiche a déjà le sien.
  const status = el("p", undefined, {
    "aria-live": "polite",
    class: "visually-hidden",
  });
  const field = el("div", undefined, { id: FIELD_ID, class: "search-field" });
  field.append(input, listbox, status);
  const root = el("div", undefined, { class: "search" });
  root.append(toggle, field);

  let results: SearchResult[] = [];
  let activeIndex = -1;

  const isOpen = (): boolean => !listbox.hidden;

  function optionAt(index: number): HTMLElement | undefined {
    return listbox.children[index] instanceof HTMLElement
      ? listbox.children[index]
      : undefined;
  }

  function setActive(index: number): void {
    optionAt(activeIndex)?.setAttribute("aria-selected", "false");
    activeIndex = index;
    const option = optionAt(index);
    option?.setAttribute("aria-selected", "true");
    option?.scrollIntoView?.({ block: "nearest" });
    if (option) input.setAttribute("aria-activedescendant", option.id);
    else input.removeAttribute("aria-activedescendant");
  }

  function showResults(): void {
    results = find(input.value, coverage());
    const reasons = withheld();
    listbox.replaceChildren(
      ...results.map((result, index) =>
        optionFor(result, index, shortReason(reasons.get(result.iso3))),
      ),
    );
    listbox.hidden = false;
    input.setAttribute("aria-expanded", "true");
    status.textContent = describeCount(results.length);
    setActive(-1);
  }

  function closeList(): void {
    listbox.hidden = true;
    input.setAttribute("aria-expanded", "false");
    setActive(-1);
  }

  function setExpanded(expanded: boolean): void {
    root.toggleAttribute("data-open", expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
  }

  function collapse(): void {
    const hadFocus = field.contains(document.activeElement);
    closeList();
    setExpanded(false);
    // Sur grand écran la loupe est masquée : `focus()` n'y fait rien et le champ garde le focus.
    if (hadFocus) toggle.focus();
  }

  function choose(iso3: string): void {
    input.value = "";
    collapse();
    onChoose(iso3);
  }

  function moveActive(step: 1 | -1): void {
    if (!isOpen()) showResults();
    if (results.length === 0) return;
    setActive((activeIndex + step + results.length) % results.length);
  }

  function chooseActive(): void {
    const result = results[Math.max(activeIndex, 0)];
    if (result) choose(result.iso3);
  }

  function handleEscape(): void {
    if (isOpen()) closeList();
    else if (input.value !== "") input.value = "";
    else collapse();
  }

  const KEY_ACTIONS = new Map<string, () => void>([
    ["ArrowDown", () => moveActive(1)],
    ["ArrowUp", () => moveActive(-1)],
    // Sans flèche, Entrée prend le premier résultat : « fra » puis Entrée ouvre la France.
    ["Enter", () => isOpen() && chooseActive()],
    ["Escape", handleEscape],
  ]);

  input.addEventListener("keydown", (event) => {
    // Pendant une saisie avec un éditeur de méthode de saisie, ces touches valident la composition.
    const action = event.isComposing ? undefined : KEY_ACTIONS.get(event.key);
    if (!action) return;
    event.preventDefault();
    action();
  });
  input.addEventListener("input", showResults);
  input.addEventListener("click", () => isOpen() || showResults());
  // Garde le focus dans le champ quand on clique sur un choix.
  listbox.addEventListener("mousedown", (event) => event.preventDefault());
  listbox.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const iso3 = event.target.closest("[data-iso3]")?.getAttribute("data-iso3");
    if (iso3) choose(iso3);
  });
  root.addEventListener("focusout", (event) => {
    if (
      event.relatedTarget instanceof Node &&
      root.contains(event.relatedTarget)
    )
      return;
    closeList();
    setExpanded(false);
  });
  toggle.addEventListener("click", () => {
    setExpanded(true);
    input.focus();
  });

  return root;
}

function optionFor(
  { iso3, nameFr, hasProfile }: SearchResult,
  index: number,
  reason: string | undefined,
) {
  const option = el("li", undefined, {
    id: `search-option-${index}`,
    role: "option",
    "aria-selected": "false",
    "data-iso3": iso3,
    "data-has-profile": String(hasProfile),
    class: "search-option",
  });
  const name = el("span", undefined, { class: "search-name" });
  name.append(el("span", nameFr));
  // Seulement là où nous avons vérifié : jamais de raison pour un pays non étudié.
  if (reason !== undefined && hasProfile === false) {
    name.append(el("span", reason, { class: "search-reason" }));
  }
  option.append(name);
  const badge = BADGES.get(hasProfile);
  if (badge) option.append(el("span", badge, { class: "search-badge" }));
  return option;
}

function describeCount(count: number): string {
  if (count === 0) return "Aucun résultat";
  return count === 1 ? "1 résultat" : `${count} résultats`;
}

function magnifier(): SVGSVGElement {
  const icon = svgEl("svg", {
    viewBox: "0 0 24 24",
    width: "20",
    height: "20",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "aria-hidden": "true",
  });
  icon.append(
    svgEl("circle", { cx: "11", cy: "11", r: "7" }),
    svgEl("path", { d: "m20 20-4-4" }),
  );
  return icon;
}
