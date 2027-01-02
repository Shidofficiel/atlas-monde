import { withTerms } from "../card/inline-terms.ts";
import { el } from "../dom.ts";
import type { WithheldEntry } from "../schema/withheld.ts";
import { formatDateLongFr } from "./format.ts";

/**
 * Pourquoi un pays n'a pas de fiche. Les codes viennent de `data/eligibility.json` ; la phrase
 * complète, avec ses années mesurées, vient de la même donnée (`entry.sentence`). Ici, seulement
 * un rappel court par code, pour les noms accessibles et la recherche. Jamais de cause déduite.
 */
const SHORT_REASONS: Readonly<Record<string, string>> = {
  "trade-not-reported": "pas de chiffres récents du commerce (ONU)",
  "trade-too-old": "chiffres du commerce trop anciens",
  "no-worldbank": "pas de chiffres récents de la Banque mondiale",
  "no-vdem": "non classé par V-Dem",
};

export const KNOWN_REASONS: readonly string[] = Object.keys(SHORT_REASONS);

/** Le rappel court d'une raison, ou rien si le pays n'a pas été vérifié ou si le code est inconnu. */
export function shortReason(
  entry: WithheldEntry | undefined,
): string | undefined {
  return entry === undefined ? undefined : SHORT_REASONS[entry.reason];
}

/** Le nom accessible d'un pays sans fiche : « Russie (pas de fiche : pas de chiffres récents du commerce (ONU)) ». */
export function noFicheLabel(
  name: string,
  entry: WithheldEntry | undefined,
): string {
  const reason = shortReason(entry);
  return `${name} (pas de fiche${reason === undefined ? "" : ` : ${reason}`})`;
}

/**
 * Le message d'un pays sans fiche. Vérifié : sa phrase sourcée, la date de la vérification et un
 * lien vers la requête qui la prouve. Sinon (ou code inconnu) : « pas encore de fiche », sans raison.
 */
export function noFicheMessage(
  name: string,
  entry: WithheldEntry | undefined,
): (string | Node)[] {
  if (entry === undefined || shortReason(entry) === undefined) {
    return [`${name} : pas encore de fiche.`];
  }
  const source = el("a", `Source : ${entry.source}, ${entry.yearChecked}`, {
    href: entry.queryUrl,
    target: "_blank",
    rel: "noopener noreferrer",
  });
  return [
    `${name} : pas de fiche. `,
    // La bulle s'ouvre vers le haut : le message est en bas de l'écran.
    ...withTerms(entry.sentence, { placement: "above" }),
    ` Vérifié le ${formatDateLongFr(entry.checkedAt)}. `,
    source,
  ];
}
