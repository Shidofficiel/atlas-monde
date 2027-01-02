import { select } from "d3-selection";
import "d3-transition";
import { type ZoomTransform, zoom, zoomIdentity } from "d3-zoom";
import { durationMs } from "../motion.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";
import {
  type Bounds,
  homeTransform,
  type Viewport,
  visibleBounds,
} from "./view.ts";

const MAX_SCALE = 8;

type Extent = [[number, number], [number, number]];

const MAP_EXTENT: Extent = [
  [0, 0],
  [MAP_WIDTH, MAP_HEIGHT],
];

const toExtent = ({ x0, y0, x1, y1 }: Bounds): Extent => [
  [x0, y0],
  [x1, y1],
];

/** Démarre vite et se pose doucement, comme `--ease-out` des feuilles de style. */
const easeOut = (progress: number): number => 1 - (1 - progress) ** 3;

/** Part de la fenêtre que la carte remplit au moins, quel que soit le déplacement. */
const MIN_MAP_SHARE = 0.25;

/**
 * Les limites du déplacement : la carte, élargie de sorte que son bord puisse aller
 * jusqu'au quart de la fenêtre, pas plus. Cette marge laisse aussi le cadrage centrer
 * un pays du bord de la carte dans la part d'écran que la fiche ne cache pas.
 */
function panLimits(visible: Extent): Extent {
  const marginX = (visible[1][0] - visible[0][0]) * (1 - MIN_MAP_SHARE);
  const marginY = (visible[1][1] - visible[0][1]) * (1 - MIN_MAP_SHARE);
  return [
    [MAP_EXTENT[0][0] - marginX, MAP_EXTENT[0][1] - marginY],
    [MAP_EXTENT[1][0] + marginX, MAP_EXTENT[1][1] + marginY],
  ];
}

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
  /** Zoome ou dézoome du facteur donné, en douceur. */
  zoomBy: (factor: number) => void;
  /**
   * Glisse vers cette vue, ramenée dans les limites du zoom (d3 ne le fait qu'aux gestes :
   * sinon le geste suivant ferait sauter la carte). Sans animation quand le mouvement est réduit.
   * Renvoie la vue visée.
   */
  moveTo: (transform: ZoomTransform) => ZoomTransform;
  /** Revient à la vue de départ (la carte entière, ou zoomée sur un écran haut), en douceur. */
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
  const viewport = (): Viewport => ({
    width: svg.clientWidth,
    height: svg.clientHeight,
  });
  const screenExtent = (): Extent => toExtent(visibleBounds(viewport()));

  const behavior = zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, MAX_SCALE])
    .extent(screenExtent)
    .on("zoom", (event) => {
      transform = event.transform;
      layer.setAttribute("transform", transform.toString());
      onZoom?.(transform.k);
    })
    .on("end", () => onEnd?.());
  const constrainToLimits = behavior.constrain();
  /** La vue ramenée dans les limites : ce que d3 fait à chaque geste (ses limites à lui sont remplacées par `panLimits`). */
  const withinLimits = (view: ZoomTransform, extent = screenExtent()) =>
    constrainToLimits(view, extent, panLimits(extent));
  behavior.constrain(withinLimits);
  const target = select(svg);
  target.call(behavior).on("dblclick.zoom", null);

  const homeView = (): ZoomTransform => homeTransform(viewport(), homeFocus);

  /** Le zoom à faire glisser : une transition quand le mouvement est permis, sinon la sélection seule. */
  const glide = (token: "base" | "zoom") => {
    const ms = durationMs(token);
    return ms > 0 ? target.transition().duration(ms).ease(easeOut) : null;
  };

  const moveTo = (destination: ZoomTransform): ZoomTransform => {
    const view = withinLimits(destination);
    const transition = glide("zoom");
    if (transition) behavior.transform(transition, view);
    else behavior.transform(target, view);
    return view;
  };

  return {
    transform: () => transform,
    viewport,
    zoomBy(factor) {
      const transition = glide("base");
      if (transition) behavior.scaleBy(transition, factor);
      else behavior.scaleBy(target, factor);
    },
    moveTo,
    reset: () => void moveTo(homeView()),
    startAtHome() {
      const home = homeView();
      // Au chargement, la carte est déjà à sa place : pas de glissement depuis la vue entière.
      if (home !== zoomIdentity) behavior.transform(target, withinLimits(home));
    },
    revealPoint(point) {
      const [x, y] = transform.apply(point);
      const { x0, y0, x1, y1 } = visibleBounds(viewport());
      const isVisible = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      if (!isVisible) behavior.translateTo(target, ...point);
    },
    destroy() {
      target.interrupt();
      target.on(".zoom", null);
    },
  };
}
