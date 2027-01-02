import type { Measure } from "../schema/profile.ts";

const NBSP = "\u00a0";
const SIGNIFICANT_DIGITS = 3;

const number = (maxDecimals: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: maxDecimals });

/**
 * Pas de « billion » : en français c'est 10^12, en anglais 10^9, ce qui prête à confusion.
 * Tout ce qui dépasse le milliard s'écrit en milliards.
 */
const SCALES: readonly [factor: number, singular: string, plural: string][] = [
  [1e9, "milliard", "milliards"],
  [1e6, "million", "millions"],
];

export function formatPercent(value: number): string {
  return `${number(1).format(value)}${NBSP}%`;
}

/** « 3 379,84 milliards » ; sans échelle, le nombre seul. */
function scaled(value: number): { text: string; hasScale: boolean } {
  for (const [factor, singular, plural] of SCALES) {
    if (value < factor) continue;
    const amount = value / factor;
    const rounded = Math.round(amount * 100) / 100;
    const noun = rounded >= 2 ? plural : singular;
    return {
      text: `${number(2).format(amount)}${NBSP}${noun}`,
      hasScale: true,
    };
  }
  return { text: number(0).format(value), hasScale: false };
}

function withUnit(value: number, unit: string): string {
  const { text, hasScale } = scaled(value);
  return `${text}${hasScale ? `${NBSP}de` : ""}${NBSP}${unit}`;
}

export const formatUsd = (value: number): string =>
  withUnit(value, "dollars US");

const formatPeople = (value: number): string => withUnit(value, "personnes");

export function formatMeasure(value: number, unit: Measure["unit"]): string {
  if (unit === "USD") return formatUsd(value);
  if (unit === "personnes") return formatPeople(value);
  return formatPercent(value);
}

/** Valeur exacte (non arrondie). */
export function formatExact(value: number, unit: Measure["unit"]): string {
  return `${number(2).format(value)}${NBSP}${unit}`;
}

/** 3 379 842 729 586 devient 3 380 000 000 000 : l'écart reste sous 0,5 %. */
export function roundToSignificant(
  value: number,
  digits = SIGNIFICANT_DIGITS,
): number {
  if (value === 0) return 0;
  const step = 10 ** (Math.floor(Math.log10(Math.abs(value))) - digits + 1);
  return Math.round(value / step) * step;
}

/** Montant arrondi pour l'œil humain. La valeur exacte reste dans les détails. */
export function formatApproxMeasure(
  value: number,
  unit: Measure["unit"],
): string {
  return `environ ${formatMeasure(roundToSignificant(value), unit)}`;
}

/** AAAA-MM-JJ vers JJ/MM/AAAA. */
export function formatDateFr(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const longDate = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** AAAA-MM-JJ vers « 2 janvier 2027 ». */
export function formatDateLongFr(iso: string): string {
  return longDate.format(new Date(`${iso}T00:00:00Z`));
}
