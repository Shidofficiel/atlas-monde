import { el } from "../dom.ts";
import { createTerm } from "./term.ts";

const SUMMARY = "Frontières : vue Natural Earth, certaines sont contestées.";

/** Ligne toujours visible sur les frontières ; un terme ouvre le texte complet. */
export function createBordersLine(): HTMLElement {
  const line = el("div", undefined, { role: "note", class: "borders-line" });
  line.append(
    SUMMARY,
    " ",
    createTerm("frontieresContestees", {
      label: "En savoir plus",
      placement: "above",
    }),
  );
  return line;
}
