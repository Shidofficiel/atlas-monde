import { el } from "../dom.ts";
import { type Flow, type FlowModel, sourceShortName } from "../flows/model.ts";
import {
  type Absent,
  type CountryProfile,
  isAbsent,
  type Measure,
  type RankedList,
} from "../schema/profile.ts";
import { absentSentence, reporterNoteText } from "../text/absent.ts";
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

function totalOf(profile: CountryProfile, flow: Flow): Measure | Absent {
  const { economy } = profile;
  return flow === "sells" ? economy.exportsGoods : economy.importsGoods;
}

function partnersOf(profile: CountryProfile, flow: Flow): RankedList | Absent {
  const { economy } = profile;
  return flow === "sells" ? economy.exportPartners : economy.importPartners;
}

function amountLine(total: Measure, flow: Flow): string {
  const amount = `En ${total.refYear}, ce pays ${WORDS[flow].did} à l'étranger pour ${formatApproxMeasure(total.value, total.unit)} de produits (les services, comme le tourisme, ne sont pas comptés).`;
  return total.reporterNote === undefined
    ? amount
    : `${amount} ${reporterNoteText(total.reporterNote)}`;
}

/** Une ligne qui dit pourquoi le chiffre manque, à la place du chiffre. */
const absentLine = (fact: Absent, line: string): HTMLElement =>
  el("p", absentSentence(fact), { "data-recap-line": line, "data-absent": "" });

/** Le total, ou sa raison d'être absent. */
const amountNode = (total: Measure | Absent, flow: Flow): HTMLElement =>
  isAbsent(total)
    ? absentLine(total, "amount")
    : el("p", amountLine(total, flow), { "data-recap-line": "amount" });

/** Les partenaires, ou la raison de leur absence : dite une seule fois quand c'est celle du total. */
function partnersNodes(
  partners: RankedList | Absent,
  total: Measure | Absent,
  flow: Flow,
): HTMLElement[] {
  if (!isAbsent(partners))
    return [
      el("p", partnersLine(partners, flow), { "data-recap-line": "partners" }),
    ];
  const sameReason = isAbsent(total) && total.reason === partners.reason;
  return sameReason ? [] : [absentLine(partners, "partners")];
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
  total: Measure | Absent,
  partners: RankedList | Absent,
  recap: HTMLElement,
): HTMLElement {
  const published = [
    ...(isAbsent(total) ? [] : [{ who: "du total", fact: total }]),
    ...(isAbsent(partners) ? [] : [{ who: "des partenaires", fact: partners }]),
  ];
  const [first] = published;
  const text =
    first === undefined
      ? ""
      : `Source : ${sourceShortName(first.fact.sourceId)}, ${first.fact.refYear}. Fiabilité ${published.map(({ who, fact }) => `${who} : ${reliabilityText(fact.confidence)}`).join(" ; ")}. `;
  const more = el("button", "Voir les détails", {
    type: "button",
    class: "recap-more",
  });
  more.addEventListener("click", () => revealDetails(recap));
  const node = el("p", text, {
    class: "recap-source",
    "data-recap-line": "source",
  });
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
      amountNode(total, flow),
      ...partnersNodes(partners, total, flow),
      el("p", arrowsLine(model), { "data-recap-line": "arrows" }),
      ...warnings,
      sourceLine(total, partners, element),
    ];
    element.replaceChildren(...lines);
  }

  return { element, update };
}
