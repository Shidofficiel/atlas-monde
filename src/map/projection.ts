import { type GeoPath, geoNaturalEarth1, geoPath } from "d3-geo";
import type { Country } from "../geo/countries.ts";

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 500;

const MARGIN = 2;

/** Générateur de tracés qui fait tenir tous les pays dans la zone de la carte. */
export function createPathGenerator(countries: readonly Country[]): GeoPath {
  const projection = geoNaturalEarth1().fitExtent(
    [
      [MARGIN, MARGIN],
      [MAP_WIDTH - MARGIN, MAP_HEIGHT - MARGIN],
    ],
    { type: "FeatureCollection", features: countries.map((c) => c.feature) },
  );
  return geoPath(projection);
}
