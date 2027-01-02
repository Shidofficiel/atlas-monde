// The note of a divergent cross-check that no human wrote: a fixed sentence filled with the
// measured figures. It states the gap and where both values come from, and never a cause.
import { formatMeasure } from "../../src/text/format.ts";
import type { CrossKey } from "./shared.ts";

/** One side of the comparison: where the value comes from. */
export type GapSide = { sourceId: string; queryUrl: string; value: number };

export type Gap = {
  key: CrossKey;
  deltaPct: number;
  tolerancePct: number;
  refYear: number;
  /** The value shown on the fiche. */
  primary: GapSide;
  /** The value it was compared with. */
  secondary: GapSide;
};

/** How a source is named after « selon ». */
const SOURCE_PHRASE: Record<string, string> = {
  worldbank: "la Banque mondiale",
  imf: "le FMI",
  comtrade: "UN Comtrade",
};

const INDICATOR_LABEL: Record<CrossKey, string> = {
  gdp: "PIB",
  population: "population",
  exportsGoods: "exportations de biens",
  importsGoods: "importations de biens",
};

export const percent = (value: number): string =>
  `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value)} %`;

function sourcePhrase(sourceId: string): string {
  const phrase = SOURCE_PHRASE[sourceId];
  if (phrase === undefined)
    throw new Error(`gabarit d'écart : source inconnue « ${sourceId} »`);
  return phrase;
}

/** « 449,66 milliards de dollars US selon la Banque mondiale (PIB) ». */
function describeSide(side: GapSide, key: CrossKey): string {
  const unit = key === "population" ? "personnes" : "USD";
  return `${formatMeasure(side.value, unit)} selon ${sourcePhrase(side.sourceId)} (${INDICATOR_LABEL[key]})`;
}

export function gapNote(gap: Gap): string {
  const { key, primary, secondary } = gap;
  return [
    `Écart mesuré de ${percent(gap.deltaPct)} en ${gap.refYear} (tolérance ${percent(gap.tolerancePct)}) : ${describeSide(primary, key)}, ${describeSide(secondary, key)}.`,
    `Requêtes : ${primary.queryUrl} ; ${secondary.queryUrl}.`,
    "La cause de l'écart n'est pas établie.",
    `La valeur affichée est celle de ${sourcePhrase(primary.sourceId)}.`,
  ].join(" ");
}
