import { el } from "../dom.ts";

/** « Fiche disponible », avec le nombre de pays quand on le connaît (lu dans l'index des fiches). */
function withProfileLabel(count: number | null): string {
  return count === null
    ? "Fiche disponible"
    : `Fiche disponible (${count} pays)`;
}

/**
 * Légende des deux états des pays : le motif de chaque pastille reprend celui de la carte.
 * `count` : le nombre de pays avec fiche, ou `null` quand la couverture est inconnue.
 */
export function createLegend(count: number | null = null): HTMLElement {
  const legend = el("aside", undefined, {
    "aria-label": "Légende",
    class: "legend",
  });
  const items: readonly [hasProfile: boolean, label: string][] = [
    [true, withProfileLabel(count)],
    [false, "Pas de fiche"],
  ];
  for (const [hasProfile, label] of items) {
    const item = el("span", undefined, { class: "legend-item" });
    const swatch = el("span", undefined, {
      class: "legend-swatch",
      "data-has-profile": String(hasProfile),
      "aria-hidden": "true",
    });
    item.append(swatch, label);
    legend.append(item);
  }
  return legend;
}
