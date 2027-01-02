// Comtrade: the latest year each reporter has its goods totals (exports and imports), found in
// one call per year for all reporters at once.

import { parseTotal } from "../fetch/comtrade-parse.ts";
import type { ComtradeApi } from "../fetch/comtrade-query.ts";
import type { Reporters } from "../fetch/comtrade-reporters.ts";

/** Latest year (from `searched.to` down to `searched.from`) with both totals, per country. */
export async function latestTradeYears(
  api: ComtradeApi,
  reporters: Reporters,
  searched: { from: number; to: number },
): Promise<Map<string, number>> {
  const found = new Map<string, number>();
  for (let year = searched.to; year >= searched.from; year--) {
    const rows = await api.rows({
      reporterCodes: [],
      year,
      flows: ["X", "M"],
      kind: "total",
    });
    for (const [iso3, { code }] of Object.entries(reporters)) {
      if (found.has(iso3)) continue;
      const total = (flow: "X" | "M") =>
        parseTotal(rows, { reporterCode: code, year, flow });
      if (total("X") !== null && total("M") !== null) found.set(iso3, year);
    }
  }
  return found;
}
