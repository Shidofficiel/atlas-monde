import { el } from "../dom.ts";
import type { CountryProfile } from "../schema/profile.ts";
import { formatDateFr } from "../text/format.ts";
import { createTerm } from "../ui/term.ts";
import { regimeNode } from "./inline-terms.ts";

type Politics = CountryProfile["politics"];

function row(
  name: string,
  factId: string,
  label: (string | Node)[],
  value: (string | Node)[],
): HTMLElement {
  const item = el("div", undefined, {
    class: "leader",
    "data-leader": name,
    "data-fact-ref": factId,
  });
  const term = el("dt");
  term.append(...label);
  const description = el("dd");
  description.append(...value);
  item.append(term, description);
  return item;
}

/** Le pouvoir en quatre lignes. Les dirigeants sont datés de leur récupération. */
export function renderLeaders(politics: Politics): HTMLElement {
  const { regime, constitutionalForm, headOfState, headOfGovernment } =
    politics;
  const at = (leader: { retrievedAt: string }) =>
    ` (au ${formatDateFr(leader.retrievedAt)})`;
  const list = el("dl", undefined, { class: "leaders" });
  list.append(
    row(
      "regime",
      "politics.regime",
      ["Régime (selon ", createTerm("vdem"), `, ${regime.refYear})`],
      [regimeNode(regime)],
    ),
    row(
      "form",
      "politics.constitutionalForm",
      [
        createTerm("formeConstitutionnelle", {
          label: "Forme constitutionnelle",
        }),
      ],
      [constitutionalForm.value],
    ),
    row(
      "head-of-state",
      "politics.headOfState",
      [`Chef de l'État${at(headOfState)}`],
      [headOfState.value],
    ),
    row(
      "head-of-government",
      "politics.headOfGovernment",
      [`Chef du gouvernement${at(headOfGovernment)}`],
      [headOfGovernment.value],
    ),
  );
  return list;
}
