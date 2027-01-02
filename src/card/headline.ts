import { el } from "../dom.ts";
import type { Flow } from "../flows/model.ts";
import type { CountryProfile, RankedList } from "../schema/profile.ts";
import { formatApproxMeasure, formatPercent } from "../text/format.ts";
import { productName, specialtySentence } from "../text/plain.ts";
import { createTerm } from "../ui/term.ts";
import { type Fact, sourceName } from "./fact.ts";
import { renderLeaders } from "./leaders.ts";

const PARTNERS_SHOWN = 3;
/** Part (en %) des postes écartés du classement à partir de laquelle la vue courte le signale. */
const EXCLUDED_WARNING_PCT = 5;
/** À partir de là, ce n'est plus « une partie » mais « une grande partie ». */
const EXCLUDED_LARGE_PCT = 25;

const FLOW_TEXT = {
  sells: {
    topLabel: "Ce qu'il vend le plus",
    partnersLabel: "Ses premiers clients (part de ses ventes de biens)",
    shareOf: "de ses ventes de ",
    ofTotal: "de ses ventes de biens",
  },
  buys: {
    topLabel: "Ce qu'il achète le plus",
    partnersLabel: "Ses premiers fournisseurs (part de ses achats de biens)",
    shareOf: "de ses achats de ",
    ofTotal: "de ses achats de biens",
  },
} as const;

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Un chiffre dont les sources se contredisent reste signalé, même dans la vue courte. */
function isDoubtful(fact: Fact): boolean {
  if (fact.confidence === "faible") return true;
  return fact.kind === "measure" && fact.crossCheck?.status === "divergent";
}

function flag(text: string, kind: "faible" | "hors-classement"): HTMLElement {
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

function topProductFigure(
  flow: Flow,
  list: RankedList,
  factId: string,
): HTMLElement {
  const text = FLOW_TEXT[flow];
  const [first] = list.items;
  if (first === undefined) throw new Error(`${factId} : liste vide`);
  const share = el("span", `${formatPercent(first.sharePct)} ${text.shareOf}`, {
    class: "figure-detail",
  });
  share.append(createTerm("biens"));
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
  list: RankedList,
  factId: string,
): HTMLElement {
  const text = FLOW_TEXT[flow];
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
    flagsFor(list, text.ofTotal),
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

function yearsText(years: number[]): string {
  const first = Math.min(...years);
  const last = Math.max(...years);
  return first === last ? `${first}` : `${first} à ${last}`;
}

/** D'où viennent les chiffres de la vue courte, sans avoir à ouvrir les détails. */
function sourcesLine(profile: CountryProfile): HTMLElement {
  const { economy, politics } = profile;
  const shown: Fact[] = [
    economy.gdp,
    economy.population,
    economy.topExports,
    economy.topImports,
    economy.exportPartners,
    economy.importPartners,
    ...Object.values(politics),
  ];
  const publishers = [...new Set(shown.map((f) => sourceName(f.sourceId)))];
  const years = yearsText(shown.map((f) => f.refYear));
  return el(
    "p",
    `Sources : ${publishers.join(", ")}. Années : ${years}. La phrase est écrite automatiquement à partir de ces données. Chaque chiffre est détaillé plus bas.`,
    { class: "sources-line", "data-sources-line": "" },
  );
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
  section.append(
    figures,
    el("p", specialtySentence(profile), { "data-sentence": "specialty" }),
    sizeFigures(economy),
    renderLeaders(profile.politics),
    sourcesLine(profile),
  );
  return section;
}
