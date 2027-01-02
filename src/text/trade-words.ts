import type { Flow } from "../flows/model.ts";

/**
 * Les mots du commerce, écrits une seule fois pour la fiche, les flèches et la légende.
 * « Produits » veut dire des biens : des objets que l'on peut toucher (le terme « biens » du lexique
 * l'explique). Les services (tourisme, banque) ne sont jamais comptés.
 */
export const PRODUCTS = "produits";

const SHARE_OF_TOTAL: Record<Flow, { before: string; after: string }> = {
  sells: { before: "de ses ventes de ", after: " à l'étranger" },
  buys: { before: "de ses achats de ", after: " à l'étranger" },
};

/** « de ses ventes de … à l'étranger » : le produit (ou un terme cliquable) se glisse au milieu. */
export function aroundProducts(flow: Flow): { before: string; after: string } {
  return SHARE_OF_TOTAL[flow];
}

/** « de ses ventes de produits à l'étranger », à la suite d'une part en %. */
export function shareOfTotalText(flow: Flow): string {
  const { before, after } = SHARE_OF_TOTAL[flow];
  return `${before}${PRODUCTS}${after}`;
}
