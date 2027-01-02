import { type ZoomTransform, zoomIdentity } from "d3-zoom";
import type { FlowModel } from "../flows/model.ts";
import { curvePoints, type Point } from "./layers/arc.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";
import { unitsPerPixel, type Viewport } from "./view.ts";

/** Ce que l'écran cache à la carte, en pixels : barre du haut, fiche, ligne des frontières. */
export type Insets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};
/** Un objet posé sur la carte, en pixels d'écran (ce que renvoie `getBoundingClientRect`). */
export type Rect = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

/** Marge laissée entre la zone visible et ce qu'on veut y montrer, en pixels d'écran. */
const PADDING_PX = 40;
/** On ne zoome jamais au-delà, même pour un pays sans partenaire ou voisin de tous ses partenaires. */
const MAX_FRAME_SCALE = 4;
/** Une zone plus petite que ça (unités de la carte) est traitée comme si elle l'était autant. */
const MIN_SPAN = 80;
/** Nombre de points relevés sur chaque courbe : une flèche se courbe, ses extrémités ne suffisent pas. */
const POINTS_PER_CURVE = 9;
/** Un objet au moins aussi large que cette part de l'écran est collé en haut ou en bas, pas sur un côté. */
const FULL_WIDTH_SHARE = 0.6;

/** Une bande à gauche ou à droite coûte plus cher qu'une bande en haut ou en bas : la carte est large. */
const LATERAL_WEIGHT = 2;

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * La part de l'écran que cachent les objets posés sur la carte. Chacun est rangé
 * du côté où il cache la plus petite part de l'écran : la barre du haut en haut, la fiche sur
 * son côté, une légende de coin sur la plus petite de ses deux bandes. Les objets larges (barre du haut,
 * panneau du téléphone) n'occupent que le haut ou le bas.
 */
export function insetsFromObstacles(
  viewport: Viewport,
  obstacles: readonly Rect[],
): Insets {
  const insets = { ...NO_INSETS };
  for (const rect of obstacles) {
    const covered = {
      left: rect.right,
      right: viewport.width - rect.left,
      top: rect.bottom,
      bottom: viewport.height - rect.top,
    };
    const isWide = rect.right - rect.left >= FULL_WIDTH_SHARE * viewport.width;
    const sides: (keyof Insets)[] = isWide
      ? ["top", "bottom"]
      : ["left", "right", "top", "bottom"];
    // Le côté où il cache la plus petite part de l'écran. Une bande sur un côté pèse double :
    // la carte est deux fois plus large que haute, la largeur est ce qui manque en premier.
    const share = (side: keyof Insets): number =>
      side === "left" || side === "right"
        ? (LATERAL_WEIGHT * covered[side]) / viewport.width
        : covered[side] / viewport.height;
    const side = sides.reduce((best, next) =>
      share(next) < share(best) ? next : best,
    );
    insets[side] = Math.max(insets[side], covered[side]);
  }
  return insets;
}

/** Les points à faire tenir à l'écran : le pays choisi et le tracé de chacune de ses flèches. */
export function flowFramePoints(
  model: FlowModel,
  anchors: ReadonlyMap<string, Point>,
): Point[] {
  const origin = anchors.get(model.country.iso3);
  if (origin === undefined) return [];
  const curves = model.arrows.flatMap((arrow) => {
    const partner = anchors.get(arrow.iso3);
    return partner === undefined
      ? []
      : curvePoints(origin, partner, POINTS_PER_CURVE);
  });
  return [origin, ...curves];
}

/**
 * Le zoom qui fait tenir `points` (coordonnées de la carte) dans la part de l'écran
 * que rien ne cache, centrés dans cette part. Jamais moins que la carte entière,
 * jamais plus que `MAX_FRAME_SCALE`.
 */
export function fitTransform(
  points: readonly Point[],
  viewport: Viewport,
  insets: Insets,
): ZoomTransform {
  const first = points[0];
  if (first === undefined || viewport.width <= 0 || viewport.height <= 0) {
    return zoomIdentity;
  }
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const box = {
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    y0: Math.min(...ys),
    y1: Math.max(...ys),
  };

  // Pixels d'écran -> unités de la carte (la carte est centrée dans la fenêtre).
  const unit = unitsPerPixel(viewport);
  const toX = (px: number): number =>
    MAP_WIDTH / 2 + (px - viewport.width / 2) * unit;
  const toY = (px: number): number =>
    MAP_HEIGHT / 2 + (px - viewport.height / 2) * unit;
  const free = {
    x0: toX(insets.left + PADDING_PX),
    x1: toX(viewport.width - insets.right - PADDING_PX),
    y0: toY(insets.top + PADDING_PX),
    y1: toY(viewport.height - insets.bottom - PADDING_PX),
  };

  const scale = Math.min(
    (free.x1 - free.x0) / Math.max(box.x1 - box.x0, MIN_SPAN),
    (free.y1 - free.y0) / Math.max(box.y1 - box.y0, MIN_SPAN),
  );
  const k = Math.min(Math.max(scale, 1), MAX_FRAME_SCALE);
  const centerX = (box.x0 + box.x1) / 2;
  const centerY = (box.y0 + box.y1) / 2;
  return zoomIdentity
    .translate((free.x0 + free.x1) / 2, (free.y0 + free.y1) / 2)
    .scale(k)
    .translate(-centerX, -centerY);
}
