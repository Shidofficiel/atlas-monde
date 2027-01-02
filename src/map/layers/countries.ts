import type { GeoPath } from "d3-geo";
import { svgEl } from "../../dom.ts";
import type { Country } from "../../geo/countries.ts";
import type { Layer } from "./layer.ts";

export type CountriesHandlers = {
  onChoose: (iso3: string) => void;
  onDismiss: () => void;
  onFocus: (iso3: string) => void;
};

export function createCountriesLayer(
  countries: readonly Country[],
  toPath: GeoPath,
  handlers: CountriesHandlers,
): Layer {
  const shapes = new Map(
    countries.map((country) => [country.iso3, countryShape(country, toPath)]),
  );
  let highlighted: SVGPathElement | undefined;

  return {
    mount(parent) {
      parent.append(...shapes.values());
      listenToCountries(parent, handlers);
    },
    update({ selected }) {
      if (highlighted) setHighlight(highlighted, false);
      highlighted = selected === null ? undefined : shapes.get(selected);
      if (highlighted) setHighlight(highlighted, true);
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
  const title = svgEl("title");
  title.textContent = country.nameFr;
  shape.append(title);
  return shape;
}

function setHighlight(shape: SVGPathElement, on: boolean): void {
  shape.classList.toggle("selected", on);
  shape.setAttribute("aria-pressed", String(on));
}

function iso3Of(event: Event): string | null {
  if (!(event.target instanceof Element)) return null;
  const shape = event.target.closest("path[data-iso3]");
  return shape?.getAttribute("data-iso3") ?? null;
}

function listenToCountries(
  parent: SVGGElement,
  { onChoose, onDismiss, onFocus }: CountriesHandlers,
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
