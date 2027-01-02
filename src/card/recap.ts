import { el } from "../dom.ts";
import { type Flow, type FlowModel, sourceShortName } from "../flows/model.ts";
import type { CountryProfile, Measure, RankedList } from "../schema/profile.ts";
import { formatApproxMeasure, formatPercent } from "../text/format.ts";
import { reliabilityText } from "../text/plain.ts";
import { flag, isDoubtful } from "./headline.ts";

export type TradeRecap = {
  element: HTMLElement;
  /** Sans fiche, ou avec les flèches d'un autre pays, le résumé se masque. */
  update: (profile: CountryProfile | null, model: FlowModel | null) => void;
};

const PARTNERS_NAMED = 3;
/** En dessous, les parts sans pays précis sont trop petites pour être citées. */
const UNLOCATED_MIN_SHARE_PCT = 1;

const COUNT_WORDS = ["", "un", "deux", "trois"];

const WORDS = {
  sells: {
    did: "a vendu",
    partners: "clients",
    firstPartner: "Son premier client",
    where: "où vont",
  },
  buys: {
    did: "a acheté",
    partners: "fournisseurs",
    firstPartner: "Son premier fournisseur",
    where: "d'où viennent",
  },
} as const satisfies Record<Flow, object>;

function totalOf(profile: CountryProfile, flow: Flow): Measure {
  const { economy } = profile;
  return flow === "sells" ? economy.exportsGoods : economy.importsGoods;
}

function partnersOf(profile: CountryProfile, flow: Flow): RankedList {
  const { economy } = profile;
  return flow === "sells" ? economy.exportPartners : economy.importPartners;
}

function amountLine(total: Measure, flow: Flow): string {
  return `En ${total.refYear}, ce pays ${WORDS[flow].did} à l'étranger pour ${formatApproxMeasure(total.value, total.unit)} de produits (les services, comme le tourisme, ne sont pas comptés).`;
}

function partnersLine(list: RankedList, flow: Flow): string {
  const top = list.items.slice(0, PARTNERS_NAMED);
  const names = top
    .map((p) => `${p.labelFr} (${formatPercent(p.sharePct)})`)
    .join(", ");
  const words = WORDS[flow];
  const lead =
    top.length === 1
      ? words.firstPartner
      : `Ses ${COUNT_WORDS[top.length]} premiers ${words.partners}`;
  return `${lead} : ${names}.`;
}

/** Les parts que la source range dans des zones sans pays précis (« Other Asia, nes »…). */
function unlocatedSharePct(model: FlowModel): number {
  return model.offMap
    .filter((s) => s.reason === "unlocated" || s.reason === "small-areas")
    .reduce((total, s) => total + s.sharePct, 0);
}

function arrowsLine(model: FlowModel): string {
  const count = model.arrows.length;
  if (count === 0) return "Aucune flèche à dessiner pour ce pays.";
  const where = WORDS[model.flow].where;
  const unlocated = unlocatedSharePct(model);
  const aside =
    unlocated >= UNLOCATED_MIN_SHARE_PCT
      ? ` (dont ${formatPercent(unlocated)} rangé dans des zones sans pays précis)`
      : "";
  const [subject, covers] =
    count === 1
      ? ["La flèche", "Elle couvre"]
      : [`Les ${count} flèches`, "Elles couvrent"];
  return `${subject} montre${count === 1 ? "" : "nt"} ${where} ces produits. ${covers} ${formatPercent(model.drawnSharePct)} ; le reste n'est pas dessiné${aside}.`;
}

/** Ouvre les détails sourcés de la fiche et y amène le regard. */
function revealDetails(from: HTMLElement): void {
  const details = from.parentElement?.querySelector("details[data-details]");
  if (!(details instanceof HTMLDetailsElement)) return;
  details.open = true;
  details.scrollIntoView({ block: "nearest" });
  details.querySelector("summary")?.focus();
}

/** Le total et la liste des partenaires sont deux faits : chacun a sa fiabilité, dite à part. */
function sourceLine(
  total: Measure,
  partners: RankedList,
  recap: HTMLElement,
): HTMLElement {
  const more = el("button", "Voir les détails", {
    type: "button",
    class: "recap-more",
  });
  more.addEventListener("click", () => revealDetails(recap));
  const node = el(
    "p",
    `Source : ${sourceShortName(total.sourceId)}, ${total.refYear}. Fiabilité du total : ${reliabilityText(total.confidence)} ; des partenaires : ${reliabilityText(partners.confidence)}. `,
    { class: "recap-source", "data-recap-line": "source" },
  );
  node.append(more);
  return node;
}

/**
 * Le résumé des échanges, juste sous la bascule Ventes / Achats : 3 lignes en mots simples,
 * écrites par un gabarit à partir des seuls chiffres sourcés de la fiche (jamais de texte libre).
 * Le total, l'année et la fiabilité sont ceux du fait sourcé ; les détails restent à un clic.
 */
export function createTradeRecap(): TradeRecap {
  const element = el("section", undefined, {
    class: "trade-recap",
    "aria-label": "Résumé des échanges",
    "data-recap": "",
  });
  element.hidden = true;

  function update(
    profile: CountryProfile | null,
    model: FlowModel | null,
  ): void {
    const matches =
      profile !== null && model !== null && profile.iso3 === model.country.iso3;
    element.hidden = !matches;
    if (!matches) return;
    const { flow } = model;
    const total = totalOf(profile, flow);
    element.setAttribute("data-flow", flow);
    const partners = partnersOf(profile, flow);
    const warnings = [
      isDoubtful(total) &&
        flag(
          "Sources en désaccord sur ce total : à prendre avec prudence.",
          "faible",
        ),
      isDoubtful(partners) &&
        flag(
          "Sources en désaccord sur la liste des partenaires : à prendre avec prudence.",
          "faible",
        ),
    ].filter((node) => node !== false);
    const lines = [
      el("p", amountLine(total, flow), { "data-recap-line": "amount" }),
      el("p", partnersLine(partners, flow), { "data-recap-line": "partners" }),
      el("p", arrowsLine(model), { "data-recap-line": "arrows" }),
      ...warnings,
      sourceLine(total, partners, element),
    ];
    element.replaceChildren(...lines);
  }

  return { element, update };
}
