import { type GeoProjection, geoNaturalEarth1 } from "d3-geo";
import type { Country } from "../geo/countries.ts";

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 500;

const MARGIN = 2;

/** Longitude et latitude du centre de la vue de départ sur un écran haut : Europe, Afrique et Asie. */
const HOME_LONGITUDE_LATITUDE: [number, number] = [30, 20];

/** Projection qui fait tenir tous les pays dans la zone de la carte. */
export function createProjection(countries: readonly Country[]): GeoProjection {
  return geoNaturalEarth1().fitExtent(
    [
      [MARGIN, MARGIN],
      [MAP_WIDTH - MARGIN, MAP_HEIGHT - MARGIN],
    ],
    { type: "FeatureCollection", features: countries.map((c) => c.feature) },
  );
}

/** Point de la carte (coordonnées de la vue) sur lequel la vue de départ se centre. */
export function homeFocus(projection: GeoProjection): [number, number] {
  return projection(HOME_LONGITUDE_LATITUDE) ?? [MAP_WIDTH / 2, MAP_HEIGHT / 2];
}
