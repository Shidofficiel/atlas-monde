import type { Measure } from "../schema/profile.ts";

const NBSP = "\u00a0";

const number = (max: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: max });

export function formatPercent(value: number): string {
  return `${number(1).format(value)}${NBSP}%`;
}

const SCALES: readonly [number, string, string][] = [
  [1e12, "billion", "billions"],
  [1e9, "milliard", "milliards"],
  [1e6, "million", "millions"],
];

function scaled(value: number): string {
  for (const [factor, singular, plural] of SCALES) {
    if (value >= factor) {
      const n = value / factor;
      const rounded = Math.round(n * 100) / 100;
      return `${number(2).format(n)}${NBSP}${rounded >= 2 ? plural : singular}`;
    }
  }
  return number(0).format(value);
}

export function formatUsd(value: number): string {
  const text = scaled(value);
  const hasScale = SCALES.some(
    ([, s, p]) => text.endsWith(s) || text.endsWith(p),
  );
  return `${text}${hasScale ? `${NBSP}de` : ""}${NBSP}dollars${NBSP}US`;
}

export function formatPeople(value: number): string {
  const text = scaled(value);
  const hasScale = SCALES.some(
    ([, s, p]) => text.endsWith(s) || text.endsWith(p),
  );
  return `${text}${hasScale ? `${NBSP}de` : ""}${NBSP}personnes`;
}

export function formatMeasure(value: number, unit: Measure["unit"]): string {
  if (unit === "USD") return formatUsd(value);
  if (unit === "personnes") return formatPeople(value);
  return formatPercent(value);
}

/** Valeur exacte (non arrondie), pour l'info-bulle. */
export function formatExact(value: number, unit: Measure["unit"]): string {
  return `${number(2).format(value)}${NBSP}${unit}`;
}

/** AAAA-MM-JJ vers JJ/MM/AAAA. */
export function formatDateFr(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const DAY_MS = 86_400_000;

/** Jours entiers écoulés entre une date ISO (minuit UTC) et `today`. */
export function daysSince(iso: string, today: Date): number {
  return Math.floor(
    (today.getTime() - Date.parse(`${iso}T00:00:00Z`)) / DAY_MS,
  );
}
