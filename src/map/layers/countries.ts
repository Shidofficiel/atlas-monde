import type { GeoPath } from "d3-geo";
import { svgEl } from "../../dom.ts";
import type { Country } from "../../geo/countries.ts";
import {
  NO_WITHHELD,
  type Withheld,
  type WithheldEntry,
} from "../../schema/withheld.ts";
import { noFicheLabel } from "../../text/withheld.ts";
import type { Layer, LayerState } from "./layer.ts";

export type CountriesHandlers = {
  /** Un pays avec fiche a été choisi (clic, Entrée ou Espace). */
  onChoose: (iso3: string) => void;
  /** Un pays sans fiche a été choisi : rien à ouvrir. */
  onUnavailable: (iso3: string) => void;
  onDismiss: () => void;
  onFocus: (iso3: string) => void;
};

type Coverage = LayerState["coverage"];

export function createCountriesLayer(
  countries: readonly Country[],
  toPath: GeoPath,
  handlers: CountriesHandlers,
): Layer {
  const shapes = new Map(
    countries.map((country) => [country.iso3, countryShape(country, toPath)]),
  );
  const names = new Map(
    countries.map((country) => [country.iso3, country.nameFr]),
  );
  const glows = new Map<string, SVGPathElement>();
  /** Tout ce que cette couche dessine : d'autres couches (noms, flèches) se posent au-dessus. */
  const group = svgEl("g", { class: "countries" });
  // Trois sous-groupes, du dessous au dessus : les pays sans fiche, ceux avec fiche, leurs halos.
  // L'ordre de dessin ne dépend que de la couverture, jamais de l'historique des changements.
  const withoutProfileLayer = svgEl("g");
  const withProfileLayer = svgEl("g");
  const glowLayer = svgEl("g", {
    class: "country-glows",
    "aria-hidden": "true",
  });
  group.append(withoutProfileLayer, withProfileLayer, glowLayer);
  let coverage: Coverage = null;
  let withheld: Withheld = NO_WITHHELD;
  let highlighted: string | undefined;

  const hasProfile = (iso3: string): boolean =>
    coverage === null || coverage.has(iso3);

  /** Les pays avec fiche passent au-dessus de leurs voisins, et reçoivent un halo. */
  function applyCoverage(next: Coverage, nextWithheld: Withheld): void {
    coverage = next;
    withheld = nextWithheld;
    glows.clear();
    const withProfile: SVGPathElement[] = [];
    const withoutProfile: SVGPathElement[] = [];
    for (const [iso3, shape] of shapes) {
      setAvailability(
        shape,
        names.get(iso3) ?? iso3,
        next?.has(iso3) ?? null,
        nextWithheld.get(iso3),
      );
      if (next?.has(iso3)) {
        withProfile.push(shape);
        glows.set(iso3, glowShape(shape));
      } else {
        withoutProfile.push(shape);
      }
    }
    withoutProfileLayer.replaceChildren(...withoutProfile);
    withProfileLayer.replaceChildren(...withProfile);
    glowLayer.replaceChildren(...glows.values());
  }

  function highlight(selected: string | null): void {
    if (highlighted) setHighlight(highlighted, false);
    highlighted = selected ?? undefined;
    if (highlighted) setHighlight(highlighted, true);
  }

  function setHighlight(iso3: string, on: boolean): void {
    const shape = shapes.get(iso3);
    if (shape) {
      shape.classList.toggle("selected", on);
      shape.setAttribute("aria-pressed", String(on));
    }
    glows.get(iso3)?.classList.toggle("selected", on);
  }

  return {
    mount(parent) {
      withoutProfileLayer.append(...shapes.values());
      parent.append(group);
      listenToCountries(group, {
        ...handlers,
        onChoose: (iso3) =>
          hasProfile(iso3)
            ? handlers.onChoose(iso3)
            : handlers.onUnavailable(iso3),
      });
    },
    update(state) {
      if (state.coverage !== coverage || state.withheld !== withheld) {
        applyCoverage(state.coverage, state.withheld);
      }
      highlight(state.selected);
    },
  };
}

function countryShape(country: Country, toPath: GeoPath): SVGPathElement {
  const shape = svgEl("path", {
    d: toPath(country.feature) ?? "",
    "data-iso3": country.iso3,
    class: "country",
    tabindex: "0",
    role: "button",
    "aria-label": country.nameFr,
    "aria-pressed": "false",
  });
  shape.append(svgEl("title"));
  setAvailability(shape, country.nameFr, null, undefined);
  return shape;
}

/**
 * Un pays sans fiche sort de l'ordre de tabulation et le dit aux lecteurs d'écran, avec la raison
 * quand nous l'avons vérifiée.
 * `null` : couverture inconnue, le pays reste utilisable comme avant.
 */
function setAvailability(
  shape: SVGPathElement,
  name: string,
  hasProfile: boolean | null,
  withheld: WithheldEntry | undefined,
): void {
  const label = hasProfile === false ? noFicheLabel(name, withheld) : name;
  shape.setAttribute("aria-label", label);
  shape.setAttribute("tabindex", hasProfile === false ? "-1" : "0");
  setOptionalAttribute(shape, "data-has-profile", hasProfile?.toString());
  setOptionalAttribute(
    shape,
    "aria-disabled",
    hasProfile === false ? "true" : undefined,
  );
  const title = shape.querySelector("title");
  if (title) title.textContent = label;
}

function setOptionalAttribute(
  node: Element,
  name: string,
  value: string | undefined,
): void {
  if (value === undefined) node.removeAttribute(name);
  else node.setAttribute(name, value);
}

/** Second contour, large et transparent, qui donne un halo sans filtre SVG. */
function glowShape(shape: SVGPathElement): SVGPathElement {
  return svgEl("path", {
    d: shape.getAttribute("d") ?? "",
    class: "country-glow",
  });
}

function iso3Of(event: Event): string | null {
  if (!(event.target instanceof Element)) return null;
  const shape = event.target.closest("path[data-iso3]");
  return shape?.getAttribute("data-iso3") ?? null;
}

function listenToCountries(
  parent: SVGGElement,
  {
    onChoose,
    onDismiss,
    onFocus,
  }: Pick<CountriesHandlers, "onChoose" | "onDismiss" | "onFocus">,
): void {
  parent.addEventListener("click", (event) => {
    const iso3 = iso3Of(event);
    if (iso3 !== null) onChoose(iso3);
  });
  parent.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      onDismiss();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    const iso3 = iso3Of(event);
    if (iso3 === null) return;
    event.preventDefault();
    onChoose(iso3);
  });
  parent.addEventListener("focusin", (event) => {
    const iso3 = iso3Of(event);
    if (iso3 !== null) onFocus(iso3);
  });
}
