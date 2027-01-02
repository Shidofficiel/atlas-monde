import type { Classification } from "../schema/profile.ts";
import { entryOf, type TermId, VDEM_CATEGORY_IDS } from "../text/glossary.ts";
import { createTerm, type TermOptions } from "../ui/term.ts";

/**
 * Le nom officiel V-Dem de la catégorie, cliquable pour l'explication simple.
 * Si le libellé de la fiche n'est pas celui du lexique, il reste du texte : on n'explique jamais
 * une autre catégorie que celle de la source.
 */
export function regimeNode(regime: Classification): Node {
  const id = VDEM_CATEGORY_IDS[regime.code];
  if (id === undefined || entryOf(id).label !== regime.labelFr) {
    return document.createTextNode(regime.labelFr);
  }
  return createTerm(id);
}

const NES_SUFFIX = "nes";

/** « Other Asia, nes » : le libellé de la source reste intact, « nes » s'explique au clic. */
export function sourceAreaLabel(label: string): (string | Node)[] {
  if (!label.endsWith(`, ${NES_SUFFIX}`)) return [label];
  return [label.slice(0, -NES_SUFFIX.length), createTerm("nes")];
}

/** Les mots difficiles qu'on retrouve dans les notes écrites à la main, et leur terme du lexique. */
const HARD_WORDS = {
  PIB: "pib",
  SH: "sh",
  nes: "nes",
  recoupement: "recoupement",
  "V-Dem": "vdem",
} as const satisfies Record<string, TermId>;

const HARD_WORD_PATTERN = new RegExp(
  `\\b(${Object.keys(HARD_WORDS).join("|")})\\b`,
  "g",
);

/** Le texte d'une note, tel qu'écrit, avec chaque mot difficile rendu cliquable. */
export function withTerms(
  text: string,
  options: TermOptions = {},
): (string | Node)[] {
  const parts: (string | Node)[] = [];
  let cursor = 0;
  for (const match of text.matchAll(HARD_WORD_PATTERN)) {
    parts.push(text.slice(cursor, match.index));
    parts.push(
      createTerm(HARD_WORDS[match[1] as keyof typeof HARD_WORDS], options),
    );
    cursor = match.index + match[0].length;
  }
  parts.push(text.slice(cursor));
  return parts;
}
