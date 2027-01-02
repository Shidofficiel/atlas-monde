import { el } from "../dom.ts";
import type { ArrowDescription } from "../flows/text.ts";

const POINTER_OFFSET = 14;
const VIEWPORT_MARGIN = 8;

export type FlowTooltip = {
  element: HTMLElement;
  /** Affiche l'infobulle près d'un point de la fenêtre (pixels d'écran). */
  show: (description: ArrowDescription, at: { x: number; y: number }) => void;
  hide: () => void;
};

/**
 * Infobulle visible d'une flèche (survol, focus, toucher). Les lecteurs d'écran
 * n'en ont pas besoin : la flèche porte déjà le même texte dans son `aria-label`.
 */
export function createFlowTooltip(): FlowTooltip {
  const element = el("div", undefined, {
    class: "flow-tooltip",
    "aria-hidden": "true",
  });
  element.hidden = true;

  return {
    element,
    show({ title, facts }, at) {
      element.replaceChildren(
        el("strong", title),
        ...facts.map((fact) => el("span", fact)),
      );
      element.hidden = false;
      place(element, at);
    },
    hide() {
      element.hidden = true;
    },
  };
}

/** Sous le point, à droite ; reste entièrement dans la fenêtre. */
function place(element: HTMLElement, at: { x: number; y: number }): void {
  const { width, height } = element.getBoundingClientRect();
  const maxLeft = window.innerWidth - width - VIEWPORT_MARGIN;
  const maxTop = window.innerHeight - height - VIEWPORT_MARGIN;
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(at.x + POINTER_OFFSET, maxLeft),
  );
  const top = Math.max(
    VIEWPORT_MARGIN,
    Math.min(at.y + POINTER_OFFSET, maxTop),
  );
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
}
