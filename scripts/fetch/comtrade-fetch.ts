// Trade snapshots by batches. For the whole list of countries: one call per year gives every
// total; then 1 call per 2 countries for the products and 1 call per country for the partners
// (about 1.5 calls per country). Each snapshot is handed over as soon as it is complete, so a
// crash loses at most the country being built.
import {
  type ComtradeRow,
  type Flow,
  parsePartners,
  parseProducts,
  parseTotal,
  type References,
} from "./comtrade-parse.ts";
import {
  type ApiOptions,
  type ComtradeApi,
  comtradeApi,
  singleQueryUrl,
} from "./comtrade-query.ts";
import { type Reporter, reporterOf } from "./comtrade-reporters.ts";
import {
  type ComtradeSnapshot,
  comtradeSnapshot,
} from "./comtrade-snapshot.ts";

/** Oldest year accepted is the current year minus 3 (the validator's window). */
const MAX_LAG_YEARS = 3;
/** Reporters per totals call (2 rows each, far below the 500-row cut). */
const TOTALS_PER_CALL = 100;
/** Countries per products call (about 195 rows each for X and M together). */
const PRODUCTS_PER_CALL = 2;
const FLOWS: readonly Flow[] = ["X", "M"];

export type FetchOptions = ApiOptions & {
  refs: References;
  /** Today. The latest year tried is `now.year - 1`, the oldest `now.year - 3`. */
  now: Date;
};

type Country = { iso3: string } & Reporter;
type Totals = Country & { year: number; totalUsd: Record<Flow, number> };

const chunks = <T>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size),
  );

/** Latest year (now-1 down to now-3) with both totals, for each country: one call per year. */
async function findTotals(
  api: ComtradeApi,
  reporters: Country[],
  thisYear: number,
): Promise<Totals[]> {
  const found = new Map<string, Totals>();
  for (let year = thisYear - 1; year >= thisYear - MAX_LAG_YEARS; year--) {
    const pending = reporters.filter((r) => !found.has(r.iso3));
    for (const batch of chunks(pending, TOTALS_PER_CALL)) {
      const rows = await api.rows({
        reporterCodes: batch.map((r) => r.code),
        year,
        flows: FLOWS,
        kind: "total",
      });
      for (const r of batch) {
        const at = (flow: Flow) =>
          parseTotal(rows, { reporterCode: r.code, year, flow });
        const [X, M] = [at("X"), at("M")];
        if (X !== null && M !== null)
          found.set(r.iso3, { ...r, year, totalUsd: { X, M } });
      }
    }
  }
  const missing = reporters.filter((r) => !found.has(r.iso3));
  if (missing.length > 0) {
    throw new Error(
      `No Comtrade data for ${missing.map((r) => r.iso3).join(", ")} between ${thisYear - MAX_LAG_YEARS} and ${thisYear - 1}. ${WITHHELD_ADVICE}`,
    );
  }
  return reporters.flatMap((r) => found.get(r.iso3) ?? []);
}

/** The refresh stops at the first country it cannot build: this tells what to do about it. */
const WITHHELD_ADVICE =
  'Move the country to "withheld" in data/countries.json (see mise run eligibility), then run again with --resume.';

const ownRows = (rows: ComtradeRow[], code: number): ComtradeRow[] =>
  rows.filter((r) => r.reporterCode === code);

function buildSnapshot(
  c: Totals,
  rows: { products: ComtradeRow[]; partners: ComtradeRow[] },
  refs: References,
  now: Date,
): ComtradeSnapshot {
  const product = ownRows(rows.products, c.code);
  const partner = ownRows(rows.partners, c.code);
  const flowSnapshot = (flow: Flow) => {
    const totalUsd = c.totalUsd[flow];
    const query = { reporterCode: c.code, year: c.year, flow };
    return {
      totalUsd,
      totalQueryUrl: singleQueryUrl({ ...query, kind: "total" }),
      topProducts: {
        queryUrl: singleQueryUrl({ ...query, kind: "products" }),
        items: parseProducts(product, totalUsd, refs.chapters, flow),
      },
      topPartners: {
        queryUrl: singleQueryUrl({ ...query, kind: "partners" }),
        ...parsePartners(partner, totalUsd, refs, flow, c.iso3),
      },
    };
  };
  return comtradeSnapshot.parse({
    sourceId: "comtrade",
    iso3: c.iso3,
    reporterCode: c.code,
    // The area can cover more than the country ("France, Monaco"): the note travels with the figures.
    ...(c.note === undefined ? {} : { reporterNote: c.note }),
    refYear: c.year,
    retrievedAt: now.toISOString().slice(0, 10),
    classification: "HS2022",
    exports: flowSnapshot("X"),
    imports: flowSnapshot("M"),
  });
}

/** `buildSnapshot`, with the country named in the error: its figures may not add up. */
function buildSnapshotOrName(
  c: Totals,
  rows: { products: ComtradeRow[]; partners: ComtradeRow[] },
  o: FetchOptions,
): ComtradeSnapshot {
  try {
    return buildSnapshot(c, rows, o.refs, o.now);
  } catch (e) {
    throw new Error(`${c.iso3} : ${(e as Error).message}. ${WITHHELD_ADVICE}`, {
      cause: e,
    });
  }
}

/**
 * Fetches the trade of every country and calls `onSnapshot` as each one is complete.
 * Throws at the first failure. Nothing is written here.
 */
export async function fetchTrade(
  countries: readonly string[],
  o: FetchOptions,
  onSnapshot: (snapshot: ComtradeSnapshot) => Promise<void>,
): Promise<{ apiCalls: number }> {
  const reporters = countries.map(
    (iso3): Country => ({
      iso3,
      ...reporterOf(o.refs.reporters, iso3),
    }),
  );
  const api = comtradeApi(o);
  const totals = await findTotals(api, reporters, o.now.getUTCFullYear());

  // One period per call: countries that share a year are fetched together.
  const years = [...new Set(totals.map((t) => t.year))].sort((a, b) => b - a);
  for (const year of years) {
    const sameYear = totals.filter((t) => t.year === year);
    for (const group of chunks(sameYear, PRODUCTS_PER_CALL)) {
      const products = await api.rows({
        reporterCodes: group.map((c) => c.code),
        year,
        flows: FLOWS,
        kind: "products",
      });
      for (const c of group) {
        const partners = await api.rows({
          reporterCodes: [c.code],
          year,
          flows: FLOWS,
          kind: "partners",
        });
        await onSnapshot(buildSnapshotOrName(c, { products, partners }, o));
      }
    }
  }
  return { apiCalls: api.calls };
}
