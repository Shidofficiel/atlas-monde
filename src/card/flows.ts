import { el } from "../dom.ts";
import type { Flow, FlowModel, OffMapShare } from "../flows/model.ts";
import { formatPercent } from "../text/format.ts";
import { reliabilityText } from "../text/plain.ts";
import { sourceAreaLabel, withTerms } from "./inline-terms.ts";

export type FlowsHandlers = {
  /** Le pointeur est sur la ligne d'un partenaire (`iso3`), ou la quitte (`null`). */
  onHighlight: (iso3: string | null) => void;
};

export type FlowsPanel = {
  element: HTMLElement;
  /** `null` masque le panneau : pas de fiche, donc pas de flèches. */
  update: (model: FlowModel | null) => void;
};

const CAPTIONS: Record<Flow, string> = {
  sells: "Les flèches partent de ce pays vers ses 5 premiers clients.",
  buys: "Les flèches arrivent à ce pays depuis ses 5 premiers fournisseurs.",
};

const NO_PARTNERS_TEXT =
  "Aucune flèche : la liste des partenaires n'est pas disponible pour ce sens (voir les détails).";

/**
 * Le panneau des échanges de la fiche : la liste des partenaires dessinés (le
 * survol d'une ligne allume sa flèche) et, à part, ce qui n'a pas de flèche.
 * La bascule Ventes / Achats est dans l'en-tête de la fiche (`createFlowToggle`).
 */
export function createFlowsPanel(handlers: FlowsHandlers): FlowsPanel {
  const element = el("section", undefined, {
    class: "flows-panel",
    "data-flows": "",
  });
  element.hidden = true;

  const caption = el("p", undefined, { class: "flow-caption" });
  const list = el("ol", undefined, { class: "flow-list" });
  const offMap = el("div", undefined, { class: "flow-offmap" });
  const provenance = el("p", undefined, {
    class: "flow-provenance",
    "data-provenance": "",
  });
  element.append(
    el("h3", "Échanges sur la carte"),
    caption,
    list,
    offMap,
    provenance,
  );

  function update(model: FlowModel | null): void {
    element.hidden = model === null;
    if (model === null) return;
    caption.textContent = CAPTIONS[model.flow];
    list.replaceChildren(...model.arrows.map((a) => partnerRow(a, handlers)));
    offMap.replaceChildren(...offMapContent(model));
    const { source } = model;
    if (source === null) {
      provenance.removeAttribute("data-confidence");
      provenance.textContent = NO_PARTNERS_TEXT;
      return;
    }
    provenance.setAttribute("data-confidence", source.confidence);
    provenance.textContent = `Chiffres déclarés par ce pays à ${source.name}, année ${source.refYear}. Fiabilité : ${reliabilityText(source.confidence)}.`;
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
    el(
      "p",
      "Hors carte : pas de flèche pour ces parts, faute de pays précis sur la carte.",
      {
        class: "flow-offmap-title",
        "data-offmap": "",
      },
    ),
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
