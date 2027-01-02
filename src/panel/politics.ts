import type { CountryProfile } from "../schema/profile.ts";
import { renderFactValue } from "./fact.ts";
import { formatDateFr } from "./format.ts";

export const POLITICS_NOTE =
  "La classification V-Dem et la forme constitutionnelle viennent de sources différentes. Elles sont affichées telles quelles, sans rapprochement.";

/**
 * Section « Politique ». Le régime est une classification de V-Dem (jamais un fait brut) ;
 * les dirigeants sont datés de leur récupération. Aucun rapprochement n'est fait entre le
 * régime et la forme constitutionnelle : un écart éventuel reste visible, sans explication.
 */
export function renderPolitics(
  p: CountryProfile["politics"],
  today: Date,
): HTMLElement[] {
  const heading = document.createElement("h3");
  heading.textContent = "Politique";
  const note = document.createElement("p");
  note.textContent = POLITICS_NOTE;
  note.className = "politics-note";
  note.setAttribute("data-politics-note", "");

  const fact = (
    id: string,
    label: string,
    f: CountryProfile["politics"][keyof CountryProfile["politics"]],
  ) => renderFactValue(f, { id, label, today });
  const at = (f: { retrievedAt: string }) => formatDateFr(f.retrievedAt);

  return [
    heading,
    fact("politics.regime", "Régime politique (classification)", p.regime),
    fact(
      "politics.constitutionalForm",
      "Forme constitutionnelle",
      p.constitutionalForm,
    ),
    note,
    fact(
      "politics.headOfState",
      `Chef de l'État au ${at(p.headOfState)}`,
      p.headOfState,
    ),
    fact(
      "politics.headOfGovernment",
      `Chef du gouvernement au ${at(p.headOfGovernment)}`,
      p.headOfGovernment,
    ),
  ];
}
