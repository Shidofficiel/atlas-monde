// The economy figures of one profile: GDP, population, goods exports and imports, each
// compared with a second source. A trade total whose sources contradict each other by more
// than 50 %, with no human sign-off, becomes an absent fact for that country only.
import type { Absent, CrossCheck, Measure } from "../../src/schema/profile.ts";
import { latestNonNull, type Observation } from "../fetch/common.ts";
import { alignImf } from "../fetch/imf.ts";
import type { WbKey, WbSnapshot } from "../fetch/worldbank.ts";
import { type AbsenceSource, withheldFact } from "./absent.ts";
import { compareSources, isWithheld, type Withheld } from "./cross-check.ts";
import {
  BuildError,
  comtradePageUrl,
  type RawCountry,
  worldBankPageUrl,
} from "./shared.ts";

const UNIT = { gdp: "USD", population: "personnes" } as const;

type MeasureBase = Omit<Measure, "confidence" | "crossCheck">;

/** "élevée" when two sources agree, "faible" when they diverge, "moyenne" with only one. */
function withConfidence(base: MeasureBase, check?: CrossCheck): Measure {
  if (!check) return { ...base, confidence: "moyenne" };
  return {
    ...base,
    confidence: check.status === "ok" ? "élevée" : "faible",
    crossCheck: check,
  };
}

function latestWorldBank(
  wb: WbSnapshot,
  key: WbKey,
  minYear: number,
  maxYear: number,
) {
  const indicator = wb.indicators[key];
  const latest = indicator && latestNonNull(indicator.observations);
  if (!indicator || !latest || latest.year < minYear || latest.year > maxYear) {
    throw new BuildError(
      `${wb.iso3} ${key} : aucune donnée Banque mondiale entre ${minYear} et ${maxYear}`,
    );
  }
  return {
    ...latest,
    queryUrl: indicator.queryUrl,
    indicatorId: indicator.indicatorId,
  };
}

const worldBankAtYear = (
  wb: WbSnapshot,
  key: WbKey,
  year: number,
): { value: number; queryUrl: string } | undefined => {
  const indicator = wb.indicators[key];
  const found = indicator?.observations.find(
    (o: Observation) => o.year === year,
  );
  return indicator && found && found.value !== null
    ? { value: found.value, queryUrl: indicator.queryUrl }
    : undefined;
};

/** GDP or population: World Bank, checked against the IMF for the same year. */
function worldBankMeasure(
  raw: RawCountry,
  key: "gdp" | "population",
  minYear: number,
  maxYear: number,
): Measure | Withheld {
  const { worldbank: wb, imf, notes } = raw;
  const latest = latestWorldBank(wb, key, minYear, maxYear);
  const base: MeasureBase = {
    kind: "measure",
    sourceId: "worldbank",
    queryUrl: latest.queryUrl,
    humanUrl: worldBankPageUrl(latest.indicatorId),
    refYear: latest.year,
    retrievedAt: wb.retrievedAt,
    value: latest.value,
    unit: UNIT[key],
  };
  const imfIndicator = imf.indicators[key];
  const imfValue = alignImf(imf, key, latest.year);
  if (!imfValue || !imfIndicator) return withConfidence(base);
  const secondary = {
    sourceId: "imf",
    queryUrl: imfIndicator.queryUrl,
    value: imfValue.value,
  };
  const check = compareSources(
    wb.iso3,
    key,
    { sourceId: base.sourceId, queryUrl: base.queryUrl, value: latest.value },
    secondary,
    latest.year,
    notes,
  );
  return isWithheld(check) ? check : withConfidence(base, check);
}

/** A fiche without GDP or population is not worth publishing: a withheld one stops the build. */
function required(result: Measure | Withheld): Measure {
  if (!isWithheld(result)) return result;
  throw new BuildError(
    `${result.noteKey} : écart de ${result.deltaPct} % en ${result.refYear} (plus de 50 %) à valider, la fiche ne peut pas se passer de ce chiffre : ajouter { "refYear", "deltaPct", "reviewedAt" } dans « acknowledged » de data/editorial-notes.json après relecture`,
  );
}

/** A trade total, or the absent fact that stands in for it with what was measured. */
type TradeTotal = { fact: Measure | Absent; withheld?: Withheld };

/** Goods exports or imports: Comtrade, checked against the World Bank for the same year. */
function tradeMeasure(
  raw: RawCountry,
  flow: "X" | "M",
  key: "exportsGoods" | "importsGoods",
  minYear: number,
  maxYear: number,
): TradeTotal {
  const { worldbank: wb, comtrade, notes } = raw;
  const iso3 = wb.iso3;
  const total = flow === "X" ? comtrade.exports : comtrade.imports;
  if (comtrade.refYear < minYear || comtrade.refYear > maxYear)
    throw new BuildError(
      `${iso3} ${key} : aucune donnée Comtrade entre ${minYear} et ${maxYear} (année ${comtrade.refYear})`,
    );
  const base: MeasureBase = {
    kind: "measure",
    sourceId: "comtrade",
    queryUrl: total.totalQueryUrl,
    humanUrl: comtradePageUrl(
      comtrade.reporterCode,
      comtrade.refYear,
      flow,
      "TOTAL",
      "0",
    ),
    refYear: comtrade.refYear,
    retrievedAt: comtrade.retrievedAt,
    value: total.totalUsd,
    unit: "USD",
    ...(comtrade.reporterNote === undefined
      ? {}
      : { reporterNote: comtrade.reporterNote }),
  };
  const other = worldBankAtYear(wb, key, comtrade.refYear);
  if (!other) return { fact: withConfidence(base) };
  const check = compareSources(
    iso3,
    key,
    {
      sourceId: base.sourceId,
      queryUrl: base.queryUrl,
      value: total.totalUsd,
    },
    { sourceId: "worldbank", ...other },
    comtrade.refYear,
    notes,
  );
  if (!isWithheld(check)) return { fact: withConfidence(base, check) };
  const source: AbsenceSource = {
    sourceId: base.sourceId,
    queryUrl: base.queryUrl,
    humanUrl: base.humanUrl,
    retrievedAt: base.retrievedAt,
  };
  return { fact: withheldFact(check, source), withheld: check };
}

/** The four figures, and the values that were measured but not published. */
export function buildMeasures(
  raw: RawCountry,
  minYear: number,
  maxYear: number,
) {
  const exportsGoods = tradeMeasure(raw, "X", "exportsGoods", minYear, maxYear);
  const importsGoods = tradeMeasure(raw, "M", "importsGoods", minYear, maxYear);
  return {
    facts: {
      gdp: required(worldBankMeasure(raw, "gdp", minYear, maxYear)),
      population: required(
        worldBankMeasure(raw, "population", minYear, maxYear),
      ),
      exportsGoods: exportsGoods.fact,
      importsGoods: importsGoods.fact,
    },
    withheld: [exportsGoods.withheld, importsGoods.withheld].filter(
      (w) => w !== undefined,
    ),
  };
}
