import { z } from "zod";
import { httpsUrl, isoDate, refYear } from "./primitives.ts";

/**
 * Un pays que nous avons vérifié et qui n'a pas de fiche, tel que `index.json` le liste.
 * La phrase vient de la donnée (gabarit rempli avec les années mesurées) : le front ne la réécrit pas.
 * `reason` reste un texte libre ici : un code inconnu ne doit pas faire perdre le reste de l'index.
 */
export const withheldEntry = z.object({
  iso3: z.string().regex(/^[A-Z]{3}$/),
  reason: z.string().min(1),
  sentence: z.string().min(1),
  /** Qui a été interrogé : « UN Comtrade », « Banque mondiale », « V-Dem ». */
  source: z.string().min(1),
  /** La requête que chacun peut rejouer pour voir la même réponse. */
  queryUrl: httpsUrl,
  yearChecked: refYear,
  checkedAt: isoDate,
});
export type WithheldEntry = z.infer<typeof withheldEntry>;

/** Les pays retenus par ISO3. */
export type Withheld = ReadonlyMap<string, WithheldEntry>;

/** Aucun pays vérifié : la couverture est inconnue, ou l'index n'en liste pas. */
export const NO_WITHHELD: Withheld = new Map();
