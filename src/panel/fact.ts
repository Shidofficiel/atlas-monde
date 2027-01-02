import sources from "../../data/sources.json" with { type: "json" };
import type {
  Classification,
  CrossCheck,
  ExcludedArea,
  Label,
  Measure,
  RankedList,
} from "../schema/profile.ts";
import {
  daysSince,
  formatDateFr,
  formatExact,
  formatMeasure,
  formatPercent,
  formatUsd,
} from "./format.ts";

export const STALE_FACT_DAYS = 180;

export type Fact = Measure | RankedList | Label | Classification;
export type FactOptions = {
  /** Chemin stable du fait dans la fiche (ex. `economy.gdp`). */
  id: string;
  label: string;
  today: Date;
  /** Préfixe de code affiché pour les listes (ex. `HS`). */
  codePrefix?: string;
};

export function sourceName(id: string): string {
  return sources.sources.find((s) => s.id === id)?.publisher ?? id;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  attrs: Record<string, string> = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function crossCheckNode(c: CrossCheck, unit: Measure["unit"]): HTMLElement {
  const other = sourceName(c.sourceId);
  const detail = `${other} (${c.refYear}) : ${formatMeasure(c.value, unit)}. Écart ${formatPercent(c.deltaPct)}, tolérance ${formatPercent(c.tolerancePct)}.`;
  const ok = c.status === "ok";
  const node = el(
    "span",
    ok ? `Recoupé avec ${other}` : `Écart avec ${other}`,
    {
      "data-crosscheck": "",
      "data-status": c.status,
      title: detail,
      tabindex: "0",
      class: ok ? "crosscheck" : "crosscheck crosscheck-divergent",
    },
  );
  return node;
}

/** Postes de la source écartés du classement : leur part reste affichée, jamais masquée. */
function excludedNode(areas: ExcludedArea[]): HTMLElement {
  const node = el("p", undefined, {
    class: "excluded",
    "data-excluded": "",
  });
  node.append(
    "Hors classement : ",
    areas
      .map((a) => {
        const note = a.note ? ` ${a.note}` : "";
        return `${a.label} (${formatPercent(a.sharePct)}, ${formatUsd(a.valueUsd)}).${note}`;
      })
      .join(" "),
  );
  return node;
}

function valueNode(fact: Fact, opts: FactOptions): HTMLElement {
  switch (fact.kind) {
    case "measure":
      return el("span", formatMeasure(fact.value, fact.unit), {
        "data-value": "",
        title: formatExact(fact.value, fact.unit),
      });
    case "label":
      return el("span", fact.value, { "data-value": "" });
    case "classification": {
      const node = el("span", undefined, { "data-value": "" });
      node.append(
        `Selon V-Dem (${fact.refYear}) : ${fact.labelFr} (classification « Regimes of the World », traitée par Our World in Data, `,
      );
      node.append(
        el("a", "définition", {
          href: fact.definitionUrl,
          rel: "noopener",
          "data-definition": "",
        }),
      );
      node.append(")");
      return node;
    }
    case "ranked": {
      const list = el("ol", undefined, { "data-value": "" });
      for (const item of fact.items) {
        const code = opts.codePrefix ? ` (${opts.codePrefix}${item.code})` : "";
        list.append(
          el(
            "li",
            `${item.labelFr}${code} : ${formatPercent(item.sharePct)}, ${formatUsd(item.valueUsd)}`,
          ),
        );
      }
      return list;
    }
  }
}

/** Un fait affiché avec toute sa provenance : source, année, date de récupération, confiance. */
export function renderFactValue(fact: Fact, opts: FactOptions): HTMLElement {
  const root = el("div", undefined, {
    class: "fact",
    "data-fact": opts.id,
  });
  const stale = daysSince(fact.retrievedAt, opts.today) > STALE_FACT_DAYS;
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
    el("span", `confiance ${fact.confidence}`, {
      "data-confidence": fact.confidence,
      class: `badge badge-${fact.confidence}`,
    }),
  );
  if (fact.kind === "measure" && fact.crossCheck) {
    provenance.append(" · ", crossCheckNode(fact.crossCheck, fact.unit));
  }
  if (stale) {
    provenance.append(
      " · ",
      el("span", "donnée ancienne", { class: "stale", "data-stale": "" }),
    );
  }
  root.append(el("span", `${opts.label} : `, { class: "fact-label" }));
  root.append(valueNode(fact, opts));
  if (fact.kind === "ranked" && fact.excluded && fact.excluded.length > 0) {
    root.append(excludedNode(fact.excluded));
  }
  root.append(el("br"), provenance);
  if ((fact.kind === "label" || fact.kind === "classification") && fact.note) {
    root.append(
      el("p", `Note : ${fact.note}`, {
        class: "fact-note",
        "data-fact-note": "",
      }),
    );
  }
  if (fact.kind === "measure" && fact.crossCheck?.note) {
    root.append(
      el("p", `Note : ${fact.crossCheck.note}`, {
        class: "crosscheck-note",
        "data-crosscheck-note": "",
      }),
    );
  }
  return root;
}
