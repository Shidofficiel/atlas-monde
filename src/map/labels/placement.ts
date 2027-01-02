import type { ZoomTransform } from "d3-zoom";
import {
  type Bounds,
  unitsPerPixel,
  type Viewport,
  visibleBounds,
} from "../view.ts";
import type { LabelSite } from "./site.ts";

export type LabelRequest = {
  site: LabelSite;
  hasProfile: boolean;
};

/** Ce que la carte montre à cet instant, en unités de la carte (le SVG, zoom compris). */
export type LabelView = {
  transform: Pick<ZoomTransform, "k" | "x" | "y">;
  /** Zone visible de la fenêtre. */
  visible: Bounds;
  /** Unités de la carte par pixel d'écran. */
  unit: number;
  /** Petit écran : un seul corps de texte, et seuls les grands pays sans fiche. */
  compact: boolean;
};

export type PlacedLabel = {
  iso3: string;
  text: string;
  hasProfile: boolean;
  /** Corps du texte en pixels d'écran : il ne grossit pas avec le zoom. */
  fontPx: number;
  /** Centre du texte, en coordonnées de la carte avant zoom. */
  x: number;
  y: number;
};

const PROFILE_FONT_PX = 13;
const OTHER_FONT_PX = 11;
/** Largeur moyenne d'un caractère, en parts du corps : une estimation prudente, sans mesurer le DOM. */
const CHARACTER_WIDTH = 0.64;
const LINE_HEIGHT = 1.3;
/** Vide à garder autour de chaque texte, en pixels. */
const MARGIN_PX = 2;
/** Au-dessous de la largeur de cet écran, la carte est celle d'un téléphone. */
const COMPACT_MAX_WIDTH = 720;
/** Sur petit écran, un pays sans fiche doit couvrir cette part de la fenêtre pour être nommé. */
const COMPACT_MIN_AREA_SHARE = 0.02;

type Anchor = { x: number; y: number };
type Size = { width: number; height: number };
/** Comment poser un texte : son centre d'après l'ancre, la boîte du pays et sa taille. */
type Spot = (
  anchor: Anchor,
  country: Bounds,
  size: Size,
  gap: number,
) => Anchor;

const centered: Spot = (anchor) => anchor;
/** Pour un pays trop petit pour son nom : à côté de lui, sur son bord. */
const beside: Spot[] = [
  (a, c, s, gap) => ({ x: c.x1 + gap + s.width / 2, y: a.y }),
  (a, c, s, gap) => ({ x: c.x0 - gap - s.width / 2, y: a.y }),
  (a, c, s, gap) => ({ x: a.x, y: c.y1 + gap + s.height / 2 }),
  (a, c, s, gap) => ({ x: a.x, y: c.y0 - gap - s.height / 2 }),
];

export function labelView(
  transform: LabelView["transform"],
  viewport: Viewport,
): LabelView {
  return {
    transform,
    visible: visibleBounds(viewport),
    unit: unitsPerPixel(viewport),
    compact: viewport.width > 0 && viewport.width < COMPACT_MAX_WIDTH,
  };
}

/**
 * Choisit les noms à écrire, du plus important au moins important : d'abord
 * les pays avec fiche, puis les plus grands. Un nom est gardé s'il ne touche
 * aucun nom déjà gardé. Un pays sans fiche trop petit pour son nom n'en a pas ;
 * un pays avec fiche trop petit pour son nom l'a à côté de lui.
 */
export function placeLabels(
  requests: readonly LabelRequest[],
  view: LabelView,
): PlacedLabel[] {
  const taken: Bounds[] = [];
  const placed: PlacedLabel[] = [];
  for (const request of byImportance(requests)) {
    const label = place(request, view, taken);
    if (label === undefined) continue;
    taken.push(label.box);
    placed.push(label.placed);
  }
  return placed;
}

function byImportance(requests: readonly LabelRequest[]): LabelRequest[] {
  return [...requests].sort(
    (a, b) =>
      Number(b.hasProfile) - Number(a.hasProfile) || b.site.area - a.site.area,
  );
}

function place(
  { site, hasProfile }: LabelRequest,
  view: LabelView,
  taken: readonly Bounds[],
): { box: Bounds; placed: PlacedLabel } | undefined {
  const { k, x, y } = view.transform;
  const country = onScreen(site.bounds, view.transform);
  if (!intersects(country, view.visible)) return undefined;

  const fontPx = hasProfile && !view.compact ? PROFILE_FONT_PX : OTHER_FONT_PX;
  const size = textSize(site.text, fontPx * view.unit);
  const fits = fitsInside(country, size);
  if (!hasProfile && !(fits && isBigEnough(site, view))) return undefined;

  const anchor = { x: x + k * site.anchor[0], y: y + k * site.anchor[1] };
  const gap = MARGIN_PX * view.unit;
  // Seul un pays avec fiche trop petit pour son nom peut l'avoir à côté de lui.
  const spots = hasProfile && !fits ? [centered, ...beside] : [centered];
  for (const spot of spots) {
    const centre = spot(anchor, country, size, gap);
    const box = boxAround(centre, size);
    if (!contains(view.visible, box) || overlapsAny(box, taken, gap)) continue;
    return {
      box,
      placed: {
        iso3: site.iso3,
        text: site.text,
        hasProfile,
        fontPx,
        x: (centre.x - x) / k,
        y: (centre.y - y) / k,
      },
    };
  }
  return undefined;
}

const fitsInside = (country: Bounds, size: Size): boolean =>
  size.width <= country.x1 - country.x0 &&
  size.height <= country.y1 - country.y0;

/** Sur petit écran, un pays sans fiche doit peser assez dans la fenêtre ; ailleurs, aucune condition. */
function isBigEnough(site: LabelSite, view: LabelView): boolean {
  if (!view.compact) return true;
  const visibleArea =
    (view.visible.x1 - view.visible.x0) * (view.visible.y1 - view.visible.y0);
  const areaShare = (site.area * view.transform.k ** 2) / visibleArea;
  return areaShare >= COMPACT_MIN_AREA_SHARE;
}

function onScreen(bounds: Bounds, { k, x, y }: LabelView["transform"]): Bounds {
  return {
    x0: x + k * bounds.x0,
    y0: y + k * bounds.y0,
    x1: x + k * bounds.x1,
    y1: y + k * bounds.y1,
  };
}

function textSize(text: string, fontSize: number): Size {
  return {
    width: text.length * fontSize * CHARACTER_WIDTH,
    height: fontSize * LINE_HEIGHT,
  };
}

function boxAround(centre: Anchor, size: Size): Bounds {
  return {
    x0: centre.x - size.width / 2,
    y0: centre.y - size.height / 2,
    x1: centre.x + size.width / 2,
    y1: centre.y + size.height / 2,
  };
}

const intersects = (a: Bounds, b: Bounds): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const contains = (outer: Bounds, inner: Bounds): boolean =>
  inner.x0 >= outer.x0 &&
  inner.x1 <= outer.x1 &&
  inner.y0 >= outer.y0 &&
  inner.y1 <= outer.y1;

function overlapsAny(
  box: Bounds,
  taken: readonly Bounds[],
  margin: number,
): boolean {
  const padded = {
    x0: box.x0 - margin,
    y0: box.y0 - margin,
    x1: box.x1 + margin,
    y1: box.y1 + margin,
  };
  return taken.some((other) => intersects(padded, other));
}
