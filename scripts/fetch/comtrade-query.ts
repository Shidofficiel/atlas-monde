// The UN Comtrade public preview API (no key): what one call asks, and the polite way to send it.
// The API answers one period per call, accepts several reporters and flows in one call, and cuts
// an answer at 500 rows. `fetch` is injected, so tests never touch the network.
import { type FetchFn, fetchJson } from "./common.ts";
import {
  type ComtradeRow,
  type Flow,
  parseResponse,
} from "./comtrade-parse.ts";

export const COMTRADE_BASE =
  "https://comtradeapi.un.org/public/v1/preview/C/A/HS";
/** The preview API cuts an answer at this many rows, without any error. */
export const ROW_LIMIT = 500;
const MAX_RETRIES_429 = 3;

export type QueryKind = "total" | "products" | "partners";
export type Query = {
  /** Empty: every reporter of the year. */
  reporterCodes: readonly number[];
  year: number;
  flows: readonly Flow[];
  kind: QueryKind;
};

export function comtradeUrl(q: Query): string {
  const params = new URLSearchParams();
  if (q.reporterCodes.length > 0)
    params.set("reporterCode", q.reporterCodes.join(","));
  params.set("period", String(q.year));
  params.set("cmdCode", q.kind === "products" ? "AG2" : "TOTAL");
  params.set("flowCode", q.flows.join(","));
  // Without partnerCode the API returns every partner.
  if (q.kind !== "partners") params.set("partnerCode", "0");
  // Fix the other dimensions so each (partner, product) appears only once.
  params.set("partner2Code", "0");
  params.set("customsCode", "C00");
  params.set("motCode", "0");
  return `${COMTRADE_BASE}?${params.toString().replaceAll("%2C", ",")}`;
}

/** The query for one reporter and one flow: the form anyone can replay to check a figure. */
export const singleQueryUrl = (
  q: Omit<Query, "reporterCodes" | "flows"> & {
    reporterCode: number;
    flow: Flow;
  },
): string =>
  comtradeUrl({ ...q, reporterCodes: [q.reporterCode], flows: [q.flow] });

/** The smaller queries that together answer `q`: one per reporter (when named), then one per flow. */
function split(q: Query): Query[] | null {
  if (q.reporterCodes.length > 1)
    return q.reporterCodes.map((code) => ({ ...q, reporterCodes: [code] }));
  if (q.flows.length > 1)
    return q.flows.map((flow) => ({ ...q, flows: [flow] }));
  return null;
}

export type ApiOptions = {
  fetch: FetchFn;
  /** Pause between two API calls (the preview API rate-limits). */
  sleep?: (ms: number) => Promise<void>;
  delayMs?: number;
  /** Wait before retrying after an HTTP 429 (at most 3 retries per call). */
  retryDelayMs?: number;
  /** Row count from which an answer is considered cut. */
  rowLimit?: number;
};

export type ComtradeApi = {
  /** Every row of the query: when Comtrade cuts the answer, the query is split and asked again. */
  rows(q: Query): Promise<ComtradeRow[]>;
  /** HTTP calls sent so far (retries after a 429 included). */
  readonly calls: number;
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));

export function comtradeApi(o: ApiOptions): ComtradeApi {
  const sleep = o.sleep ?? defaultSleep;
  const rowLimit = o.rowLimit ?? ROW_LIMIT;
  let calls = 0;

  /** One URL: spaces out the calls and retries a few times on HTTP 429. */
  async function get(url: string): Promise<ComtradeRow[]> {
    if (calls > 0 && o.delayMs) await sleep(o.delayMs);
    for (let retry = 0; ; retry++) {
      calls++;
      const res = await o.fetch(url);
      if (res.status === 429 && retry < MAX_RETRIES_429) {
        await sleep(o.retryDelayMs ?? 0);
        continue;
      }
      return parseResponse(await fetchJson(async () => res, url), url);
    }
  }

  async function rows(q: Query): Promise<ComtradeRow[]> {
    const answer = await get(comtradeUrl(q));
    if (answer.length < rowLimit) return answer;
    const parts = split(q);
    if (parts === null)
      throw new Error(
        `Comtrade answer cut at ${rowLimit} rows and cannot be split further: ${comtradeUrl(q)}`,
      );
    const all: ComtradeRow[] = [];
    for (const part of parts) all.push(...(await rows(part)));
    return all;
  }

  return {
    rows,
    get calls() {
      return calls;
    },
  };
}
