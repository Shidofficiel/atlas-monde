import { createFlowToggle } from "../card/flow-toggle.ts";
import { el } from "../dom.ts";
import type { Flow } from "../flows/model.ts";
import { createBordersLine } from "../ui/borders-line.ts";
import { createCardFrame } from "../ui/card-frame.ts";
import { createFlowsLegend } from "../ui/flows-legend.ts";
import { createLegend } from "../ui/legend.ts";
import { createToast } from "../ui/toast.ts";
import { createTopbar } from "../ui/topbar.ts";

export type ShellOptions = {
  /** Le champ de recherche, posé dans la barre du haut. */
  search: HTMLElement;
  /** Nombre de pays avec fiche, pour la légende ; `null` quand on ne le sait pas. */
  coverageCount: number | null;
  onCloseCard: () => void;
  onFlowChange: (flow: Flow) => void;
};

/** Tout ce que la page pose autour de la carte : ce qui flotte au-dessus d'elle. */
export function createShell(root: HTMLElement, options: ShellOptions) {
  const mapHost = el("main", undefined, { class: "map-host" });
  const card = createCardFrame({ onClose: options.onCloseCard });
  const flowToggle = createFlowToggle(options.onFlowChange);
  card.toolbar.append(flowToggle.element);
  const toast = createToast();
  const flowsLegend = createFlowsLegend();
  const legend = createLegend(options.coverageCount);
  legend.append(flowsLegend.element);
  const topbar = createTopbar(options.search);
  const bordersLine = createBordersLine();
  root.replaceChildren(
    topbar,
    mapHost,
    card.element,
    card.status,
    legend,
    bordersLine,
    toast.element,
  );
  return {
    mapHost,
    card,
    flowToggle,
    toast,
    legend,
    flowsLegend,
    topbar,
    bordersLine,
  };
}
