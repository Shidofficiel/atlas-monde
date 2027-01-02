import { type ZoomTransform, zoomIdentity } from "d3-zoom";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";

/** Part de la hauteur de l'écran que la carte doit occuper au départ. */
const TARGET_HEIGHT_SHARE = 0.6;
const MAX_HOME_SCALE = 3;

export type Viewport = { width: number; height: number };
export type Bounds = { x0: number; y0: number; x1: number; y1: number };

const isMeasured = ({ width, height }: Viewport): boolean =>
  width > 0 && height > 0;

/** Échelle qui fait tenir la carte entière dans la fenêtre (la carte est centrée). */
const fitScale = ({ width, height }: Viewport): number =>
  Math.min(width / MAP_WIDTH, height / MAP_HEIGHT);

/** Unités de la carte par pixel d'écran : de quoi écrire un texte à une taille fixe à l'écran. */
export const unitsPerPixel = (viewport: Viewport): number =>
  isMeasured(viewport) ? 1 / fitScale(viewport) : 1;

/**
 * Zone de la carte que la fenêtre montre quand rien n'est zoomé, en coordonnées
 * de la carte. Elle dépasse la carte sur un écran haut : de l'océan vide y est visible.
 */
export function visibleBounds(viewport: Viewport): Bounds {
  if (!isMeasured(viewport)) {
    return { x0: 0, y0: 0, x1: MAP_WIDTH, y1: MAP_HEIGHT };
  }
  const scale = fitScale(viewport);
  const halfWidth = viewport.width / scale / 2;
  const halfHeight = viewport.height / scale / 2;
  return {
    x0: MAP_WIDTH / 2 - halfWidth,
    y0: MAP_HEIGHT / 2 - halfHeight,
    x1: MAP_WIDTH / 2 + halfWidth,
    y1: MAP_HEIGHT / 2 + halfHeight,
  };
}

/**
 * Vue de départ : la carte entière sur un écran large, et sur un écran haut
 * (téléphone en portrait) un zoom centré sur `focus` pour ne pas laisser
 * de l'océan vide au-dessus et au-dessous.
 * `focus` est en coordonnées de la carte.
 */
export function homeTransform(
  viewport: Viewport,
  focus: readonly [number, number],
): ZoomTransform {
  if (!isMeasured(viewport)) return zoomIdentity;
  const heightShare = (MAP_HEIGHT * fitScale(viewport)) / viewport.height;
  const k = Math.min(TARGET_HEIGHT_SHARE / heightShare, MAX_HOME_SCALE);
  if (k <= 1) return zoomIdentity;
  return zoomIdentity
    .translate(MAP_WIDTH / 2, MAP_HEIGHT / 2)
    .scale(k)
    .translate(-focus[0], -focus[1]);
}
