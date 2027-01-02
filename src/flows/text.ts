import { formatPercent, formatUsd } from "../text/format.ts";
import { reliabilityText } from "../text/plain.ts";
import { shareOfTotalText } from "../text/trade-words.ts";
import type { Flow, FlowModel, TradeArrow } from "./model.ts";

const PARTNER_WORDS = {
  sells: "Client",
  buys: "Fournisseur",
} as const satisfies Record<Flow, string>;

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
  const partner = PARTNER_WORDS[model.flow];
  const facts = [
    `${formatPercent(arrow.sharePct)} ${shareOfTotalText(model.flow)}`,
    formatUsd(arrow.valueUsd),
    ...(source === null
      ? []
      : [
          `Source : ${source.name}, ${source.refYear}`,
          `Fiabilité : ${reliabilityText(source.confidence)}`,
        ]),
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
  return `${subject} ${formatPercent(model.drawnSharePct)} ${shareOfTotalText(model.flow)}. Le reste n'est pas dessiné.`;
}
