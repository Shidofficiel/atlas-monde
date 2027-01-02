// The economy figures of one profile: GDP, population, goods exports and imports (each
// compared with a second source) and the three sector shares.
import type { CrossCheck, Measure } from "../../src/schema/profile.ts";
import { latestNonNull, type Observation } from "../fetch/common.ts";
import { alignImf } from "../fetch/imf.ts";
import type { WbKey, WbSnapshot } from "../fetch/worldbank.ts";
import { compareSources } from "./cross-check.ts";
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
): Measure {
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
  return withConfidence(
    base,
    compareSources(
      wb.iso3,
      key,
      { sourceId: base.sourceId, queryUrl: base.queryUrl, value: latest.value },
      secondary,
      latest.year,
      notes,
    ),
  );
}

/** Goods exports or imports: Comtrade, checked against the World Bank for the same year. */
function tradeMeasure(
  raw: RawCountry,
  flow: "X" | "M",
  key: "exportsGoods" | "importsGoods",
  minYear: number,
  maxYear: number,
): Measure {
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
  };
  const other = worldBankAtYear(wb, key, comtrade.refYear);
  if (!other) return withConfidence(base);
  const secondary = { sourceId: "worldbank", ...other };
  return withConfidence(
    base,
    compareSources(
      iso3,
      key,
      {
        sourceId: base.sourceId,
        queryUrl: base.queryUrl,
        value: total.totalUsd,
      },
      secondary,
      comtrade.refYear,
      notes,
    ),
  );
}

export function buildMeasures(
  raw: RawCountry,
  minYear: number,
  maxYear: number,
) {
  return {
    gdp: worldBankMeasure(raw, "gdp", minYear, maxYear),
    population: worldBankMeasure(raw, "population", minYear, maxYear),
    exportsGoods: tradeMeasure(raw, "X", "exportsGoods", minYear, maxYear),
    importsGoods: tradeMeasure(raw, "M", "importsGoods", minYear, maxYear),
  };
}

const SECTOR_KEYS = ["agriShare", "industryShare", "servicesShare"] as const;

/** Newest year within the window for which the three sector shares are all known. */
function latestCommonSectorYear(
  wb: WbSnapshot,
  minYear: number,
  maxYear: number,
): number {
  const yearsWithData = SECTOR_KEYS.map((key) => {
    const indicator = wb.indicators[key];
    if (!indicator)
      throw new BuildError(`${wb.iso3} ${key} : indicateur absent`);
    return new Set(
      indicator.observations.filter((o) => o.value !== null).map((o) => o.year),
    );
  });
  const [first = new Set<number>()] = yearsWithData;
  const common = [...first]
    .filter(
      (year) =>
        yearsWithData.every((years) => years.has(year)) &&
        year >= minYear &&
        year <= maxYear,
    )
    .sort((a, b) => b - a)[0];
  if (common === undefined)
    throw new BuildError(
      `${wb.iso3} : aucune année commune des parts sectorielles entre ${minYear} et ${maxYear}`,
    );
  return common;
}

/** The three shares describe the same year and have a single source: confidence "moyenne". */
export function buildSectorShares(
  raw: RawCountry,
  minYear: number,
  maxYear: number,
) {
  const wb = raw.worldbank;
  const year = latestCommonSectorYear(wb, minYear, maxYear);
  const share = (key: (typeof SECTOR_KEYS)[number]): Measure => {
    const indicator = wb.indicators[key];
    const found = worldBankAtYear(wb, key, year);
    if (!indicator || !found)
      throw new BuildError(`${wb.iso3} ${key} : donnée absente`);
    return {
      kind: "measure",
      sourceId: "worldbank",
      queryUrl: found.queryUrl,
      humanUrl: worldBankPageUrl(indicator.indicatorId),
      refYear: year,
      retrievedAt: wb.retrievedAt,
      confidence: "moyenne",
      value: found.value,
      unit: "%",
    };
  };
  return {
    agri: share("agriShare"),
    industry: share("industryShare"),
    services: share("servicesShare"),
  };
}
