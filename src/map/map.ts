import { geoPath } from "d3-geo";
import type { ZoomTransform } from "d3-zoom";
import { svgEl } from "../dom.ts";
import type { FlowModel } from "../flows/model.ts";
import type { Country } from "../geo/countries.ts";
import { createZoomControls } from "./controls.ts";
import { createFlowTooltip } from "./flow-tooltip.ts";
import {
  fitTransform,
  flowFramePoints,
  insetsFromObstacles,
  type Rect,
} from "./frame.ts";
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
  setCoverage: (coverage: ReadonlySet<string> | null) => void;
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
    onZoom: (scale) => {
      hatch.setZoom(scale);
      syncFlowSize();
      labelsLayer.setMoving(true);
      hasMoved = true;
    },
    onEnd: () => {
      // Un simple clic termine aussi un « zoom » : rien à replacer s'il n'a rien bougé.
      if (hasMoved) {
        relayoutLabels();
        flowsLayer.showFocusedTooltip();
      }
      hasMoved = false;
      labelsLayer.setMoving(false);
    },
  });

  let selected: string | null = null;
  /** Les flèches sur lesquelles la vue est cadrée ; `null` tant que la vue est celle de départ. */
  let framedModel: FlowModel | null = null;
  /** La vue choisie par le cadrage : tant qu'elle est intacte, l'utilisateur n'a pas touché à la carte. */
  let framedView: ZoomTransform | null = null;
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
  // Les flèches passent au-dessus des pays et au-dessous des noms.
  countriesLayer.mount(layer);
  flowsLayer.mount(layer);
  labelsLayer.mount(layer);

  function select(iso3: string | null): void {
    selected = iso3 !== null && byIso3.has(iso3) ? iso3 : null;
    updateLayers();
    if (selected === null && framedModel !== null) {
      framedModel = null;
      zoom.reset();
    }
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

  function setFlows(model: FlowModel | null, highlight: string | null): void {
    flowsLayer.update({ model, highlight });
    if (model !== null && model !== framedModel) frame(model);
  }

  /** Zoome sur le pays et ses flèches, dans la part de l'écran que rien ne recouvre. */
  function frame(model: FlowModel): void {
    framedModel = model;
    const viewport = zoom.viewport();
    const insets = insetsFromObstacles(viewport, [
      ...(options.obstacles?.() ?? []),
      controls.getBoundingClientRect(),
    ]);
    framedView = fitTransform(
      flowFramePoints(model, anchors),
      viewport,
      insets,
    );
    zoom.moveTo(framedView);
  }

  /** Un changement de taille recadre la vue, sauf si l'utilisateur l'a déplacée depuis. */
  function reframeAfterResize(): void {
    if (framedModel === null || framedView === null) return;
    const { k, x, y } = zoom.transform();
    if (k === framedView.k && x === framedView.x && y === framedView.y) {
      frame(framedModel);
    }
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
    reframeAfterResize();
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
