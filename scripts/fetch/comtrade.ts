// Fetches goods trade from the UN Comtrade public preview API (no key): per country,
// the totals, the top 5 HS2 products and the top 5 partners of each flow, written to
// data/raw/comtrade/<iso3>.json. `fetch` is injected and the parsers (comtrade-parse.ts)
// are pure, so tests never touch the network.
// Usage: node scripts/fetch/comtrade.ts [ISO3...]   (defaults to the 10 MVP countries)
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import {
  type FetchFn,
  fetchJson,
  type MVP_ISO3,
  parseIso3Args,
  writeSnapshots,
} from "./common.ts";
import {
  type ComtradeRow,
  type Flow,
  parsePartners,
  parseProducts,
  parseResponse,
  parseTotal,
  type References,
} from "./comtrade-parse.ts";
import {
  type ComtradeSnapshot,
  comtradeSnapshot,
} from "./comtrade-snapshot.ts";

export const COMTRADE_BASE =
  "https://comtradeapi.un.org/public/v1/preview/C/A/HS";
/** Oldest year accepted is the current year minus 3 (the validator's window). */
const MAX_LAG_YEARS = 3;
const MAX_RETRIES_429 = 3;

/** Comtrade reporter codes (close to M49 but not equal: France is 251, USA 842). */
export const REPORTER_CODES: Record<(typeof MVP_ISO3)[number], number> = {
  FRA: 251,
  CHE: 757,
  USA: 842,
  BRA: 76,
  CHN: 156,
  IND: 699,
  JPN: 392,
  SAU: 682,
  ZAF: 710,
  MAR: 504,
};

type QueryKind = "total" | "products" | "partners";
type Query = {
  reporterCode: number;
  year: number;
  flow: Flow;
  kind: QueryKind;
};

export function comtradeUrl(q: Query): string {
  const params = new URLSearchParams({
    reporterCode: String(q.reporterCode),
    period: String(q.year),
    cmdCode: q.kind === "products" ? "AG2" : "TOTAL",
    flowCode: q.flow,
  });
  // Without partnerCode the API returns every partner.
  if (q.kind !== "partners") params.set("partnerCode", "0");
  // Fix the other dimensions so each (partner, product) appears only once.
  params.set("partner2Code", "0");
  params.set("customsCode", "C00");
  params.set("motCode", "0");
  return `${COMTRADE_BASE}?${params.toString()}`;
}

export type FetchOptions = {
  fetch: FetchFn;
  refs: References;
  /** Today. The latest year tried is `now.year - 1`, the oldest `now.year - 3`. */
  now: Date;
  /** Pause between two API calls (the preview API rate-limits). */
  sleep?: (ms: number) => Promise<void>;
  delayMs?: number;
  /** Wait before retrying after an HTTP 429 (at most 3 retries per call). */
  retryDelayMs?: number;
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));

/** Returns the rows of a URL: spaces out the calls and retries a few times on HTTP 429. */
function rowsFetcher(o: FetchOptions): (url: string) => Promise<ComtradeRow[]> {
  const sleep = o.sleep ?? defaultSleep;
  let first = true;
  return async (url) => {
    if (!first && o.delayMs) await sleep(o.delayMs);
    first = false;
    for (let retry = 0; ; retry++) {
      const res = await o.fetch(url);
      if (res.status === 429 && retry < MAX_RETRIES_429) {
        await sleep(o.retryDelayMs ?? 0);
        continue;
      }
      return parseResponse(await fetchJson(async () => res, url), url);
    }
  };
}

type FlowTotal = { flow: Flow; url: string; value: number };

/** World total of one flow, or null when Comtrade has no data for that year. */
async function fetchTotal(
  getRows: (url: string) => Promise<ComtradeRow[]>,
  target: { reporterCode: number; year: number },
  flow: Flow,
): Promise<FlowTotal | null> {
  const url = comtradeUrl({ ...target, flow, kind: "total" });
  const value = parseTotal(await getRows(url), { ...target, flow });
  return value === null ? null : { flow, url, value };
}

/** Top products and top partners of one flow, each with the query that produced them. */
async function fetchFlow(
  getRows: (url: string) => Promise<ComtradeRow[]>,
  o: FetchOptions,
  target: { iso3: string; reporterCode: number; year: number },
  total: FlowTotal,
) {
  const { iso3, reporterCode, year } = target;
  const { flow } = total;
  const productsUrl = comtradeUrl({
    reporterCode,
    year,
    flow,
    kind: "products",
  });
  const partnersUrl = comtradeUrl({
    reporterCode,
    year,
    flow,
    kind: "partners",
  });
  const products = parseProducts(
    await getRows(productsUrl),
    total.value,
    o.refs.chapters,
    flow,
  );
  const partners = parsePartners(
    await getRows(partnersUrl),
    total.value,
    o.refs,
    flow,
    iso3,
  );
  return {
    totalUsd: total.value,
    totalQueryUrl: total.url,
    topProducts: { queryUrl: productsUrl, items: products },
    topPartners: { queryUrl: partnersUrl, ...partners },
  };
}

/**
 * Trade snapshot for the latest year that has both totals, trying now-1 down to now-3.
 * Throws when none has data. Nothing is written here, so a failure never touches an
 * existing snapshot.
 */
export async function fetchCountryTrade(
  iso3: string,
  o: FetchOptions,
): Promise<ComtradeSnapshot> {
  const reporterCode = (REPORTER_CODES as Record<string, number | undefined>)[
    iso3
  ];
  if (reporterCode === undefined)
    throw new Error(`No Comtrade reporter code for ${iso3}`);
  const getRows = rowsFetcher(o);
  const thisYear = o.now.getUTCFullYear();

  for (let year = thisYear - 1; year >= thisYear - MAX_LAG_YEARS; year--) {
    const exportTotal = await fetchTotal(getRows, { reporterCode, year }, "X");
    const importTotal = await fetchTotal(getRows, { reporterCode, year }, "M");
    if (exportTotal === null || importTotal === null) continue;
    const target = { iso3, reporterCode, year };
    return comtradeSnapshot.parse({
      sourceId: "comtrade",
      iso3,
      reporterCode,
      refYear: year,
      retrievedAt: o.now.toISOString().slice(0, 10),
      classification: "HS2022",
      exports: await fetchFlow(getRows, o, target, exportTotal),
      imports: await fetchFlow(getRows, o, target, importTotal),
    });
  }
  throw new Error(
    `No Comtrade data for ${iso3} between ${thisYear - MAX_LAG_YEARS} and ${thisYear - 1}`,
  );
}

export async function loadReferences(root = "."): Promise<References> {
  const read = async (p: string): Promise<unknown> =>
    JSON.parse(await readFile(resolve(root, p), "utf8"));
  const m49 = z
    .object({
      countries: z.record(z.string(), z.string()),
      aggregates: z.record(z.string(), z.string()),
    })
    .parse(await read("data/ref/m49-iso3.json"));
  const hs2 = z
    .object({ chapters: z.record(z.string(), z.string()) })
    .parse(await read("data/ref/hs2-fr.json"));
  return { ...m49, chapters: hs2.chapters };
}

/** Fetches every country, then writes all snapshots: one failure leaves them untouched. */
export async function refreshComtrade(
  codes: readonly string[],
  o: FetchOptions,
  dir: string,
): Promise<void> {
  const files = [];
  for (const code of codes) {
    files.push({ iso3: code, data: await fetchCountryTrade(code, o) });
  }
  await writeSnapshots(dir, files);
}

if (import.meta.main) {
  const codes = parseIso3Args(process.argv.slice(2));
  loadReferences()
    .then((refs) =>
      refreshComtrade(
        codes,
        { fetch, refs, now: new Date(), delayMs: 5000, retryDelayMs: 60000 },
        "data/raw/comtrade",
      ),
    )
    .then(
      () => console.log(`Comtrade : ${codes.length} snapshot(s) écrit(s)`),
      (err) => {
        console.error(err);
        process.exit(1);
      },
    );
}
