// World Bank bulk reads: one call gives every country, so the whole check costs 5 calls.
import { z } from "zod";
import { type FetchFn, fetchJson } from "../fetch/common.ts";

const BASE = "https://api.worldbank.org/v2/country/all/indicator";
/** Room for every country and territory (about 266) times the years asked. `mrnev=1` is not used: it returns several years when the page is large. */
const PER_PAGE = 3000;

const SECTOR_INDICATORS = [
  "NV.AGR.TOTL.ZS",
  "NV.IND.TOTL.ZS",
  "NV.SRV.TOTL.ZS",
] as const;

const row = z.looseObject({
  countryiso3code: z.string(),
  date: z.string().regex(/^\d{4}$/),
  value: z.number().finite().nullable(),
});
const okResponse = z.tuple([
  z.looseObject({ pages: z.number() }),
  z.array(row),
]);

/** The rows of one call. The API answers HTTP 200 with a message when it fails. */
async function rowsOf(
  fetchFn: FetchFn,
  indicatorId: string,
  query: string,
): Promise<z.infer<typeof row>[]> {
  const url = `${BASE}/${indicatorId}?format=json&${query}&per_page=${PER_PAGE}`;
  const parsed = okResponse.safeParse(await fetchJson(fetchFn, url));
  if (!parsed.success)
    throw new Error(`Banque mondiale : réponse inattendue pour ${url}`);
  const [meta, rows] = parsed.data;
  if (meta.pages > 1)
    throw new Error(
      `Banque mondiale : réponse en plusieurs pages pour ${url} (des pays manqueraient)`,
    );
  return rows;
}

export type YearRange = { from: number; to: number };

/** Years with a value in the range, per country. Aggregates come along: ignore them. */
async function yearsWithValue(
  fetchFn: FetchFn,
  indicatorId: string,
  range: YearRange,
): Promise<Map<string, Set<number>>> {
  const years = new Map<string, Set<number>>();
  for (const r of await rowsOf(
    fetchFn,
    indicatorId,
    `date=${range.from}:${range.to}`,
  )) {
    if (r.value === null) continue;
    const seen = years.get(r.countryiso3code) ?? new Set<number>();
    years.set(r.countryiso3code, seen.add(Number(r.date)));
  }
  return years;
}

/** Year of the latest value in the range, per country (none: the country is not in the map). */
export async function latestValueYears(
  fetchFn: FetchFn,
  indicatorId: string,
  range: YearRange,
): Promise<Map<string, number>> {
  const latest = new Map<string, number>();
  for (const [iso3, years] of await yearsWithValue(fetchFn, indicatorId, range))
    latest.set(iso3, Math.max(...years));
  return latest;
}

/** Latest year in the range for which the three sector shares all have a value, per country. */
export async function commonSectorYears(
  fetchFn: FetchFn,
  range: YearRange,
): Promise<Map<string, number>> {
  const perIndicator: Map<string, Set<number>>[] = [];
  for (const indicatorId of SECTOR_INDICATORS)
    perIndicator.push(await yearsWithValue(fetchFn, indicatorId, range));
  const [agri = new Map<string, Set<number>>()] = perIndicator;
  const common = new Map<string, number>();
  for (const [iso3, years] of agri) {
    const shared = [...years].filter((year) =>
      perIndicator.every((byCountry) => byCountry.get(iso3)?.has(year)),
    );
    if (shared.length > 0) common.set(iso3, Math.max(...shared));
  }
  return common;
}
