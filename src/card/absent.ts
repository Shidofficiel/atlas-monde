import { el } from "../dom.ts";
import type { Absent } from "../schema/profile.ts";
import { absentSentence } from "../text/absent.ts";
import { formatDateFr } from "../text/format.ts";
import type { FactOptions } from "./fact.ts";
import { sourceName } from "./source-name.ts";

/**
 * Un fait que la fiche ne peut pas donner : la raison, la dernière année connue, et d'où vient
 * la vérification (source, date). Aucun chiffre, aucune fiabilité : il n'y a rien à évaluer.
 */
export function renderAbsentFact(
  fact: Absent,
  options: Pick<FactOptions, "id" | "label">,
): HTMLElement {
  const root = el("div", undefined, {
    class: "fact fact-absent",
    "data-fact": options.id,
  });
  const label = el("span", undefined, { class: "fact-label" });
  label.append(...options.label, " : ");
  const provenance = el("small", undefined, { class: "provenance" });
  provenance.append(
    "Source consultée : ",
    el("a", sourceName(fact.sourceId), {
      href: fact.humanUrl,
      rel: "noopener",
      "data-source": fact.sourceId,
    }),
    " · vérifié le ",
    el("span", formatDateFr(fact.retrievedAt), { "data-retrieved": "" }),
  );
  root.append(
    label,
    el("span", absentSentence(fact), { "data-value": "", "data-absent": "" }),
    el("br"),
    provenance,
  );
  return root;
}
