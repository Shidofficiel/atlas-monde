/**
 * Le mouvement, en un seul endroit. Les durées vivent dans la feuille de style
 * (`--dur-*`) et valent 0 quand le mouvement est réduit : le code les lit d'ici,
 * il n'a donc pas besoin de savoir pourquoi le mouvement est réduit.
 */

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
const ATTRIBUTE = "data-motion";
const STORAGE_KEY = "atlas-monde:animations-reduites";

export type DurationToken = "base" | "draw" | "zoom";

const root = (): HTMLElement => document.documentElement;

/** L'appareil demande-t-il moins de mouvement ? Le lecteur ne peut pas passer outre. */
export const deviceReducesMotion = (): boolean =>
  window.matchMedia?.(REDUCE_QUERY).matches ?? false;

/** Le lecteur a-t-il choisi de réduire les animations, dans la page ? */
export const isMinimalMotion = (): boolean =>
  root().getAttribute(ATTRIBUTE) === "reduced";

export function setMinimalMotion(minimal: boolean): void {
  if (minimal) root().setAttribute(ATTRIBUTE, "reduced");
  else root().removeAttribute(ATTRIBUTE);
  try {
    if (minimal) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Stockage refusé (navigation privée) : le choix vaut pour cette visite seulement.
  }
}

/** Remet le choix du lecteur, mémorisé lors d'une visite précédente. */
export function restoreMinimalMotion(): void {
  try {
    if (localStorage.getItem(STORAGE_KEY) === "1") setMinimalMotion(true);
  } catch {
    // Stockage refusé : on garde les réglages de l'appareil.
  }
}

/** La durée du jeton `--dur-<token>` en millisecondes ; 0 si le mouvement est réduit ou si la feuille manque. */
export function durationMs(token: DurationToken): number {
  const value = getComputedStyle(root())
    .getPropertyValue(`--dur-${token}`)
    .trim();
  const amount = Number.parseFloat(value);
  if (Number.isNaN(amount)) return 0;
  return value.endsWith("ms") ? amount : amount * 1000;
}
