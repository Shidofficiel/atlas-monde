import { el } from "../dom.ts";
import type { Flow, FlowModel, OffMapShare } from "../flows/model.ts";
import { formatPercent } from "../text/format.ts";
import { reliabilityText } from "../text/plain.ts";
import { sourceAreaLabel, withTerms } from "./inline-terms.ts";

export type FlowsHandlers = {
  onFlowChange: (flow: Flow) => void;
  /** Le pointeur est sur la ligne d'un partenaire (`iso3`), ou la quitte (`null`). */
  onHighlight: (iso3: string | null) => void;
};

export type FlowsPanel = {
  element: HTMLElement;
  /** `null` masque le panneau : pas de fiche, donc pas de flèches. */
  update: (model: FlowModel | null) => void;
};

const FLOWS: readonly { flow: Flow; icon: string; label: string }[] = [
  { flow: "sells", icon: "↗", label: "Ventes" },
  { flow: "buys", icon: "↙", label: "Achats" },
];

const CAPTIONS: Record<Flow, string> = {
  sells: "Les flèches partent de ce pays vers ses 5 premiers clients.",
  buys: "Les flèches arrivent à ce pays depuis ses 5 premiers fournisseurs.",
};

/**
 * Le panneau des échanges de la fiche : la bascule Ventes / Achats, la liste des
 * partenaires dessinés (le survol d'une ligne allume sa flèche) et, à part, ce qui
 * n'a pas de flèche. Le panneau est créé une fois, puis mis à jour : la bascule
 * n'est pas reconstruite, donc le focus y reste.
 */
export function createFlowsPanel(handlers: FlowsHandlers): FlowsPanel {
  const element = el("section", undefined, {
    class: "flows-panel",
    "data-flows": "",
  });
  element.hidden = true;

  const buttons = new Map<Flow, HTMLButtonElement>();
  const toggle = el("div", undefined, {
    role: "group",
    "aria-label": "Sens des échanges",
    class: "flow-toggle",
  });
  for (const { flow, icon, label } of FLOWS) {
    const button = el("button", undefined, {
      type: "button",
      class: "flow-toggle-button",
      "data-flow": flow,
    });
    button.append(el("span", icon, { "aria-hidden": "true" }), ` ${label}`);
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") !== "true") {
        handlers.onFlowChange(flow);
      }
    });
    buttons.set(flow, button);
    toggle.append(button);
  }

  const caption = el("p", undefined, { class: "flow-caption" });
  const list = el("ol", undefined, { class: "flow-list" });
  const offMap = el("div", undefined, { class: "flow-offmap" });
  const provenance = el("p", undefined, {
    class: "flow-provenance",
    "data-provenance": "",
  });
  element.append(
    el("h3", "Échanges sur la carte"),
    toggle,
    caption,
    list,
    offMap,
    provenance,
  );

  function update(model: FlowModel | null): void {
    element.hidden = model === null;
    if (model === null) return;
    for (const [flow, button] of buttons) {
      button.setAttribute("aria-pressed", String(flow === model.flow));
    }
    caption.textContent = CAPTIONS[model.flow];
    list.replaceChildren(...model.arrows.map((a) => partnerRow(a, handlers)));
    offMap.replaceChildren(...offMapContent(model));
    provenance.setAttribute("data-confidence", model.source.confidence);
    provenance.textContent = `Chiffres déclarés par ce pays à ${model.source.name}, année ${model.source.refYear}. Fiabilité : ${reliabilityText(model.source.confidence)}.`;
  }

  return { element, update };
}

function partnerRow(
  arrow: FlowModel["arrows"][number],
  handlers: FlowsHandlers,
): HTMLElement {
  const row = el("li", undefined, { "data-partner": arrow.iso3 });
  row.append(el("span", arrow.name), el("span", formatPercent(arrow.sharePct)));
  row.addEventListener("pointerenter", () => handlers.onHighlight(arrow.iso3));
  row.addEventListener("pointerleave", () => handlers.onHighlight(null));
  return row;
}

/** Les parts sans flèche : pastilles avec leur part, le libellé de la source et sa note. */
function offMapContent(model: FlowModel): HTMLElement[] {
  if (model.offMap.length === 0) return [];
  const chips = el("ul", undefined, { class: "flow-chips" });
  chips.append(...model.offMap.map(chip));
  return [
    el("p", "Hors carte : pas de flèche pour ces parts.", {
      class: "flow-offmap-title",
      "data-offmap": "",
    }),
    chips,
  ];
}

function chip(share: OffMapShare): HTMLElement {
  const item = el("li", undefined, {
    class: "flow-chip",
    "data-reason": share.reason,
  });
  const main = el("span");
  main.append(
    ...(share.reason === "unlocated"
      ? sourceAreaLabel(share.label)
      : [share.label]),
    share.reason === "no-shape" ? " (pas de forme sur la carte)" : "",
    ` : ${formatPercent(share.sharePct)}`,
  );
  item.append(main);
  if (share.note !== undefined) {
    const note = el("details", undefined, { class: "flow-chip-note" });
    note.append(el("summary", "Pourquoi ?"), el("p"));
    note.querySelector("p")?.append(...withTerms(share.note));
    item.append(note);
  }
  return item;
}
