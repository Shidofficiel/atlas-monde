import { svgEl } from "../../dom.ts";
import {
  arrowWidthPx,
  type FlowModel,
  type TradeArrow,
} from "../../flows/model.ts";
import { describeArrow } from "../../flows/text.ts";
import type { FlowTooltip } from "../flow-tooltip.ts";
import type { Bounds } from "../view.ts";
import { type ArrowSize, arrowShape, curveBounds, type Point } from "./arc.ts";

export type ArrowHandlers = {
  tooltip: FlowTooltip;
  /** Le partenaire d'une flèche est survolé ou focalisé ; `null` quand on la quitte. */
  onHighlight: (iso3: string | null) => void;
};

export type ArrowElement = {
  element: SVGGElement;
  /** Trace la courbe et la pointe, à la taille d'un pixel d'écran donnée (en unités de la carte). */
  place: (pixel: number) => void;
  /** Montre l'infobulle de la flèche si elle a le focus. */
  showTooltipIfFocused: () => void;
};

/** Un trait transparent autour de la flèche : de quoi la survoler ou la toucher sans viser juste. */
const MIN_HIT_WIDTH_PX = 16;
const GLOW_EXTRA_WIDTH_PX = 4;
/** Le tracé qui révèle la flèche est plus large qu'elle : rien n'est rogné sur les bords. */
const REVEAL_EXTRA_WIDTH_PX = 12;

const headSizeFor = (widthPx: number, pixel: number): ArrowSize => ({
  headLength: (8 + widthPx) * pixel,
  headHalfWidth: (3 + 0.6 * widthPx) * pixel,
});

/**
 * Une flèche : son corps (halo, trait, impulsion), sa pointe et sa zone de survol,
 * qui porte le texte pour les lecteurs d'écran. `order` est son rang d'apparition,
 * ou `null` pour l'afficher d'un coup.
 */
export function createArrowElement(
  model: FlowModel,
  arrow: TradeArrow,
  [from, to]: [Point, Point],
  order: number | null,
  handlers: ArrowHandlers,
): ArrowElement {
  const widthPx = arrowWidthPx(arrow.sharePct);
  const description = describeArrow(model, arrow);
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
  const showFromFocus = listenToArrow(hit, arrow.iso3, description, handlers);
  const element = svgEl("g", {
    class: "flow",
    "data-partner": arrow.iso3,
    "data-flow": model.flow,
  });
  const body = svgEl("g", { class: "flow-body" });
  body.append(glow, line, pulse);
  element.append(body, head, hit);
  const reveal = order === null ? null : revealOnDraw(element, body, order);

  return {
    element,
    place(pixel) {
      const shape = arrowShape(from, to, headSizeFor(widthPx, pixel));
      for (const bodyPath of [glow, line, pulse, hit]) {
        bodyPath.setAttribute("d", shape.body);
      }
      head.setAttribute("d", shape.head);
      reveal?.(
        shape.body,
        curveBounds(from, to),
        (widthPx + REVEAL_EXTRA_WIDTH_PX) * pixel,
      );
    },
    showTooltipIfFocused() {
      if (document.activeElement === hit) showFromFocus();
    },
  };
}

/** Trace le masque : le corps de la flèche, son rectangle englobant et l'épaisseur du trait qui la révèle. */
type RevealPlacer = (body: string, bounds: Bounds, strokeWidth: number) => void;

/**
 * Un masque qui dévoile le corps de la flèche de son départ à son arrivée
 * (voir `.flow-reveal`). Le masque ne couvre que la flèche : un masque grand comme
 * la carte entière coûterait une image entière à chaque image du zoom. Une fois la
 * flèche dessinée, le masque disparaît : une flèche au repos n'a rien de plus à calculer.
 */
function revealOnDraw(
  element: SVGGElement,
  body: SVGGElement,
  order: number,
): RevealPlacer {
  const id = `flow-reveal-${element.getAttribute("data-partner")}`;
  const path = svgEl("path", { class: "flow-reveal", pathLength: "1" });
  const mask = svgEl("mask", { id, maskUnits: "userSpaceOnUse" });
  mask.append(path);
  element.append(mask);
  element.style.setProperty("--order", String(order));
  body.setAttribute("mask", `url(#${id})`);
  path.addEventListener("animationend", () => {
    body.removeAttribute("mask");
    mask.remove();
  });
  return (d, { x0, y0, x1, y1 }, strokeWidth) => {
    path.setAttribute("d", d);
    path.setAttribute("stroke-width", String(strokeWidth));
    // Une marge d'un trait entier autour de la courbe : rien n'est rogné.
    mask.setAttribute("x", String(x0 - strokeWidth));
    mask.setAttribute("y", String(y0 - strokeWidth));
    mask.setAttribute("width", String(x1 - x0 + 2 * strokeWidth));
    mask.setAttribute("height", String(y1 - y0 + 2 * strokeWidth));
  };
}

/** Branche le survol, le toucher et le focus de la flèche ; renvoie de quoi montrer l'infobulle au focus. */
function listenToArrow(
  hit: SVGPathElement,
  iso3: string,
  description: ReturnType<typeof describeArrow>,
  { tooltip, onHighlight }: ArrowHandlers,
): () => void {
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
    dismissOnNextTouchElsewhere(hide);
  });
  const showFromFocus = (): void => {
    const { left, top, width } = hit.getBoundingClientRect();
    showAt(left + width / 2, top);
  };
  // Échap ferme l'infobulle jusqu'au prochain focus : la fin d'un zoom ne la rouvre pas.
  let dismissed = false;
  hit.addEventListener("focus", () => {
    dismissed = false;
    showFromFocus();
  });
  hit.addEventListener("blur", () => {
    dismissed = false;
    hide();
  });
  hit.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    dismissed = true;
    tooltip.hide();
  });
  return () => {
    if (!dismissed) showFromFocus();
  };
}

/** Au toucher il n'y a pas de « sortie » : l'infobulle reste jusqu'au prochain appui ailleurs. */
function dismissOnNextTouchElsewhere(hide: () => void): void {
  const dismiss = (event: Event): void => {
    if (event.target instanceof Element && event.target.closest(".flow-hit")) {
      return;
    }
    document.removeEventListener("pointerdown", dismiss);
    hide();
  };
  document.addEventListener("pointerdown", dismiss);
}
