const DAY_MS = 86_400_000;

const toUtcMs = (isoDate: string): number => Date.parse(`${isoDate}T00:00:00Z`);

/** Jours entiers de `fromIso` à `toIso` (dates AAAA-MM-JJ, minuit UTC) ; `NaN` si l'une est illisible. */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.floor((toUtcMs(toIso) - toUtcMs(fromIso)) / DAY_MS);
}

/** Jours entiers écoulés entre une date ISO et `today`. */
export function daysSince(iso: string, today: Date): number {
  return Math.floor((today.getTime() - toUtcMs(iso)) / DAY_MS);
}
