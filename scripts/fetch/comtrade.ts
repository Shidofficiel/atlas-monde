// Fetches goods trade from the UN Comtrade public preview API (no key): per country,
// the totals, the top 5 HS2 products and the top 5 partners of each flow, written to
// data/raw/comtrade/<iso3>.json. `fetch` is injected and the parsers are pure, so tests
// never touch the network.
// Usage: node scripts/fetch/comtrade.ts [ISO3...]   (defaults to the 10 MVP countries)
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

import {
  httpsUrl,
  iso3,
  isoDate,
  refYear,
} from "../../src/schema/primitives.ts";
import {
  type FetchFn,
  fetchJson,
  type MVP_ISO3,
  parseIso3Args,
  writeSnapshots,
} from "./common.ts";

export const COMTRADE_BASE =
  "https://comtradeapi.un.org/public/v1/preview/C/A/HS";
/** Oldest year accepted is the current year minus 3 (the validator's window). */
export const MAX_LAG_YEARS = 3;
export const SUM_TOLERANCE_PCT = 1;
export const TOP_N = 5;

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

export type Flow = "X" | "M";
export type QueryKind = "total" | "products" | "partners";

export type References = {
  /** Comtrade area code -> ISO3, countries only (data/ref/m49-iso3.json). */
  countries: Record<string, string>;
  /** Comtrade area code -> English label of World, nes areas, bunkers, free zones... */
  aggregates: Record<string, string>;
  /** HS2 chapter ("01".."97") -> official French title (data/ref/hs2-fr.json). */
  chapters: Record<string, string>;
};

export function comtradeUrl(q: {
  reporterCode: number;
  year: number;
  flow: Flow;
  kind: QueryKind;
}): string {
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

const row = z.object({
  period: z.union([z.string(), z.number()]),
  reporterCode: z.number(),
  flowCode: z.string(),
  partnerCode: z.number(),
  cmdCode: z.string(),
  primaryValue: z.number().nullable(),
});
const response = z.object({ count: z.number(), data: z.array(row) });
export type ComtradeRow = z.infer<typeof row>;

/** Parses an API body. A body without `data` (rate limit, server error) throws. */
export function parseResponse(body: unknown, url: string): ComtradeRow[] {
  const parsed = response.safeParse(body);
  if (!parsed.success) {
    throw new Error(
      `Unexpected Comtrade response for ${url}: ${JSON.stringify(body).slice(0, 200)}`,
    );
  }
  return parsed.data.data;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const sharePct = (value: number, total: number): number =>
  round2((value / total) * 100);

export type Target = { reporterCode: number; year: number; flow: Flow };

/** World total of the flow, or null when Comtrade has no data for that year. */
export function parseTotal(rows: ComtradeRow[], t: Target): number | null {
  const matching = rows.filter(
    (r) =>
      r.cmdCode === "TOTAL" &&
      r.partnerCode === 0 &&
      r.flowCode === t.flow &&
      r.reporterCode === t.reporterCode &&
      String(r.period) === String(t.year),
  );
  const [only, ...extra] = matching;
  if (only === undefined) return null;
  if (extra.length > 0)
    throw new Error(`Several TOTAL rows for ${JSON.stringify(t)}`);
  if (only.primaryValue === null || only.primaryValue <= 0) return null;
  return only.primaryValue;
}

export type ProductItem = {
  code: string;
  labelFr: string;
  valueUsd: number;
  sharePct: number;
};

/** Top HS2 chapters. Throws when the chapters do not add up to the total (+-1 %). */
export function parseProducts(
  rows: ComtradeRow[],
  totalUsd: number,
  chapters: Record<string, string>,
  flow: Flow,
): ProductItem[] {
  const own = rows.filter(
    (r) => r.flowCode === flow && /^\d{2}$/.test(r.cmdCode),
  );
  const sum = own.reduce((acc, r) => acc + (r.primaryValue ?? 0), 0);
  const deltaPct = (Math.abs(sum - totalUsd) / totalUsd) * 100;
  if (deltaPct > SUM_TOLERANCE_PCT) {
    throw new Error(
      `HS2 chapters sum to ${sum} but the total is ${totalUsd} (${deltaPct.toFixed(2)} % apart, limit ${SUM_TOLERANCE_PCT} %)`,
    );
  }
  return own
    .flatMap((r) => {
      const labelFr = chapters[r.cmdCode];
      // Chapters 98 and 99 are not goods chapters: they count in the sum, never in the ranking.
      if (labelFr === undefined || r.primaryValue === null) return [];
      return [{ code: r.cmdCode, labelFr, valueUsd: r.primaryValue }];
    })
    .sort((a, b) => b.valueUsd - a.valueUsd || a.code.localeCompare(b.code))
    .slice(0, TOP_N)
    .map((p) => ({ ...p, sharePct: sharePct(p.valueUsd, totalUsd) }));
}

export const SELF_PARTNER_LABEL = "Reporter itself (re-exports, own zones)";

export type PartnerItem = { code: string; valueUsd: number; sharePct: number };
export type ExcludedPartner = { code: number; label: string; valueUsd: number };

/**
 * Top partner countries. World, "Areas nes", bunkers, free zones and any other non-country
 * area are kept out of the ranking but listed (with their value) so the omission is visible.
 * So is the reporter itself (re-exports, bonded zones): a country is not its own partner.
 */
export function parsePartners(
  rows: ComtradeRow[],
  totalUsd: number,
  refs: Pick<References, "countries" | "aggregates">,
  flow: Flow,
  reporterIso3: string,
): { items: PartnerItem[]; excluded: ExcludedPartner[] } {
  const items = new Map<string, number>();
  const excluded: ExcludedPartner[] = [];
  let sum = 0;
  for (const r of rows) {
    if (r.flowCode !== flow || r.partnerCode === 0) continue; // 0 = World
    const value = r.primaryValue ?? 0;
    sum += value;
    const code = refs.countries[String(r.partnerCode)];
    if (code === reporterIso3) {
      if (value > 0)
        excluded.push({
          code: r.partnerCode,
          label: SELF_PARTNER_LABEL,
          valueUsd: value,
        });
      continue;
    }
    if (code !== undefined) {
      if (items.has(code))
        throw new Error(
          `Partner ${code} appears twice (several Comtrade codes)`,
        );
      items.set(code, value);
      continue;
    }
    const label = refs.aggregates[String(r.partnerCode)];
    if (label === undefined)
      throw new Error(`Unknown Comtrade partner code ${r.partnerCode}`);
    if (value > 0)
      excluded.push({ code: r.partnerCode, label, valueUsd: value });
  }
  if (sum > totalUsd * (1 + SUM_TOLERANCE_PCT / 100)) {
    throw new Error(
      `Partners sum to ${sum}, above the total ${totalUsd} (tolerance ${SUM_TOLERANCE_PCT} %)`,
    );
  }
  return {
    items: [...items.entries()]
      .map(([code, valueUsd]) => ({
        code,
        valueUsd,
        sharePct: sharePct(valueUsd, totalUsd),
      }))
      .sort((a, b) => b.valueUsd - a.valueUsd || a.code.localeCompare(b.code))
      .slice(0, TOP_N),
    excluded: excluded.sort((a, b) => b.valueUsd - a.valueUsd),
  };
}

const flowSnapshot = z.strictObject({
  totalUsd: z.number().positive(),
  totalQueryUrl: httpsUrl,
  topProducts: z.strictObject({
    queryUrl: httpsUrl,
    items: z
      .array(
        z.strictObject({
          code: z.string().regex(/^\d{2}$/),
          labelFr: z.string().min(1),
          valueUsd: z.number().nonnegative(),
          sharePct: z.number().min(0).max(100),
        }),
      )
      .min(1)
      .max(TOP_N),
  }),
  topPartners: z.strictObject({
    queryUrl: httpsUrl,
    items: z
      .array(
        z.strictObject({
          code: iso3,
          valueUsd: z.number().nonnegative(),
          sharePct: z.number().min(0).max(100),
        }),
      )
      .min(1)
      .max(TOP_N),
    excluded: z.array(
      z.strictObject({
        code: z.number().int(),
        label: z.string().min(1),
        valueUsd: z.number().positive(),
      }),
    ),
  }),
});

export const comtradeSnapshot = z.strictObject({
  sourceId: z.literal("comtrade"),
  iso3,
  reporterCode: z.number().int(),
  refYear,
  retrievedAt: isoDate,
  classification: z.literal("HS2022"),
  exports: flowSnapshot,
  imports: flowSnapshot,
});
export type ComtradeSnapshot = z.infer<typeof comtradeSnapshot>;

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

const MAX_RETRIES_429 = 3;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));

/**
 * Trade snapshot for the latest year that has both totals, trying now-1 down to now-3.
 * Throws when none has data. Nothing is written here, so a failure never touches an
 * existing snapshot.
 */
export async function fetchCountryTrade(
  code: string,
  o: FetchOptions,
): Promise<ComtradeSnapshot> {
  const reporterCode = (REPORTER_CODES as Record<string, number | undefined>)[
    code
  ];
  if (reporterCode === undefined)
    throw new Error(`No Comtrade reporter code for ${code}`);
  let first = true;
  const getRows = async (url: string): Promise<ComtradeRow[]> => {
    const sleep = o.sleep ?? defaultSleep;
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
  const thisYear = o.now.getUTCFullYear();

  for (let year = thisYear - 1; year >= thisYear - MAX_LAG_YEARS; year--) {
    const totals: { flow: Flow; url: string; value: number | null }[] = [];
    for (const flow of ["X", "M"] as const) {
      const url = comtradeUrl({ reporterCode, year, flow, kind: "total" });
      const value = parseTotal(await getRows(url), {
        reporterCode,
        year,
        flow,
      });
      totals.push({ flow, url, value });
    }
    const [x, m] = totals;
    if (x?.value == null || m?.value == null) continue;

    const build = async (
      flow: Flow,
      totalUsd: number,
      totalQueryUrl: string,
    ) => {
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
      const items = parseProducts(
        await getRows(productsUrl),
        totalUsd,
        o.refs.chapters,
        flow,
      );
      const partners = parsePartners(
        await getRows(partnersUrl),
        totalUsd,
        o.refs,
        flow,
        code,
      );
      return {
        totalUsd,
        totalQueryUrl,
        topProducts: { queryUrl: productsUrl, items },
        topPartners: { queryUrl: partnersUrl, ...partners },
      };
    };
    return comtradeSnapshot.parse({
      sourceId: "comtrade",
      iso3: code,
      reporterCode,
      refYear: year,
      retrievedAt: o.now.toISOString().slice(0, 10),
      classification: "HS2022",
      exports: await build("X", x.value, x.url),
      imports: await build("M", m.value, m.url),
    });
  }
  throw new Error(
    `No Comtrade data for ${code} between ${thisYear - MAX_LAG_YEARS} and ${thisYear - 1}`,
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
