import type { GeoProjection } from "d3-geo";
import polylabel from "polylabel";
import type { Country } from "../../geo/countries.ts";
import type { Bounds } from "../view.ts";

type Point = [number, number];
type Ring = Point[];
/** Un polygone projeté : l'anneau extérieur d'abord, puis les trous. */
type Polygon = Ring[];

/** Où et comment écrire le nom d'un pays, en coordonnées de la carte (avant zoom). */
export type LabelSite = {
  iso3: string;
  text: string;
  /** Point le plus « à l'intérieur » du plus grand polygone du pays. */
  anchor: Point;
  /** Boîte englobante de ce plus grand polygone. */
  bounds: Bounds;
  /** Surface de ce plus grand polygone. */
  area: number;
};

/** Précision de l'ancre, en unités de la carte : moins d'un pixel à l'écran. */
const ANCHOR_PRECISION = 0.5;

/**
 * Le nom s'écrit sur le plus grand polygone du pays (la France métropolitaine,
 * pas la Guyane ; les États-Unis continentaux, pas l'Alaska), à son « centre
 * visuel » : le point le plus éloigné de tous les bords. Le centroïde, lui,
 * peut tomber hors du pays (archipels, formes en croissant).
 */
export function labelSite(
  country: Country,
  projection: GeoProjection,
): LabelSite | null {
  const polygon = largestPolygon(projectedPolygons(country, projection));
  if (polygon === undefined) return null;
  const [outline] = polygon;
  if (outline === undefined) return null;
  return {
    iso3: country.iso3,
    text: country.nameFr,
    anchor: polylabel(polygon, ANCHOR_PRECISION),
    bounds: boundsOf(outline),
    area: ringArea(outline),
  };
}

function projectedPolygons(
  country: Country,
  projection: GeoProjection,
): Polygon[] {
  const { geometry } = country.feature;
  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  return polygons.map((rings) =>
    rings.map((ring) => ring.flatMap((p) => project(projection, p))),
  );
}

/** Un point en longitude et latitude devient un point de la carte (aucun, s'il sort de la projection). */
function project(projection: GeoProjection, position: number[]): Point[] {
  const [longitude, latitude] = position;
  if (longitude === undefined || latitude === undefined) return [];
  const point = projection([longitude, latitude]);
  return point === null ? [] : [point];
}

function largestPolygon(polygons: Polygon[]): Polygon | undefined {
  let largest: Polygon | undefined;
  let largestArea = -1;
  for (const polygon of polygons) {
    const area = ringArea(polygon[0] ?? []);
    if (area > largestArea) {
      largest = polygon;
      largestArea = area;
    }
  }
  return largest;
}

/** Surface d'un anneau (formule du lacet). */
function ringArea(ring: Ring): number {
  let twiceArea = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i] ?? [0, 0];
    const [x1, y1] = ring[(i + 1) % ring.length] ?? [0, 0];
    twiceArea += x0 * y1 - x1 * y0;
  }
  return Math.abs(twiceArea) / 2;
}

function boundsOf(ring: Ring): Bounds {
  const xs = ring.map(([x]) => x);
  const ys = ring.map(([, y]) => y);
  return {
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
  };
}
