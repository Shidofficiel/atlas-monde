import { el } from "../dom.ts";
import type { Flow } from "../flows/model.ts";
import {
  type Absent,
  type CountryProfile,
  isAbsent,
  type RankedList,
} from "../schema/profile.ts";
import { absentSentence } from "../text/absent.ts";
import { formatApproxMeasure, formatPercent } from "../text/format.ts";
import { productName, specialtySentence } from "../text/plain.ts";
import {
  aroundProducts,
  PRODUCTS,
  shareOfTotalText,
} from "../text/trade-words.ts";
import { createTerm } from "../ui/term.ts";
import type { Fact } from "./fact.ts";
import { renderLeaders } from "./leaders.ts";
import { renderSourcesNote } from "./sources-note.ts";

const PARTNERS_SHOWN = 3;
/** Part (en %) des postes écartés du classement à partir de laquelle la vue courte le signale. */
const EXCLUDED_WARNING_PCT = 5;
/** À partir de là, ce n'est plus « une partie » mais « une grande partie ». */
const EXCLUDED_LARGE_PCT = 25;

const FLOW_TEXT = {
  sells: {
    topLabel: "Ce qu'il vend le plus",
    partnersLabel: `Ses premiers clients (part ${shareOfTotalText("sells")})`,
  },
  buys: {
    topLabel: "Ce qu'il achète le plus",
    partnersLabel: `Ses premiers fournisseurs (part ${shareOfTotalText("buys")})`,
  },
} as const;

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Un chiffre dont les sources se contredisent reste signalé, même dans la vue courte. */
export function isDoubtful(fact: Fact | Absent): boolean {
  if (isAbsent(fact)) return false;
  if (fact.confidence === "faible") return true;
  return fact.kind === "measure" && fact.crossCheck?.status === "divergent";
}

export function flag(
  text: string,
  kind: "faible" | "hors-classement",
): HTMLElement {
  const node = el("p", undefined, { class: "flag", "data-flag": kind });
  node.append(el("span", "⚠ ", { "aria-hidden": "true" }), text);
  return node;
}

function unassignedShare(list: RankedList): number {
  return (list.excluded ?? []).reduce((sum, area) => sum + area.sharePct, 0);
}

function unassignedMessage(share: number, ofTotal: string): string {
  const size = share >= EXCLUDED_LARGE_PCT ? "Une grande partie" : "Une partie";
  return `${size} ${ofTotal} n'est pas rattachée à un pays. Voir les détails.`;
}

function flagsFor(fact: Fact, ofTotal?: string): HTMLElement[] {
  const flags: HTMLElement[] = [];
  if (isDoubtful(fact)) {
    flags.push(
      flag(
        "Sources en désaccord : ce chiffre est à prendre avec prudence (voir les détails).",
        "faible",
      ),
    );
  }
  if (fact.kind === "ranked" && ofTotal !== undefined) {
    const share = unassignedShare(fact);
    if (share >= EXCLUDED_WARNING_PCT) {
      flags.push(flag(unassignedMessage(share, ofTotal), "hors-classement"));
    }
  }
  return flags;
}

/** Une tuile : un titre, des chiffres, et le lien vers le fait sourcé qui les fonde. */
function figure(
  name: string,
  factId: string,
  label: string,
  body: Node[],
  flags: HTMLElement[],
): HTMLElement {
  const tile = el("li", undefined, {
    class: "figure",
    "data-figure": name,
    "data-fact-ref": factId,
  });
  tile.append(el("span", label, { class: "figure-label" }), ...body, ...flags);
  return tile;
}

/** Une tuile sans chiffre : la raison, et le lien vers le fait sourcé qui la détaille. */
function absentFigure(
  name: string,
  factId: string,
  label: string,
  fact: Absent,
): HTMLElement {
  const sentence = el("span", absentSentence(fact), {
    class: "figure-detail",
    "data-absent": "",
  });
  return figure(name, factId, label, [sentence], []);
}

function topProductFigure(
  flow: Flow,
  list: RankedList | Absent,
  factId: string,
): HTMLElement {
  const text = FLOW_TEXT[flow];
  if (isAbsent(list))
    return absentFigure(`${flow}-top`, factId, text.topLabel, list);
  const [first] = list.items;
  if (first === undefined) throw new Error(`${factId} : liste vide`);
  const { before, after } = aroundProducts(flow);
  const share = el("span", `${formatPercent(first.sharePct)} ${before}`, {
    class: "figure-detail",
  });
  share.append(createTerm("biens", { label: PRODUCTS }), after);
  return figure(
    `${flow}-top`,
    factId,
    text.topLabel,
    [
      el("strong", capitalized(productName(first)), { class: "figure-value" }),
      share,
    ],
    flagsFor(list),
  );
}

function partnersFigure(
  flow: Flow,
  list: RankedList | Absent,
  factId: string,
): HTMLElement {
  const text = FLOW_TEXT[flow];
  if (isAbsent(list))
    return absentFigure(`${flow}-partners`, factId, text.partnersLabel, list);
  const partners = el("ol", undefined, { class: "figure-partners" });
  for (const partner of list.items.slice(0, PARTNERS_SHOWN)) {
    const line = el("li");
    line.append(
      el("span", partner.labelFr),
      " ",
      el("span", formatPercent(partner.sharePct)),
    );
    partners.append(line);
  }
  return figure(
    `${flow}-partners`,
    factId,
    text.partnersLabel,
    [partners],
    flagsFor(list, shareOfTotalText(flow)),
  );
}

function sizeFigures(economy: CountryProfile["economy"]): HTMLElement {
  const { gdp, population } = economy;
  const row = (
    name: string,
    factId: string,
    label: (string | Node)[],
    value: string,
    fact: Fact,
  ) => {
    const item = el("div", undefined, {
      class: "size",
      "data-size": name,
      "data-fact-ref": factId,
    });
    const term = el("dt");
    term.append(...label);
    const description = el("dd", value);
    description.append(...flagsFor(fact));
    item.append(term, description);
    return item;
  };
  const list = el("dl", undefined, { class: "sizes" });
  list.append(
    row(
      "gdp",
      "economy.gdp",
      ["Taille de l'économie (", createTerm("pib"), ")"],
      `${formatApproxMeasure(gdp.value, gdp.unit)} par an (${gdp.refYear})`,
      gdp,
    ),
    row(
      "population",
      "economy.population",
      ["Population"],
      `${formatApproxMeasure(population.value, population.unit)} (${population.refYear})`,
      population,
    ),
  );
  return list;
}

/** La vue courte : les chiffres clés d'abord, puis deux phrases simples, le pouvoir, les sources. */
export function renderHeadline(profile: CountryProfile): HTMLElement {
  const { economy } = profile;
  const figures = el("ul", undefined, { class: "figures" });
  figures.append(
    topProductFigure("sells", economy.topExports, "economy.topExports"),
    topProductFigure("buys", economy.topImports, "economy.topImports"),
    partnersFigure("sells", economy.exportPartners, "economy.exportPartners"),
    partnersFigure("buys", economy.importPartners, "economy.importPartners"),
  );
  const section = el("section", undefined, {
    class: "headline",
    "data-short": "",
  });
  const specialty = specialtySentence(profile);
  section.append(
    figures,
    ...(specialty === null
      ? []
      : [el("p", specialty, { "data-sentence": "specialty" })]),
    sizeFigures(economy),
    renderLeaders(profile.politics),
    renderSourcesNote(profile),
  );
  return section;
}
