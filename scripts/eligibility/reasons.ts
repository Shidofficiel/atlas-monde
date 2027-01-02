// The reasons a country gets no fiche: a fixed code, a plain-French sentence filled from the
// measured years (never a cause we did not check) and the query that proves it.

import { comtradeUrl } from "../fetch/comtrade-query.ts";
import { worldBankQueryUrl } from "../fetch/worldbank.ts";
import type { WithheldEntry } from "./schema.ts";

/** Where Comtrade lists its reporters: the page to read when a country has none. */
const REPORTERS_URL =
  "https://comtradeapi.un.org/files/v1/app/reference/Reporters.json";
export const GDP_INDICATOR = "NY.GDP.MKTP.CD";
export const POPULATION_INDICATOR = "SP.POP.TOTL";

type Reason = Omit<WithheldEntry, "checkedAt">;

/** The year is the oldest one we would accept, so an empty answer proves the rule. */
export type TradeFacts = {
  oldestYear: number;
  searched: { from: number; to: number };
  /** Comtrade code of the country, when Comtrade has a reporter for it. */
  reporterCode: number | undefined;
  /** Latest year with both totals, when one was found in the years searched. */
  lastYear: number | undefined;
};

export function tradeReason(t: TradeFacts): Reason {
  const base = { source: "UN Comtrade", yearChecked: t.oldestYear };
  if (t.reporterCode === undefined)
    return {
      ...base,
      reason: "trade-not-reported",
      sentence: "L'ONU (UN Comtrade) n'a pas de déclarant pour ce pays.",
      queryUrl: REPORTERS_URL,
    };
  const queryUrl = comtradeUrl({
    reporterCodes: [t.reporterCode],
    year: t.oldestYear,
    flows: ["X", "M"],
    kind: "total",
  });
  if (t.lastYear === t.oldestYear - 1)
    return {
      ...base,
      queryUrl,
      reason: "trade-too-old",
      sentence: `Derniers chiffres du commerce publiés par l'ONU (UN Comtrade) : ${t.lastYear}. Nous n'affichons que des chiffres de ${t.oldestYear} ou plus.`,
    };
  const period =
    t.lastYear === undefined
      ? `de ${t.searched.from} à ${t.searched.to}`
      : `après ${t.lastYear}`;
  return {
    ...base,
    queryUrl,
    reason: "trade-not-reported",
    sentence: `Pas de chiffres du commerce publiés par l'ONU (UN Comtrade) ${period}.`,
  };
}

/** The latest year of GDP and population found since `searchedFrom`, when the World Bank has one. */
export type WorldBankFacts = {
  gdpYear: number | undefined;
  populationYear: number | undefined;
  searchedFrom: number;
};

export function worldBankReason(
  iso3: string,
  oldestYear: number,
  w: WorldBankFacts,
): Reason {
  const recent = (year: number | undefined): boolean =>
    year !== undefined && year >= oldestYear;
  const describe = (name: string, year: number | undefined): string =>
    year === undefined
      ? `${name} (aucun depuis ${w.searchedFrom})`
      : `${name} (dernier : ${year})`;
  const missing = [
    ...(recent(w.gdpYear) ? [] : [describe("PIB", w.gdpYear)]),
    ...(recent(w.populationYear)
      ? []
      : [describe("population", w.populationYear)]),
  ];
  const sentence =
    w.gdpYear === undefined && w.populationYear === undefined
      ? `La Banque mondiale n'a publié aucun chiffre pour ce pays depuis ${w.searchedFrom}.`
      : `La Banque mondiale n'a pas de chiffres de ${oldestYear} ou plus pour ce pays : ${missing.join(", ")}.`;
  return {
    reason: "no-worldbank",
    source: "Banque mondiale",
    sentence,
    yearChecked: oldestYear,
    queryUrl: worldBankQueryUrl(
      iso3,
      recent(w.gdpYear) ? POPULATION_INDICATOR : GDP_INDICATOR,
    ),
  };
}

export function vdemReason(table: { year: number; url: string }): Reason {
  return {
    reason: "no-vdem",
    source: "V-Dem",
    sentence: `V-Dem ne classe pas ce pays dans son rapport sur ${table.year}.`,
    queryUrl: table.url,
    yearChecked: table.year,
  };
}
