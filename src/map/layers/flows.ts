import { svgEl } from "../../dom.ts";
import type { FlowModel } from "../../flows/model.ts";
import { durationMs } from "../../motion.ts";
import type { Point } from "./arc.ts";
import {
  type ArrowElement,
  type ArrowHandlers,
  createArrowElement,
} from "./flow-arrow.ts";

type FlowsState = {
  /** Les flèches à dessiner ; `null` quand aucun pays n'est choisi ou que sa fiche manque. */
  model: FlowModel | null;
  /** Partenaire à mettre en avant (survol d'une ligne de la fiche ou d'une flèche). */
  highlight: string | null;
};

export type FlowsLayer = {
  mount: (parent: SVGGElement) => void;
  update: (state: FlowsState) => void;
  /**
   * Taille d'un pixel d'écran en unités de la carte. Les traits gardent leur épaisseur à
   * l'écran ; les pointes, elles, sont redessinées pour garder leur taille quand on zoome.
   */
  setPixelSize: (mapUnitsPerPixel: number) => void;
  /** Après un zoom : l'infobulle de la flèche qui a le focus (masquée pendant le zoom) revient à sa place. */
  showFocusedTooltip: () => void;
};

/**
 * Les flèches du commerce du pays choisi. Chacune relie le centre visuel de deux
 * pays ; elle n'existe que si la fiche déclare ce partenaire (voir `buildFlowModel`).
 */
export function createFlowsLayer(
  anchors: ReadonlyMap<string, Point>,
  handlers: ArrowHandlers,
): FlowsLayer {
  const group = svgEl("g", { class: "flows" });
  const drawn = new Map<string, ArrowElement>();
  let model: FlowModel | null = null;
  let pixel = 1;

  function show(next: FlowModel | null): void {
    model = next;
    handlers.tooltip.hide();
    drawn.clear();
    group.replaceChildren();
    if (next === null) return;
    const country = anchors.get(next.country.iso3);
    if (country === undefined) return;
    const animate = durationMs("draw") > 0;
    for (const arrow of next.arrows) {
      const partner = anchors.get(arrow.iso3);
      if (partner === undefined) continue;
      const ends: [Point, Point] =
        next.flow === "sells" ? [country, partner] : [partner, country];
      const flow = createArrowElement(
        next,
        arrow,
        ends,
        animate ? drawn.size : null,
        handlers,
      );
      drawn.set(arrow.iso3, flow);
      group.append(flow.element);
    }
    layout();
  }

  function layout(): void {
    for (const arrow of drawn.values()) arrow.place(pixel);
  }

  function highlight(iso3: string | null): void {
    const active = iso3 !== null && drawn.has(iso3) ? iso3 : null;
    group.toggleAttribute("data-highlight", active !== null);
    for (const [partner, { element }] of drawn) {
      element.toggleAttribute("data-active", partner === active);
    }
  }

  return {
    mount: (parent) => parent.append(group),
    update(state) {
      if (state.model !== model) show(state.model);
      highlight(state.highlight);
    },
    setPixelSize(next) {
      pixel = next;
      // Un zoom ou un déplacement éloigne l'infobulle de sa flèche.
      handlers.tooltip.hide();
      layout();
    },
    showFocusedTooltip() {
      for (const { showTooltipIfFocused } of drawn.values()) {
        showTooltipIfFocused();
      }
    },
  };
}
