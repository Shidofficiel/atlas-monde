import { geoPath } from "d3-geo";
import { svgEl } from "../dom.ts";
import type { FlowModel } from "../flows/model.ts";
import type { Country } from "../geo/countries.ts";
import { NO_WITHHELD, type Withheld } from "../schema/withheld.ts";
import { createZoomControls } from "./controls.ts";
import { createFlowTooltip } from "./flow-tooltip.ts";
import type { Rect } from "./frame.ts";
import { createFramer } from "./framer.ts";
import { createHatch } from "./hatch.ts";
import { labelView } from "./labels/placement.ts";
import { labelSite } from "./labels/site.ts";
import { createCountriesLayer } from "./layers/countries.ts";
import { createFlowsLayer } from "./layers/flows.ts";
import { createLabelsLayer } from "./layers/labels.ts";
import {
  createProjection,
  homeFocus,
  MAP_HEIGHT,
  MAP_WIDTH,
} from "./projection.ts";
import { unitsPerPixel } from "./view.ts";
import { createZoom } from "./zoom.ts";

/** Attente après le dernier `resize` avant de replacer les noms. */
const RESIZE_DELAY_MS = 150;

export type MapOptions = {
  /** Appelé avec l'ISO3 du pays sélectionné, ou `null` à la désélection. */
  onSelect?: (iso3: string | null) => void;
  /** Appelé quand on choisit un pays qui n'a pas de fiche. */
  onUnavailable?: (iso3: string) => void;
  /** Appelé quand le survol ou le focus d'une flèche change : l'ISO3 du partenaire, ou `null`. */
  onFlowHighlight?: (iso3: string | null) => void;
  /**
   * Ce qui flotte au-dessus de la carte (barre du haut, fiche, ligne des frontières ;
   * les boutons de zoom, eux, sont connus de la carte) : le zoom vers un pays garde
   * ses flèches hors de ces zones.
   */
  obstacles?: () => readonly Rect[];
  /** Boutons de l'utilisateur à ranger avec les boutons de zoom. */
  extraControls?: readonly HTMLElement[];
};

export type MapController = {
  select: (iso3: string | null) => void;
  /** ISO3 des pays avec fiche, ou `null` si on ne sait pas encore lesquels. */
  setCoverage: (
    coverage: ReadonlySet<string> | null,
    withheld?: Withheld,
  ) => void;
  /** Le pays a-t-il une forme sur la carte, donc de quoi recevoir ou envoyer une flèche ? */
  hasShape: (iso3: string) => boolean;
  /** Les flèches du commerce du pays choisi ; `null` les efface. */
  setFlows: (model: FlowModel | null, highlight: string | null) => void;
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
  const sites = countries.flatMap((c) => labelSite(c, projection) ?? []);
  const labelsLayer = createLabelsLayer(sites);
  const flowTooltip = createFlowTooltip();
  const anchors = new Map(sites.map((site) => [site.iso3, site.anchor]));
  const flowsLayer = createFlowsLayer(anchors, {
    tooltip: flowTooltip,
    onHighlight: (iso3) => options.onFlowHighlight?.(iso3),
  });
  let hasMoved = false;
  svg.append(hatch.defs, layer);
  const zoom = createZoom(svg, layer, {
    homeFocus: homeFocus(projection),
    onZoom: () => {
      syncFlowSize();
      setMoving(true);
      hasMoved = true;
    },
    onEnd: () => {
      // Un simple clic termine aussi un « zoom » : rien à replacer s'il n'a rien bougé.
      if (hasMoved) {
        hatch.setZoom(zoom.transform().k);
        relayoutLabels();
        flowsLayer.showFocusedTooltip();
      }
      hasMoved = false;
      setMoving(false);
    },
  });

  let selected: string | null = null;
  let coverage: ReadonlySet<string> | null = null;
  let withheld: Withheld = NO_WITHHELD;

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
  // Les flèches passent au-dessus des pays et au-dessous des noms.
  countriesLayer.mount(layer);
  flowsLayer.mount(layer);
  labelsLayer.mount(layer);

  function select(iso3: string | null): void {
    selected = iso3 !== null && byIso3.has(iso3) ? iso3 : null;
    updateLayers();
    if (selected === null) framer.release();
  }

  function setCoverage(
    next: ReadonlySet<string> | null,
    nextWithheld: Withheld = NO_WITHHELD,
  ): void {
    coverage = next;
    withheld = nextWithheld;
    updateLayers();
  }

  function updateLayers(): void {
    for (const mapLayer of [countriesLayer, labelsLayer]) {
      mapLayer.update({ selected, coverage, withheld });
    }
  }

  function setFlows(model: FlowModel | null, highlight: string | null): void {
    flowsLayer.update({ model, highlight });
    if (model !== null) framer.show(model);
  }

  /**
   * Pendant un geste, la carte se dessine en version allégée (voir `[data-moving]` dans
   * `map.css`) : chaque image redessine tous les pays, il faut que cela reste léger.
   */
  function setMoving(moving: boolean): void {
    if (svg.hasAttribute("data-moving") === moving) return;
    svg.toggleAttribute("data-moving", moving);
    labelsLayer.setMoving(moving);
  }

  /** Les pointes de flèche gardent leur taille à l'écran, quel que soit le zoom. */
  function syncFlowSize(): void {
    flowsLayer.setPixelSize(
      unitsPerPixel(zoom.viewport()) / zoom.transform().k,
    );
  }

  function relayoutLabels(): void {
    labelsLayer.relayout(labelView(zoom.transform(), zoom.viewport()));
  }

  function choose(iso3: string | null): void {
    select(iso3);
    options.onSelect?.(selected);
  }

  const controls = createZoomControls(zoom, options.extraControls);
  const framer = createFramer({
    zoom,
    anchors,
    // Les boutons de zoom sont connus de la carte, le reste vient de l'appelant.
    obstacles: () => [
      ...(options.obstacles?.() ?? []),
      controls.getBoundingClientRect(),
    ],
  });
  host.append(controls, svg);
  // Hors de `host`, qui forme son propre empilement : l'infobulle passerait sous la fiche.
  (host.parentElement ?? host).append(flowTooltip.element);
  zoom.startAtHome();
  syncFlowSize();
  // Une vue de départ sans zoom ne déclenche pas de « fin de zoom » : on place les noms ici.
  relayoutLabels();
  const relayoutOnResize = debounced(() => {
    relayoutLabels();
    syncFlowSize();
    framer.refitAfterResize();
  }, RESIZE_DELAY_MS);
  window.addEventListener("resize", relayoutOnResize);

  return {
    select,
    setCoverage,
    setFlows,
    hasShape: (iso3) => anchors.has(iso3),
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
      flowTooltip.element.remove();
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
