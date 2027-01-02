// The three sector shares of the economy (agriculture, industry, services) of one profile.
import type {
  Absent,
  Measure,
  SectorShares,
} from "../../src/schema/profile.ts";
import type { WbSnapshot } from "../fetch/worldbank.ts";
import { sectorsTooOldFact } from "./absent.ts";
import { BuildError, type RawCountry, worldBankPageUrl } from "./shared.ts";

const SECTOR_KEYS = ["agriShare", "industryShare", "servicesShare"] as const;

const valueAtYear = (
  wb: WbSnapshot,
  key: (typeof SECTOR_KEYS)[number],
  year: number,
): number | undefined =>
  wb.indicators[key]?.observations.find((o) => o.year === year)?.value ??
  undefined;

/** Newest year up to `maxYear` for which the three sector shares are all known. */
function latestCommonSectorYear(
  wb: WbSnapshot,
  maxYear: number,
): number | undefined {
  const yearsWithData = SECTOR_KEYS.map((key) => {
    const indicator = wb.indicators[key];
    if (!indicator)
      throw new BuildError(`${wb.iso3} ${key} : indicateur absent`);
    return new Set(
      indicator.observations.filter((o) => o.value !== null).map((o) => o.year),
    );
  });
  const [first = new Set<number>()] = yearsWithData;
  return [...first]
    .filter(
      (year) =>
        year <= maxYear && yearsWithData.every((years) => years.has(year)),
    )
    .sort((a, b) => b - a)[0];
}

/**
 * The three shares describe the same year and have a single source: confidence "moyenne".
 * Without a common year inside the freshness window the whole group is an absent fact that
 * names the last year the World Bank did publish.
 */
export function buildSectorShares(
  raw: RawCountry,
  minYear: number,
  maxYear: number,
): SectorShares | Absent {
  const wb = raw.worldbank;
  const year = latestCommonSectorYear(wb, maxYear);
  const agri = wb.indicators.agriShare;
  if (!agri) throw new BuildError(`${wb.iso3} agriShare : indicateur absent`);
  if (year === undefined || year < minYear)
    return sectorsTooOldFact(
      {
        sourceId: "worldbank",
        queryUrl: agri.queryUrl,
        humanUrl: worldBankPageUrl(agri.indicatorId),
        retrievedAt: wb.retrievedAt,
      },
      year,
    );
  const share = (key: (typeof SECTOR_KEYS)[number]): Measure => {
    const indicator = wb.indicators[key];
    const value = valueAtYear(wb, key, year);
    if (!indicator || value === undefined)
      throw new BuildError(`${wb.iso3} ${key} : donnée absente`);
    return {
      kind: "measure",
      sourceId: "worldbank",
      queryUrl: indicator.queryUrl,
      humanUrl: worldBankPageUrl(indicator.indicatorId),
      refYear: year,
      retrievedAt: wb.retrievedAt,
      confidence: "moyenne",
      value,
      unit: "%",
    };
  };
  return {
    agri: share("agriShare"),
    industry: share("industryShare"),
    services: share("servicesShare"),
  };
}
