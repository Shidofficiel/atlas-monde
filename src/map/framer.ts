import type { ZoomTransform } from "d3-zoom";
import type { FlowModel } from "../flows/model.ts";
import {
  fitTransform,
  flowFramePoints,
  insetsFromObstacles,
  type Rect,
} from "./frame.ts";
import type { Point } from "./layers/arc.ts";
import type { MapZoom } from "./zoom.ts";

export type FramerOptions = {
  zoom: MapZoom;
  /** Le centre visuel de chaque pays avec une forme sur la carte. */
  anchors: ReadonlyMap<string, Point>;
  /** Ce qui flotte au-dessus de la carte et qu'il ne faut pas recouvrir de flèches. */
  obstacles: () => readonly Rect[];
};

export type Framer = {
  /** Zoome sur le pays et ses flèches, sauf si la vue est déjà cadrée sur ce modèle. */
  show: (model: FlowModel) => void;
  /** Le pays n'est plus choisi : revient à la vue de départ, si c'est le cadrage qui l'avait changée. */
  release: () => void;
  /** La fenêtre a changé de taille : recadre, sauf si l'utilisateur a déplacé la vue depuis. */
  refitAfterResize: () => void;
};

/** Cadre la vue sur les flèches du pays choisi, dans la part de l'écran que rien ne recouvre. */
export function createFramer({
  zoom,
  anchors,
  obstacles,
}: FramerOptions): Framer {
  /** Les flèches sur lesquelles la vue est cadrée ; `null` tant que la vue est celle de départ. */
  let framedModel: FlowModel | null = null;
  /** La vue choisie par le cadrage : tant qu'elle est intacte, l'utilisateur n'a pas touché à la carte. */
  let framedView: ZoomTransform | null = null;

  function frame(model: FlowModel): void {
    framedModel = model;
    const viewport = zoom.viewport();
    const insets = insetsFromObstacles(viewport, obstacles());
    framedView = zoom.moveTo(
      fitTransform(flowFramePoints(model, anchors), viewport, insets),
    );
  }

  return {
    show(model) {
      if (model !== framedModel) frame(model);
    },
    release() {
      if (framedModel === null) return;
      framedModel = null;
      zoom.reset();
    },
    refitAfterResize() {
      if (framedModel === null || framedView === null) return;
      const { k, x, y } = zoom.transform();
      if (k === framedView.k && x === framedView.x && y === framedView.y) {
        frame(framedModel);
      }
    },
  };
}
