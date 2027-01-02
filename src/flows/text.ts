import { formatPercent, formatUsd } from "../text/format.ts";
import { reliabilityText } from "../text/plain.ts";
import type { Flow, FlowModel, TradeArrow } from "./model.ts";

const FLOW_WORDS = {
  sells: { partner: "Client", total: "des ventes de biens" },
  buys: { partner: "Fournisseur", total: "des achats de biens" },
} as const satisfies Record<Flow, { partner: string; total: string }>;

export type ArrowDescription = {
  /** « Client : Allemagne » */
  title: string;
  /** Part, montant, source, année, fiabilité : une info par ligne. */
  facts: string[];
  /** Tout en une phrase, pour les lecteurs d'écran. */
  label: string;
};

/** Le texte d'une flèche. Le survol, le focus et `aria-label` disent exactement la même chose. */
export function describeArrow(
  model: FlowModel,
  arrow: TradeArrow,
): ArrowDescription {
  const { source } = model;
  const partner = FLOW_WORDS[model.flow].partner;
  const facts = [
    `${formatPercent(arrow.sharePct)} ${FLOW_WORDS[model.flow].total}`,
    formatUsd(arrow.valueUsd),
    `Source : ${source.name}, ${source.refYear}`,
    `Fiabilité : ${reliabilityText(source.confidence)}`,
  ];
  return {
    title: `${partner} : ${arrow.name}`,
    facts,
    label: `${model.country.name} : ${partner.toLowerCase()} ${arrow.name}. ${facts.join(". ")}.`,
  };
}

/** Ce que couvrent les flèches, et ce qu'elles ne couvrent pas. */
export function flowCoverageText(model: FlowModel): string {
  const count = model.arrows.length;
  if (count === 0) return "Aucune flèche à dessiner pour ce pays.";
  const subject =
    count === 1 ? "Cette flèche couvre" : `Ces ${count} flèches couvrent`;
  return `${subject} ${formatPercent(model.drawnSharePct)} ${FLOW_WORDS[model.flow].total}. Le reste n'est pas dessiné.`;
}
