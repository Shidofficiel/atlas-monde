import { el } from "../dom.ts";
import { entryOf, TERM_IDS } from "../text/glossary.ts";
import { link, section } from "./layout.ts";

/** Le lexique vient tel quel de `glossary.ts` : les bulles du site et cette page disent la même chose. */
export function addLexicon(main: HTMLElement): void {
  const definitions = el("dl", undefined, { class: "lexicon" });
  for (const id of TERM_IDS) {
    const { label, definition, moreUrl } = entryOf(id);
    const description = el("dd", definition);
    if (moreUrl) description.append(" ", link("En savoir plus", moreUrl));
    definitions.append(el("dt", label, { id: `lexique-${id}` }), description);
  }
  const intro = el(
    "p",
    "Les mots difficiles du site, expliqués simplement. Les mêmes explications s'ouvrent dans des bulles sur la carte.",
  );
  section(main, "lexique", "Lexique", intro, definitions);
}
