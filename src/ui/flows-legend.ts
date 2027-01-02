import { el } from "../dom.ts";
import { arrowWidthPx, type Flow, type FlowModel } from "../flows/model.ts";
import { flowCoverageText } from "../flows/text.ts";
import { formatPercent } from "../text/format.ts";

export type FlowsLegend = {
  element: HTMLElement;
  /** `null` masque la légende : sans flèches, il n'y a rien à lire. */
  update: (model: FlowModel | null) => void;
};

const KIND_TEXT: Record<Flow, string> = {
  sells: "Ventes : trait plein, du pays vers ses clients",
  buys: "Achats : trait en pointillés, des fournisseurs vers le pays",
};

const NARROW_SCREEN = "(max-width: 719px)";

/** Les deux parts qui servent de repères d'épaisseur. */
const SAMPLE_SHARES = [5, 25];

/**
 * Légende des flèches : le sens, qui déclare les chiffres, la part que les flèches
 * couvrent (et le reste qui n'est pas dessiné), et ce que veut dire l'épaisseur.
 */
export function createFlowsLegend(): FlowsLegend {
  const element = el("details", undefined, {
    "aria-label": "Légende des flèches",
    class: "flows-legend",
  });
  element.hidden = true;
  // Sur petit écran la légende est repliée : la carte passe avant.
  element.open = !window.matchMedia(NARROW_SCREEN).matches;
  const body = el("div", undefined, { class: "flows-legend-body" });
  element.append(el("summary", "Lire les flèches"), body);

  let shown: FlowModel | null = null;
  function update(model: FlowModel | null): void {
    if (model === shown) return;
    shown = model;
    element.hidden = model === null;
    if (model === null) return;
    element.setAttribute("data-flow", model.flow);
    const kind = el("p", undefined, { class: "flows-legend-kind" });
    kind.append(
      el("span", undefined, {
        class: "flow-swatch",
        "data-flow": model.flow,
        "aria-hidden": "true",
      }),
      KIND_TEXT[model.flow],
    );
    const { source } = model;
    if (source === null) {
      body.replaceChildren(
        kind,
        el("p", flowCoverageText(model), { "data-coverage": "" }),
      );
      return;
    }
    body.replaceChildren(
      kind,
      el(
        "p",
        `Chiffres déclarés par le pays choisi (${model.country.name}) à ${source.name}, année ${source.refYear}.`,
      ),
      el("p", flowCoverageText(model), { "data-coverage": "" }),
      thicknessSamples(),
    );
  }

  return { element, update };
}

function thicknessSamples(): HTMLElement {
  const samples = el("div", undefined, { class: "flows-legend-thickness" });
  samples.append(el("p", "Plus le trait est épais, plus la part est grande :"));
  for (const share of SAMPLE_SHARES) {
    const item = el("span", undefined, { class: "thickness-item" });
    const bar = el("span", undefined, {
      class: "thickness-sample",
      "data-sample": String(share),
      "aria-hidden": "true",
    });
    bar.style.height = `${arrowWidthPx(share)}px`;
    item.append(bar, formatPercent(share));
    samples.append(item);
  }
  return samples;
}
