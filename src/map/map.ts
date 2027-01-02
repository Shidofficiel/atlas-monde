import { geoPath } from "d3-geo";
import { svgEl } from "../dom.ts";
import type { Country } from "../geo/countries.ts";
import { createZoomControls } from "./controls.ts";
import { createHatch } from "./hatch.ts";
import { labelView } from "./labels/placement.ts";
import { createCountriesLayer } from "./layers/countries.ts";
import { createLabelsLayer } from "./layers/labels.ts";
import {
  createProjection,
  homeFocus,
  MAP_HEIGHT,
  MAP_WIDTH,
} from "./projection.ts";
import { createZoom } from "./zoom.ts";

/** Attente après le dernier `resize` avant de replacer les noms. */
const RESIZE_DELAY_MS = 150;

export type MapOptions = {
  /** Appelé avec l'ISO3 du pays sélectionné, ou `null` à la désélection. */
  onSelect?: (iso3: string | null) => void;
  /** Appelé quand on choisit un pays qui n'a pas de fiche. */
  onUnavailable?: (iso3: string) => void;
};

export type MapController = {
  select: (iso3: string | null) => void;
  /** ISO3 des pays avec fiche, ou `null` si on ne sait pas encore lesquels. */
  setCoverage: (coverage: ReadonlySet<string> | null) => void;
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
  const projection = createProjection(countries);
  const toPath = geoPath(projection);
  const byIso3 = new Map(countries.map((c) => [c.iso3, c]));

  const svg = svgEl("svg", {
    viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`,
    class: "map",
    role: "group",
    "aria-label": "Carte du monde",
  });
  const hatch = createHatch();
  const layer = svgEl("g");
  const labelsLayer = createLabelsLayer(countries, projection);
  let hasMoved = false;
  svg.append(hatch.defs, layer);
  const zoom = createZoom(svg, layer, {
    homeFocus: homeFocus(projection),
    onZoom: (scale) => {
      hatch.setZoom(scale);
      labelsLayer.setMoving(true);
      hasMoved = true;
    },
    onEnd: () => {
      // Un simple clic termine aussi un « zoom » : rien à replacer s'il n'a rien bougé.
      if (hasMoved) relayoutLabels();
      hasMoved = false;
      labelsLayer.setMoving(false);
    },
  });

  let selected: string | null = null;
  let coverage: ReadonlySet<string> | null = null;

  const countriesLayer = createCountriesLayer(countries, toPath, {
    onChoose: choose,
    onUnavailable: (iso3) => options.onUnavailable?.(iso3),
    onDismiss: () => {
      if (selected !== null) choose(null);
    },
    onFocus: (iso3) => {
      const country = byIso3.get(iso3);
      if (country) zoom.revealPoint(toPath.centroid(country.feature));
    },
  });
  countriesLayer.mount(layer);
  labelsLayer.mount(layer);

  function select(iso3: string | null): void {
    selected = iso3 !== null && byIso3.has(iso3) ? iso3 : null;
    updateLayers();
  }

  function setCoverage(next: ReadonlySet<string> | null): void {
    coverage = next;
    updateLayers();
  }

  function updateLayers(): void {
    for (const mapLayer of [countriesLayer, labelsLayer]) {
      mapLayer.update({ selected, coverage });
    }
  }

  function relayoutLabels(): void {
    labelsLayer.relayout(labelView(zoom.transform(), zoom.viewport()));
  }

  function choose(iso3: string | null): void {
    select(iso3);
    options.onSelect?.(selected);
  }

  const controls = createZoomControls(zoom);
  host.append(controls, svg);
  zoom.startAtHome();
  // Une vue de départ sans zoom ne déclenche pas de « fin de zoom » : on place les noms ici.
  relayoutLabels();
  const relayoutOnResize = debounced(relayoutLabels, RESIZE_DELAY_MS);
  window.addEventListener("resize", relayoutOnResize);

  return {
    select,
    setCoverage,
    focusCountry: (iso3) =>
      svg.querySelector<SVGElement>(`path[data-iso3="${iso3}"]`)?.focus(),
    zoomBy: zoom.zoomBy,
    resetZoom: zoom.reset,
    selected: () => selected,
    destroy: () => {
      window.removeEventListener("resize", relayoutOnResize);
      zoom.destroy();
      controls.remove();
      svg.remove();
    },
  };
}

function debounced(action: () => void, delayMs: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(action, delayMs);
  };
}
