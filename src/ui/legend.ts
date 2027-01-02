import { el } from "../dom.ts";

const ITEMS: readonly [hasProfile: boolean, label: string][] = [
  [true, "Fiche disponible"],
  [false, "Pas de fiche"],
];

/** Légende des deux états des pays : le motif de chaque pastille reprend celui de la carte. */
export function createLegend(): HTMLElement {
  const legend = el("div", undefined, {
    role: "group",
    "aria-label": "Légende",
    class: "legend",
  });
  for (const [hasProfile, label] of ITEMS) {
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
