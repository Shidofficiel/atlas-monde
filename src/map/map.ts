import { geoNaturalEarth1, geoPath } from "d3-geo";
import { select } from "d3-selection";
import { type ZoomTransform, zoom, zoomIdentity } from "d3-zoom";
import type { Country } from "../geo/countries.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
const WIDTH = 960;
const HEIGHT = 500;

export type MapOptions = {
  /** Appelé avec l'ISO3 du pays sélectionné, ou `null` à la désélection. */
  onSelect?: (iso3: string | null) => void;
};

export type MapController = {
  select: (iso3: string | null) => void;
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
  const projection = geoNaturalEarth1().fitExtent(
    [
      [2, 2],
      [WIDTH - 2, HEIGHT - 2],
    ],
    { type: "FeatureCollection", features: countries.map((c) => c.feature) },
  );
  const toPath = geoPath(projection);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  svg.setAttribute("class", "map");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", "Carte du monde");
  const layer = document.createElementNS(SVG_NS, "g");
  svg.append(layer);

  const paths = new Map<string, SVGPathElement>();
  for (const country of countries) {
    const el = document.createElementNS(SVG_NS, "path");
    el.setAttribute("d", toPath(country.feature) ?? "");
    el.setAttribute("data-iso3", country.iso3);
    el.setAttribute("class", "country");
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", country.nameFr);
    el.setAttribute("aria-pressed", "false");
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = country.nameFr;
    el.append(title);
    paths.set(country.iso3, el);
    layer.append(el);
  }

  const byIso3 = new Map(countries.map((c) => [c.iso3, c]));
  let current: string | null = null;

  function setSelected(iso3: string | null): void {
    const next = iso3 !== null && paths.has(iso3) ? iso3 : null;
    if (current !== null) {
      const prev = paths.get(current);
      prev?.classList.remove("selected");
      prev?.setAttribute("aria-pressed", "false");
    }
    current = next;
    if (next !== null) {
      const el = paths.get(next);
      el?.classList.add("selected");
      el?.setAttribute("aria-pressed", "true");
    }
  }

  function choose(iso3: string | null): void {
    setSelected(iso3);
    options.onSelect?.(current);
  }

  function countryOf(event: Event): string | null {
    const target = event.target;
    if (!(target instanceof Element)) return null;
    return target.closest("path[data-iso3]")?.getAttribute("data-iso3") ?? null;
  }

  svg.addEventListener("click", (event) => {
    const iso3 = countryOf(event);
    if (iso3 !== null) choose(iso3);
  });
  svg.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (current !== null) choose(null);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      const iso3 = countryOf(event);
      if (iso3 === null) return;
      event.preventDefault();
      choose(iso3);
    }
  });

  let transform: ZoomTransform = zoomIdentity;
  const zoomBehavior = zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, 8])
    .translateExtent([
      [0, 0],
      [WIDTH, HEIGHT],
    ])
    .on("zoom", (event) => {
      transform = event.transform;
      layer.setAttribute("transform", transform.toString());
    });
  const svgSelection = select(svg);
  svgSelection.call(zoomBehavior).on("dblclick.zoom", null);

  // Garde le pays focalisé au clavier visible quand la carte est zoomée.
  svg.addEventListener("focusin", (event) => {
    const iso3 = countryOf(event);
    const country = iso3 === null ? undefined : byIso3.get(iso3);
    if (!country) return;
    const [cx, cy] = toPath.centroid(country.feature);
    const [x, y] = transform.apply([cx, cy]);
    if (x < 0 || x > WIDTH || y < 0 || y > HEIGHT) {
      zoomBehavior.translateTo(svgSelection, cx, cy);
    }
  });

  const zoomBy = (factor: number): void => {
    zoomBehavior.scaleBy(svgSelection, factor);
  };
  const resetZoom = (): void => {
    zoomBehavior.transform(svgSelection, zoomIdentity);
  };

  const toolbar = document.createElement("div");
  toolbar.className = "map-controls";
  const controls: [string, string, () => void][] = [
    ["+", "Zoom avant", () => zoomBy(2)],
    ["−", "Zoom arrière", () => zoomBy(0.5)],
    ["⟲", "Réinitialiser le zoom", resetZoom],
  ];
  for (const [text, label, action] of controls) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", action);
    toolbar.append(button);
  }

  host.append(toolbar, svg);

  return {
    select: setSelected,
    zoomBy,
    resetZoom,
    selected: () => current,
    destroy: () => {
      svgSelection.on(".zoom", null);
      toolbar.remove();
      svg.remove();
    },
  };
}
