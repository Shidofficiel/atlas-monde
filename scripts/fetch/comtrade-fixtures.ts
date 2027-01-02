// Test support: the recorded Comtrade responses and the committed reference tables.
import { readFile } from "node:fs/promises";
import { loadReferences } from "./comtrade.ts";
import {
  type ComtradeRow,
  parseResponse,
  type References,
} from "./comtrade-parse.ts";

export type Fixture = {
  queryUrl: string;
  retrievedAt: string;
  response: unknown;
};

export const loadFixture = async (name: string): Promise<Fixture> =>
  JSON.parse(
    await readFile(`scripts/fetch/fixtures/comtrade/${name}.json`, "utf8"),
  );

export const rowsOf = async (name: string): Promise<ComtradeRow[]> => {
  const f = await loadFixture(name);
  return parseResponse(f.response, f.queryUrl);
};

let refsCache: References | undefined;
export const refs = async (): Promise<References> => {
  refsCache ??= await loadReferences();
  return refsCache;
};

const BATCH_FIXTURES = [
  "batch-2025-fra-usa-totals",
  "batch-2026-fra-usa-totals",
  "batch-2025-fra-usa-products",
  "batch-2025-fra-partners",
  "batch-2025-usa-partners",
];

export type Replay = {
  fetch: (url: string) => Promise<Response>;
  /** Every URL asked, in order. */
  calls: string[];
};

/** Answers with the recorded FRA + USA batch responses, found by their exact URL. Any other URL fails. */
export async function replayBatches(): Promise<Replay> {
  const byUrl = new Map<string, unknown>();
  for (const name of BATCH_FIXTURES) {
    const f = await loadFixture(name);
    byUrl.set(f.queryUrl, f.response);
  }
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url) => {
      calls.push(url);
      const response = byUrl.get(url);
      if (response === undefined) return new Response("", { status: 404 });
      return Response.json(response);
    },
  };
}

const FRA = 251;

/**
 * Any batch query for any reporters, answered with the recorded FRA rows relabelled with the
 * reporter asked (2025 only, other years are empty like the recorded 2026). It lets a test
 * run many countries when only the call pattern matters, not the values.
 */
export async function replayAnyReporter(): Promise<Replay> {
  const totals = (await rowsOf("batch-2025-fra-usa-totals")).filter(
    (r) => r.reporterCode === FRA,
  );
  const products = (await rowsOf("batch-2025-fra-usa-products")).filter(
    (r) => r.reporterCode === FRA,
  );
  const partners = (await rowsOf("batch-2025-fra-partners")).filter(
    (r) => r.reporterCode === FRA,
  );
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url) => {
      calls.push(url);
      const q = new URL(url).searchParams;
      const flows = (q.get("flowCode") ?? "").split(",");
      const source =
        q.get("cmdCode") === "AG2"
          ? products
          : q.has("partnerCode")
            ? totals
            : partners;
      const data =
        q.get("period") !== "2025"
          ? []
          : (q.get("reporterCode") ?? "")
              .split(",")
              .flatMap((code) =>
                source
                  .filter((r) => flows.includes(r.flowCode))
                  .map((r) => ({ ...r, reporterCode: Number(code) })),
              );
      return Response.json({ count: data.length, data });
    },
  };
}
