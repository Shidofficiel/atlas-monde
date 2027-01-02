import { svgEl } from "../dom.ts";
import type { Country } from "../geo/countries.ts";
import { createZoomControls } from "./controls.ts";
import { createCountriesLayer } from "./layers/countries.ts";
import { createPathGenerator, MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";
import { createZoom } from "./zoom.ts";

export type MapOptions = {
  /** Appelé avec l'ISO3 du pays sélectionné, ou `null` à la désélection. */
  onSelect?: (iso3: string | null) => void;
};

export type MapController = {
  select: (iso3: string | null) => void;
  focusCountry: (iso3: string) => void;
  zoomBy: (factor: number) => void;
  resetZoom: () => void;
  selected: () => string | null;
  destroy: () => void;
};

export function createMap(
  host: HTMLElement,
  countries: readonly Country[],
  options: MapOptions = {},
): MapController {
  const toPath = createPathGenerator(countries);
  const byIso3 = new Map(countries.map((c) => [c.iso3, c]));

  const svg = svgEl("svg", {
    viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`,
    class: "map",
    role: "group",
    "aria-label": "Carte du monde",
  });
  const layer = svgEl("g");
  svg.append(layer);
  const zoom = createZoom(svg, layer);

  let selected: string | null = null;

  const countriesLayer = createCountriesLayer(countries, toPath, {
    onChoose: choose,
    onDismiss: () => {
      if (selected !== null) choose(null);
    },
    onFocus: (iso3) => {
      const country = byIso3.get(iso3);
      if (country) zoom.revealPoint(toPath.centroid(country.feature));
    },
  });
  countriesLayer.mount(layer);

  function select(iso3: string | null): void {
    selected = iso3 !== null && byIso3.has(iso3) ? iso3 : null;
    countriesLayer.update({ selected });
  }

  function choose(iso3: string | null): void {
    select(iso3);
    options.onSelect?.(selected);
  }

  const controls = createZoomControls(zoom);
  host.append(controls, svg);

  return {
    select,
    focusCountry: (iso3) =>
      svg.querySelector<SVGElement>(`path[data-iso3="${iso3}"]`)?.focus(),
    zoomBy: zoom.zoomBy,
    resetZoom: zoom.reset,
    selected: () => selected,
    destroy: () => {
      zoom.destroy();
      controls.remove();
      svg.remove();
    },
  };
}
