// The decision for one country: can it get a fiche under today's rules? The rules are the ones
// of the build: GDP and population from the World Bank, goods trade from UN Comtrade, a regime
// class from V-Dem, all at most 3 years old. Pure: the evidence is gathered elsewhere.
import type { Reporters } from "../fetch/comtrade-reporters.ts";
import { tradeReason, vdemReason, worldBankReason } from "./reasons.ts";
import type { EligibilityFile, PartialEntry, WithheldEntry } from "./schema.ts";

export type Evidence = {
  checkedAt: string;
  /** Oldest year a fact may have to be shown. */
  oldestYear: number;
  /** The years asked to Comtrade, to say so when a country has no figure at all. */
  tradeSearch: { from: number; to: number };
  reporters: Reporters;
  /** Latest year with both goods totals (exports and imports), per country. */
  tradeLastYear: ReadonlyMap<string, number>;
  /** Latest year with a value, per country. */
  gdpYear: ReadonlyMap<string, number>;
  populationYear: ReadonlyMap<string, number>;
  /** Latest year with the three sector shares, per country. */
  sectorsYear: ReadonlyMap<string, number>;
  /** The countries V-Dem classes, and the report they come from. */
  vdem: { iso3s: ReadonlySet<string>; year: number; url: string };
};

export type Verdict =
  | { status: "eligible"; partial?: PartialEntry }
  | { status: "withheld"; entry: WithheldEntry };

/** The first failing rule wins: World Bank, then V-Dem, then trade. */
export function decide(iso3: string, e: Evidence): Verdict {
  const withheld = (reason: Omit<WithheldEntry, "checkedAt">): Verdict => ({
    status: "withheld",
    entry: { ...reason, checkedAt: e.checkedAt },
  });
  const recent = (year: number | undefined): boolean =>
    year !== undefined && year >= e.oldestYear;

  const wb = {
    gdpYear: e.gdpYear.get(iso3),
    populationYear: e.populationYear.get(iso3),
    searchedFrom: e.tradeSearch.from,
  };
  if (!recent(wb.gdpYear) || !recent(wb.populationYear))
    return withheld(worldBankReason(iso3, e.oldestYear, wb));
  if (!e.vdem.iso3s.has(iso3)) return withheld(vdemReason(e.vdem));
  const lastYear = e.tradeLastYear.get(iso3);
  if (!recent(lastYear))
    return withheld(
      tradeReason({
        oldestYear: e.oldestYear,
        searched: e.tradeSearch,
        reporterCode: e.reporters[iso3]?.code,
        lastYear,
      }),
    );
  const sectorsYear = e.sectorsYear.get(iso3);
  if (recent(sectorsYear)) return { status: "eligible" };
  return {
    status: "eligible",
    partial: { reason: "sectors-too-old", lastYear: sectorsYear ?? null },
  };
}

/** The verdicts of every country, as the file: sorted by ISO3, so the same evidence gives the same bytes. */
export function decideAll(
  countries: readonly string[],
  e: Evidence,
): EligibilityFile {
  const file: EligibilityFile = {
    checkedAt: e.checkedAt,
    oldestYear: e.oldestYear,
    eligible: [],
    partial: {},
    withheld: {},
  };
  for (const iso3 of [...countries].sort()) {
    const verdict = decide(iso3, e);
    if (verdict.status === "withheld") file.withheld[iso3] = verdict.entry;
    else {
      file.eligible.push(iso3);
      if (verdict.partial) file.partial[iso3] = verdict.partial;
    }
  }
  return file;
}
