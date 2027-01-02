// Pure parsers of the UN Comtrade preview API: rows in, ranked facts out. No network here.
import { z } from "zod";
import type { Reporters } from "./comtrade-reporters.ts";
import { TOP_N } from "./comtrade-snapshot.ts";

export const SUM_TOLERANCE_PCT = 1;
export const SELF_PARTNER_LABEL = "Reporter itself (re-exports, own zones)";

/** Comtrade partner code of the whole world. */
const WORLD = 0;

export type Flow = "X" | "M";

export type References = {
  /** Comtrade area code -> ISO3, countries only (data/ref/m49-iso3.json). */
  countries: Record<string, string>;
  /** Comtrade area code -> English label of World, nes areas, bunkers, free zones... */
  aggregates: Record<string, string>;
  /** HS2 chapter ("01".."97") -> official French title (data/ref/hs2-fr.json). */
  chapters: Record<string, string>;
  /** ISO3 -> reporter code Comtrade asks for, and its note (data/ref/comtrade-reporters.json). */
  reporters: Reporters;
};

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

const byValueThenCode = (
  a: { valueUsd: number; code: string },
  b: { valueUsd: number; code: string },
): number => b.valueUsd - a.valueUsd || a.code.localeCompare(b.code);

export type Target = { reporterCode: number; year: number; flow: Flow };

/** World total of the flow, or null when Comtrade has no data for that year. */
export function parseTotal(rows: ComtradeRow[], t: Target): number | null {
  const matching = rows.filter(
    (r) =>
      r.cmdCode === "TOTAL" &&
      r.partnerCode === WORLD &&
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
    .sort(byValueThenCode)
    .slice(0, TOP_N)
    .map((p) => ({ ...p, sharePct: sharePct(p.valueUsd, totalUsd) }));
}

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
  const valueByCountry = new Map<string, number>();
  const excluded: ExcludedPartner[] = [];
  let sum = 0;
  for (const r of rows) {
    if (r.flowCode !== flow || r.partnerCode === WORLD) continue;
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
    } else if (code !== undefined) {
      if (valueByCountry.has(code))
        throw new Error(
          `Partner ${code} appears twice (several Comtrade codes)`,
        );
      valueByCountry.set(code, value);
    } else {
      const label = refs.aggregates[String(r.partnerCode)];
      if (label === undefined)
        throw new Error(`Unknown Comtrade partner code ${r.partnerCode}`);
      if (value > 0)
        excluded.push({ code: r.partnerCode, label, valueUsd: value });
    }
  }
  if (sum > totalUsd * (1 + SUM_TOLERANCE_PCT / 100)) {
    throw new Error(
      `Partners sum to ${sum}, above the total ${totalUsd} (tolerance ${SUM_TOLERANCE_PCT} %)`,
    );
  }
  return {
    items: [...valueByCountry.entries()]
      .map(([code, valueUsd]) => ({
        code,
        valueUsd,
        sharePct: sharePct(valueUsd, totalUsd),
      }))
      .sort(byValueThenCode)
      .slice(0, TOP_N),
    excluded: excluded.sort((a, b) => b.valueUsd - a.valueUsd),
  };
}
