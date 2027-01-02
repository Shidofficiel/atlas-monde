import { daysSince } from "../dates.ts";
import { el } from "../dom.ts";
import {
  type Absent,
  type Classification,
  type CrossCheck,
  type ExcludedArea,
  isAbsent,
  type Label,
  type Measure,
  type RankedList,
} from "../schema/profile.ts";
import { reporterNoteText } from "../text/absent.ts";
import {
  formatDateFr,
  formatExact,
  formatMeasure,
  formatPercent,
  formatUsd,
} from "../text/format.ts";
import { reliabilityText } from "../text/plain.ts";
import { createTerm } from "../ui/term.ts";
import { renderAbsentFact } from "./absent.ts";
import { regimeNode, sourceAreaLabel, withTerms } from "./inline-terms.ts";
import { sourceName } from "./source-name.ts";

const STALE_FACT_DAYS = 180;

export type Fact = Measure | RankedList | Label | Classification;
export type FactOptions = {
  /** Chemin stable du fait dans la fiche (ex. `economy.gdp`). */
  id: string;
  /** Texte et termes, pour qu'un mot difficile du libellé s'explique. */
  label: readonly (string | Node)[];
  today: Date;
  /** Affiche le chapitre du Système harmonisé à côté de chaque produit. */
  showProductCodes?: boolean;
};

function crossCheckNode(check: CrossCheck, unit: Measure["unit"]): HTMLElement {
  const other = sourceName(check.sourceId);
  const agrees = check.status === "ok";
  const node = el("span", undefined, {
    "data-crosscheck": "",
    "data-status": check.status,
    class: agrees ? "crosscheck" : "crosscheck crosscheck-divergent",
  });
  node.append(
    createTerm("recoupement", {
      label: agrees ? `Recoupé avec ${other}` : `Écart avec ${other}`,
    }),
    el(
      "span",
      ` : ${formatMeasure(check.value, unit)} selon ${other} (${check.refYear}), écart de ${formatPercent(check.deltaPct)}, accepté jusqu'à ${formatPercent(check.tolerancePct)}.`,
      { "data-crosscheck-detail": "" },
    ),
  );
  return node;
}

/** Postes de la source écartés du classement : leur part reste affichée, jamais masquée. */
function excludedNode(areas: ExcludedArea[]): HTMLElement {
  const node = el("p", "Hors classement : ", {
    class: "excluded",
    "data-excluded": "",
  });
  areas.forEach((area, index) => {
    if (index > 0) node.append(" ");
    node.append(
      ...sourceAreaLabel(area.label),
      ` (${formatPercent(area.sharePct)}, ${formatUsd(area.valueUsd)}).`,
      ...(area.note ? [" ", ...withTerms(area.note)] : []),
    );
  });
  return node;
}

function rankedItems(list: RankedList, showProductCodes: boolean): HTMLElement {
  const node = el("ol", undefined, { "data-value": "" });
  for (const item of list.items) {
    const line = el("li", `${item.labelFr} `);
    if (showProductCodes) {
      line.append("(", createTerm("sh", { label: `SH ${item.code}` }), ") ");
    }
    line.append(
      `: ${formatPercent(item.sharePct)}, ${formatUsd(item.valueUsd)}`,
    );
    node.append(line);
  }
  return node;
}

function classificationValue(fact: Classification): HTMLElement {
  const node = el("span", undefined, { "data-value": "" });
  node.append(
    "Selon ",
    createTerm("vdem"),
    ` (${fact.refYear}) : `,
    regimeNode(fact),
    " (classification « Regimes of the World », traitée par Our World in Data, ",
    el("a", "définition", {
      href: fact.definitionUrl,
      rel: "noopener",
      "data-definition": "",
    }),
    ")",
  );
  return node;
}

function measureValue(fact: Measure): HTMLElement[] {
  return [
    el("span", formatMeasure(fact.value, fact.unit), { "data-value": "" }),
    el("span", ` (valeur exacte : ${formatExact(fact.value, fact.unit)})`, {
      class: "exact",
      "data-exact": "",
    }),
  ];
}

function valueNodes(fact: Fact, options: FactOptions): Node[] {
  switch (fact.kind) {
    case "measure":
      return measureValue(fact);
    case "label":
      return [el("span", fact.value, { "data-value": "" })];
    case "classification":
      return [classificationValue(fact)];
    case "ranked":
      return [rankedItems(fact, options.showProductCodes ?? false)];
  }
}

function reliabilityBadge(fact: Fact): HTMLElement {
  const badge = el("span", undefined, {
    "data-confidence": fact.confidence,
    class: `badge badge-${fact.confidence}`,
  });
  badge.append(
    createTerm("fiabilite"),
    ` : ${reliabilityText(fact.confidence)}`,
  );
  return badge;
}

/** Source, année, date de récupération, fiabilité, recoupement et ancienneté d'un fait. */
function provenanceNode(fact: Fact, today: Date): HTMLElement {
  const provenance = el("small", undefined, { class: "provenance" });
  provenance.append(
    "Source : ",
    el("a", sourceName(fact.sourceId), {
      href: fact.humanUrl,
      rel: "noopener",
      "data-source": fact.sourceId,
    }),
    " · année ",
    el("span", String(fact.refYear), { "data-ref-year": "" }),
    " · récupéré le ",
    el("span", formatDateFr(fact.retrievedAt), { "data-retrieved": "" }),
    " · ",
    reliabilityBadge(fact),
  );
  if (fact.kind === "measure" && fact.crossCheck) {
    provenance.append(" · ", crossCheckNode(fact.crossCheck, fact.unit));
  }
  if (daysSince(fact.retrievedAt, today) > STALE_FACT_DAYS) {
    provenance.append(
      " · ",
      el("span", "donnée ancienne", { class: "stale", "data-stale": "" }),
    );
  }
  return provenance;
}

/** Une note écrite à la main, telle quelle, avec ses mots difficiles expliqués. */
function noteNode(
  note: string,
  attributes: Record<string, string>,
): HTMLElement {
  const node = el("p", undefined, attributes);
  node.append("Note : ", ...withTerms(note));
  return node;
}

function noteNodes(fact: Fact): HTMLElement[] {
  const notes: HTMLElement[] = [];
  if ((fact.kind === "label" || fact.kind === "classification") && fact.note) {
    notes.push(
      noteNode(fact.note, { class: "fact-note", "data-fact-note": "" }),
    );
  }
  if (fact.kind === "measure" && fact.reporterNote) {
    notes.push(
      el("p", reporterNoteText(fact.reporterNote), {
        class: "reporter-note",
        "data-reporter-note": "",
      }),
    );
  }
  if (fact.kind === "measure" && fact.crossCheck?.note) {
    notes.push(
      noteNode(fact.crossCheck.note, {
        class: "crosscheck-note",
        "data-crosscheck-note": "",
      }),
    );
  }
  return notes;
}

/** Un fait affiché avec toute sa provenance : source, année, date de récupération, fiabilité. */
export function renderFact(
  fact: Fact | Absent,
  options: FactOptions,
): HTMLElement {
  if (isAbsent(fact)) return renderAbsentFact(fact, options);
  const root = el("div", undefined, {
    class: "fact",
    "data-fact": options.id,
  });
  const label = el("span", undefined, { class: "fact-label" });
  label.append(...options.label, " : ");
  root.append(label, ...valueNodes(fact, options));
  if (fact.kind === "ranked" && fact.excluded && fact.excluded.length > 0) {
    root.append(excludedNode(fact.excluded));
  }
  root.append(
    el("br"),
    provenanceNode(fact, options.today),
    ...noteNodes(fact),
  );
  return root;
}
