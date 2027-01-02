import { el } from "../dom.ts";
import type { Flow } from "../flows/model.ts";

export type FlowToggle = {
  element: HTMLElement;
  /** Marque le sens choisi ; `null` masque la bascule (pas de flèches à orienter). */
  update: (flow: Flow | null) => void;
};

const FLOWS: readonly { flow: Flow; icon: string; label: string }[] = [
  { flow: "sells", icon: "↗", label: "Ventes" },
  { flow: "buys", icon: "↙", label: "Achats" },
];

/**
 * La bascule Ventes / Achats. Elle ne garde aucun état : le sens vient de
 * l'application (`update`), et un clic sur l'autre sens ne fait que le demander.
 * Elle est créée une fois, donc le focus y reste quand le sens change.
 */
export function createFlowToggle(onChange: (flow: Flow) => void): FlowToggle {
  const element = el("div", undefined, {
    role: "group",
    "aria-label": "Sens des échanges",
    class: "flow-toggle",
  });
  element.hidden = true;
  const buttons = new Map<Flow, HTMLButtonElement>();
  for (const { flow, icon, label } of FLOWS) {
    const button = el("button", undefined, {
      type: "button",
      class: "flow-toggle-button",
      "data-flow": flow,
    });
    button.append(el("span", icon, { "aria-hidden": "true" }), ` ${label}`);
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") !== "true") onChange(flow);
    });
    buttons.set(flow, button);
    element.append(button);
  }

  return {
    element,
    update(current) {
      element.hidden = current === null;
      for (const [flow, button] of buttons) {
        button.setAttribute("aria-pressed", String(flow === current));
      }
    },
  };
}
