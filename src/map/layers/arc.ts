import type { Bounds } from "../view.ts";

/** Un point de la carte, en coordonnées du SVG. */
export type Point = readonly [x: number, y: number];

export type ArrowSize = {
  /** De la base de la pointe à son sommet. */
  headLength: number;
  /** Moitié de la largeur de la base de la pointe. */
  headHalfWidth: number;
};

export type ArrowShape = {
  /** Tracé de la courbe, à dessiner en trait. */
  body: string;
  /** Tracé de la pointe, à remplir. */
  head: string;
};

/** De combien la courbe s'écarte de la droite, en part de la distance entre les deux points. */
const CURVATURE = 0.22;
/** Une pointe ne prend jamais plus de cette part de la flèche. */
const MAX_HEAD_SHARE = 0.45;

const format = (value: number): string => value.toFixed(2);
const toCommand = (letter: string, [x, y]: Point): string =>
  `${letter}${format(x)} ${format(y)}`;

/**
 * Point de contrôle d'une courbe quadratique entre deux points : une flèche
 * qui se courbe vers le nord, plus fort quand la distance est grande, pour ne pas
 * traverser les pays en ligne droite. Le côté ne dépend pas du sens : aller et retour
 * suivent la même courbe.
 */
export function arcControl(a: Point, b: Point): Point {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (length === 0) return middle;
  // Normale unitaire ; on garde celle qui monte, et à plat celle qui va vers l'est.
  let [nx, ny] = [-dy / length, dx / length];
  if (ny > 0 || (ny === 0 && nx < 0)) [nx, ny] = [-nx, -ny];
  return [
    middle[0] + nx * length * CURVATURE,
    middle[1] + ny * length * CURVATURE,
  ];
}

/**
 * Le plus petit rectangle qui contient la courbe de `a` à `b` : une courbe quadratique
 * reste dans l'enveloppe de ses trois points.
 */
export function curveBounds(a: Point, b: Point): Bounds {
  const [cx, cy] = arcControl(a, b);
  return {
    x0: Math.min(a[0], b[0], cx),
    y0: Math.min(a[1], b[1], cy),
    x1: Math.max(a[0], b[0], cx),
    y1: Math.max(a[1], b[1], cy),
  };
}

/** Points régulièrement répartis sur la courbe de `a` à `b` (extrémités comprises). */
export function curvePoints(a: Point, b: Point, count: number): Point[] {
  const control = arcControl(a, b);
  const along = (from: number, via: number, to: number, t: number): number =>
    (1 - t) ** 2 * from + 2 * (1 - t) * t * via + t ** 2 * to;
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return [
      along(a[0], control[0], b[0], t),
      along(a[1], control[1], b[1], t),
    ] as const;
  });
}

/**
 * Le corps et la pointe d'une flèche de `from` vers `to`. Le corps s'arrête à la
 * base de la pointe pour que le trait, épais, ne dépasse pas de la pointe.
 */
export function arrowShape(
  from: Point,
  to: Point,
  size: ArrowSize,
): ArrowShape {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (length === 0) return { body: "", head: "" };

  const control = arcControl(from, to);
  // Direction d'arrivée : de la fin de la courbe vers le sommet de la pointe.
  const [tx, ty] = [to[0] - control[0], to[1] - control[1]];
  const tangentLength = Math.hypot(tx, ty);
  const [ux, uy] = [tx / tangentLength, ty / tangentLength];

  const scale = Math.min(1, (length * MAX_HEAD_SHARE) / size.headLength);
  const headLength = size.headLength * scale;
  const halfWidth = size.headHalfWidth * scale;
  const base: Point = [to[0] - ux * headLength, to[1] - uy * headLength];

  const head = [
    toCommand("M", to),
    toCommand("L", [base[0] - uy * halfWidth, base[1] + ux * halfWidth]),
    toCommand("L", [base[0] + uy * halfWidth, base[1] - ux * halfWidth]),
    "Z",
  ].join("");
  const body = `${toCommand("M", from)}${toCommand("Q", control)} ${format(base[0])} ${format(base[1])}`;
  return { body, head };
}
