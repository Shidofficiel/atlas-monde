import { svgEl } from "../../dom.ts";
import {
  arrowWidthPx,
  type FlowModel,
  type TradeArrow,
} from "../../flows/model.ts";
import { describeArrow } from "../../flows/text.ts";
import type { FlowTooltip } from "../flow-tooltip.ts";
import { type ArrowSize, arrowShape, type Point } from "./arc.ts";

export type FlowsState = {
  /** Les flèches à dessiner ; `null` quand aucun pays n'est choisi ou que sa fiche manque. */
  model: FlowModel | null;
  /** Partenaire à mettre en avant (survol d'une ligne de la fiche ou d'une flèche). */
  highlight: string | null;
};

export type FlowsHandlers = {
  tooltip: FlowTooltip;
  /** Le partenaire d'une flèche est survolé ou focalisé ; `null` quand on la quitte. */
  onHighlight: (iso3: string | null) => void;
};

export type FlowsLayer = {
  mount: (parent: SVGGElement) => void;
  update: (state: FlowsState) => void;
  /**
   * Taille d'un pixel d'écran en unités de la carte. Les traits gardent leur épaisseur à
   * l'écran ; les pointes, elles, sont redessinées pour garder leur taille quand on zoome.
   */
  setPixelSize: (mapUnitsPerPixel: number) => void;
};

/** Un trait transparent autour de la flèche : de quoi la survoler ou la toucher sans viser juste. */
const MIN_HIT_WIDTH_PX = 16;
const GLOW_EXTRA_WIDTH_PX = 4;

const headSizeFor = (widthPx: number, pixel: number): ArrowSize => ({
  headLength: (8 + widthPx) * pixel,
  headHalfWidth: (3 + 0.6 * widthPx) * pixel,
});

type DrawnArrow = {
  element: SVGGElement;
  from: Point;
  to: Point;
  widthPx: number;
  paths: { body: SVGPathElement[]; head: SVGPathElement };
};

/**
 * Les flèches du commerce du pays choisi. Chacune relie le centre visuel de deux
 * pays ; elle n'existe que si la fiche déclare ce partenaire (voir `buildFlowModel`).
 */
export function createFlowsLayer(
  anchors: ReadonlyMap<string, Point>,
  { tooltip, onHighlight }: FlowsHandlers,
): FlowsLayer {
  const group = svgEl("g", { class: "flows" });
  const drawn = new Map<string, DrawnArrow>();
  let model: FlowModel | null = null;
  let pixel = 1;

  function show(next: FlowModel | null): void {
    model = next;
    tooltip.hide();
    drawn.clear();
    group.replaceChildren();
    if (next === null) return;
    const country = anchors.get(next.country.iso3);
    if (country === undefined) return;
    for (const arrow of next.arrows) {
      const partner = anchors.get(arrow.iso3);
      if (partner === undefined) continue;
      const [from, to] =
        next.flow === "sells" ? [country, partner] : [partner, country];
      const flow = drawArrow(next, arrow, from, to);
      drawn.set(arrow.iso3, flow);
      group.append(flow.element);
    }
    layout();
  }

  function drawArrow(
    next: FlowModel,
    arrow: TradeArrow,
    from: Point,
    to: Point,
  ): DrawnArrow {
    const widthPx = arrowWidthPx(arrow.sharePct);
    const description = describeArrow(next, arrow);
    const path = (name: string, extra: Record<string, string> = {}) =>
      svgEl("path", { class: name, ...extra });
    const glow = path("flow-glow", {
      "stroke-width": String(widthPx + GLOW_EXTRA_WIDTH_PX),
    });
    const line = path("flow-line", { "stroke-width": String(widthPx) });
    const pulse = path("flow-pulse");
    const head = path("flow-head");
    const hit = path("flow-hit", {
      "data-partner": arrow.iso3,
      "stroke-width": String(Math.max(MIN_HIT_WIDTH_PX, widthPx + 6)),
      tabindex: "0",
      role: "img",
      "aria-label": description.label,
    });
    listenToArrow(hit, arrow.iso3, description);
    const element = svgEl("g", {
      class: "flow",
      "data-partner": arrow.iso3,
      "data-flow": next.flow,
    });
    element.append(glow, line, pulse, head, hit);
    return {
      element,
      from,
      to,
      widthPx,
      paths: { body: [glow, line, pulse, hit], head },
    };
  }

  function listenToArrow(
    hit: SVGPathElement,
    iso3: string,
    description: ReturnType<typeof describeArrow>,
  ): void {
    const showAt = (x: number, y: number): void => {
      tooltip.show(description, { x, y });
      onHighlight(iso3);
    };
    const hide = (): void => {
      tooltip.hide();
      onHighlight(null);
    };
    const isTouch = (event: PointerEvent): boolean =>
      event.pointerType === "touch";

    hit.addEventListener("pointerenter", (event) => {
      if (!isTouch(event)) showAt(event.clientX, event.clientY);
    });
    hit.addEventListener("pointermove", (event) => {
      if (!isTouch(event)) showAt(event.clientX, event.clientY);
    });
    hit.addEventListener("pointerleave", (event) => {
      if (!isTouch(event)) hide();
    });
    hit.addEventListener("pointerdown", (event) => {
      if (!isTouch(event)) return;
      showAt(event.clientX, event.clientY);
      dismissOnNextTouchElsewhere();
    });
    hit.addEventListener("focus", () => {
      const { left, top, width } = hit.getBoundingClientRect();
      showAt(left + width / 2, top);
    });
    hit.addEventListener("blur", hide);
    hit.addEventListener("keydown", (event) => {
      if (event.key === "Escape") tooltip.hide();
    });
  }

  /** Au toucher il n'y a pas de « sortie » : l'infobulle reste jusqu'au prochain appui ailleurs. */
  function dismissOnNextTouchElsewhere(): void {
    const dismiss = (event: Event): void => {
      if (event.target instanceof Element && event.target.closest(".flow-hit"))
        return;
      document.removeEventListener("pointerdown", dismiss);
      tooltip.hide();
      onHighlight(null);
    };
    document.addEventListener("pointerdown", dismiss);
  }

  /** Tracé des courbes et des pointes, à la taille d'un pixel courante. */
  function layout(): void {
    for (const { from, to, widthPx, paths } of drawn.values()) {
      const { body, head } = arrowShape(from, to, headSizeFor(widthPx, pixel));
      for (const path of paths.body) path.setAttribute("d", body);
      paths.head.setAttribute("d", head);
    }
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
      tooltip.hide();
      layout();
    },
  };
}
