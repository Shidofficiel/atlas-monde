import { geoNaturalEarth1, geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom } from "d3-zoom";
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

  const zoomBehavior = zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, 8])
    .translateExtent([
      [0, 0],
      [WIDTH, HEIGHT],
    ])
    .on("zoom", (event) => {
      layer.setAttribute("transform", event.transform.toString());
      svg.style.setProperty("--zoom", String(event.transform.k));
    });
  select(svg).call(zoomBehavior).on("dblclick.zoom", null);

  host.append(svg);

  return {
    select: setSelected,
    selected: () => current,
    destroy: () => {
      select(svg).on(".zoom", null);
      svg.remove();
    },
  };
}
