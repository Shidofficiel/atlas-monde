import { select } from "d3-selection";
import { type ZoomTransform, zoom, zoomIdentity } from "d3-zoom";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";
import { homeTransform, type Viewport, visibleBounds } from "./view.ts";

const MAX_SCALE = 8;

export type ZoomOptions = {
  /** Point de la carte sur lequel la vue de départ se centre. */
  homeFocus: [number, number];
  /** Appelé à chaque changement de zoom avec l'échelle courante. */
  onZoom?: (scale: number) => void;
  /** Appelé quand un déplacement ou un zoom s'arrête (un simple clic en est un aussi, sans mouvement). */
  onEnd?: () => void;
};

export type MapZoom = {
  /** Vue actuelle : le zoom appliqué à la carte et la taille de la fenêtre. */
  transform: () => ZoomTransform;
  viewport: () => Viewport;
  zoomBy: (factor: number) => void;
  /** Revient à la vue de départ (la carte entière, ou zoomée sur un écran haut). */
  reset: () => void;
  /** Comme `reset`, mais ne touche à rien quand la vue de départ est la carte entière. */
  startAtHome: () => void;
  /** Recentre la carte sur ce point (coordonnées de la carte) s'il sort de la fenêtre. */
  revealPoint: (point: [number, number]) => void;
  destroy: () => void;
};

/** Zoom et déplacement de `layer` dans `svg`, à la souris, au toucher et par code. */
export function createZoom(
  svg: SVGSVGElement,
  layer: SVGGElement,
  { homeFocus, onZoom, onEnd }: ZoomOptions,
): MapZoom {
  let transform: ZoomTransform = zoomIdentity;
  const behavior = zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, MAX_SCALE])
    .translateExtent([
      [0, 0],
      [MAP_WIDTH, MAP_HEIGHT],
    ])
    .on("zoom", (event) => {
      transform = event.transform;
      layer.setAttribute("transform", transform.toString());
      onZoom?.(transform.k);
    })
    .on("end", () => onEnd?.());
  const target = select(svg);
  target.call(behavior).on("dblclick.zoom", null);

  const viewport = (): Viewport => ({
    width: svg.clientWidth,
    height: svg.clientHeight,
  });
  const homeView = (): ZoomTransform => homeTransform(viewport(), homeFocus);

  const reset = (): void => {
    behavior.transform(target, homeView());
  };

  return {
    transform: () => transform,
    viewport,
    zoomBy: (factor) => behavior.scaleBy(target, factor),
    reset,
    startAtHome() {
      if (homeView() !== zoomIdentity) reset();
    },
    revealPoint(point) {
      const [x, y] = transform.apply(point);
      const { x0, y0, x1, y1 } = visibleBounds(viewport());
      const isVisible = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      if (!isVisible) behavior.translateTo(target, ...point);
    },
    destroy: () => target.on(".zoom", null),
  };
}
