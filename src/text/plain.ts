import type { Confidence } from "../schema/primitives.ts";
import {
  type CountryProfile,
  isAbsent,
  type RankedList,
} from "../schema/profile.ts";
import { PRODUCT_NAMES } from "./products.ts";

type RankedItem = RankedList["items"][number];

const PRODUCTS_IN_SENTENCE = 3;

const RELIABILITY_TEXT: Record<Confidence, string> = {
  élevée: "bonne (2 sources d'accord)",
  moyenne: "moyenne (1 source)",
  faible: "faible (sources en désaccord)",
};

/** Ce que veut dire la fiabilité d'un chiffre, en toutes lettres. */
export function reliabilityText(confidence: Confidence): string {
  return RELIABILITY_TEXT[confidence];
}

/** Nom simple d'un produit ; à défaut, le début de l'intitulé officiel du chapitre. */
export function productName(item: RankedItem): string {
  const known = PRODUCT_NAMES[item.code];
  if (known !== undefined) return known;
  const title = item.labelFr.split(";")[0]?.trim() ?? item.labelFr;
  return title.charAt(0).toLowerCase() + title.slice(1);
}

function leadingProducts(list: RankedList): string {
  return list.items.slice(0, PRODUCTS_IN_SENTENCE).map(productName).join(" ; ");
}

/** Gabarit fixe rempli avec les données : jamais de texte libre. Rien à dire sans classement publié. */
export function specialtySentence(profile: CountryProfile): string | null {
  const { topExports } = profile.economy;
  if (isAbsent(topExports)) return null;
  return `Ses trois premiers produits vendus : ${leadingProducts(topExports)}.`;
}
