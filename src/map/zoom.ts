import { select } from "d3-selection";
import { type ZoomTransform, zoom, zoomIdentity } from "d3-zoom";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";

const MAX_SCALE = 8;

export type MapZoom = {
  zoomBy: (factor: number) => void;
  reset: () => void;
  /** Recentre la carte sur ce point (coordonnées de la carte) s'il sort de la fenêtre. */
  revealPoint: (point: [number, number]) => void;
  destroy: () => void;
};

/** Zoom et déplacement de `layer` dans `svg`, à la souris, au toucher et par code. */
export function createZoom(svg: SVGSVGElement, layer: SVGGElement): MapZoom {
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
    });
  const target = select(svg);
  target.call(behavior).on("dblclick.zoom", null);

  return {
    zoomBy: (factor) => behavior.scaleBy(target, factor),
    reset: () => behavior.transform(target, zoomIdentity),
    revealPoint(point) {
      const [x, y] = transform.apply(point);
      const isVisible = x >= 0 && x <= MAP_WIDTH && y >= 0 && y <= MAP_HEIGHT;
      if (!isVisible) behavior.translateTo(target, ...point);
    },
    destroy: () => target.on(".zoom", null),
  };
}
