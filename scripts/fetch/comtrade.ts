// Fetches goods trade from the UN Comtrade public preview API (no key): per country, the
// totals, the top 5 HS2 products and the top 5 partners of each flow, written to
// data/raw/comtrade/<iso3>.json. Calls are batched (comtrade-fetch.ts) and every finished
// country is checkpointed, so a crash is resumed with --resume (comtrade-staging.ts).
// Usage: node scripts/fetch/comtrade.ts [--only ISO3[,ISO3]] [--resume]
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { loadCountries, publishedIso3 } from "../countries.ts";
import { checkPublishable } from "../eligibility/check.ts";
import { loadEligibility } from "../eligibility/schema.ts";
import type { FetchFn } from "./common.ts";
import { type FetchOptions, fetchTrade } from "./comtrade-fetch.ts";
import type { References } from "./comtrade-parse.ts";
import { parseReporters } from "./comtrade-reporters.ts";
import {
  loadStaged,
  publishStaged,
  STAGING_DIR,
  stageSnapshot,
} from "./comtrade-staging.ts";

export type RefreshPaths = { publishedDir: string; stagingDir: string };
export type RefreshSummary = {
  reused: number;
  fetched: number;
  apiCalls: number;
};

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
  const reporters = parseReporters(
    await read("data/ref/comtrade-reporters.json"),
  );
  return { ...m49, chapters: hs2.chapters, reporters };
}

/**
 * Refreshes the snapshots of `countries`. Each finished country is staged at once; the
 * published snapshots are replaced only when all of them are done, so a failure leaves them
 * untouched. With `resume`, countries staged recently are not fetched again.
 */
export async function refreshComtrade(
  countries: readonly string[],
  o: FetchOptions,
  paths: RefreshPaths,
  options: { resume?: boolean; log?: (line: string) => void } = {},
): Promise<RefreshSummary> {
  const staged = new Set<string>();
  if (options.resume) {
    for (const iso3 of countries) {
      const kept = await loadStaged(
        paths.stagingDir,
        iso3,
        o.refs.reporters,
        o.now,
      );
      if (kept !== undefined) staged.add(iso3);
    }
  }
  const todo = countries.filter((iso3) => !staged.has(iso3));
  options.log?.(
    `Comtrade : ${staged.size} pays déjà prêts, ${todo.length} à récupérer`,
  );
  let apiCalls = 0;
  if (todo.length > 0) {
    ({ apiCalls } = await fetchTrade(todo, o, async (snapshot) => {
      await stageSnapshot(paths.stagingDir, snapshot);
      options.log?.(`Comtrade : ${snapshot.iso3} prêt (${snapshot.refYear})`);
    }));
  }
  await publishStaged(paths.stagingDir, paths.publishedDir, countries);
  return { reused: staged.size, fetched: todo.length, apiCalls };
}

/** `--only ISO3[,ISO3]` and `--resume`. Without `--only`, every published country of the registry. */
export function parseComtradeArgs(
  args: readonly string[],
  published: readonly string[],
): { countries: string[]; resume: boolean } {
  let only: string[] | undefined;
  let resume = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--resume") resume = true;
    else if (arg === "--only" || arg.startsWith("--only="))
      only = (arg === "--only" ? (args[++i] ?? "") : arg.slice(7)).split(",");
    else
      throw new Error(
        `Option inconnue : ${arg} (--only ISO3[,ISO3], --resume)`,
      );
  }
  for (const iso3 of only ?? []) {
    if (!published.includes(iso3))
      throw new Error(
        `--only : ${iso3} n'a pas de fiche dans data/countries.json`,
      );
  }
  return { countries: [...new Set(only ?? published)], resume };
}

if (import.meta.main) {
  const { countries, resume } = parseComtradeArgs(
    process.argv.slice(2),
    publishedIso3(loadCountries()),
  );
  const fetchFn: FetchFn = (url) => fetch(url);
  // Countries that cannot get a fiche would stop the whole refresh: say so before any call.
  const notPublishable = checkPublishable(countries, loadEligibility());
  if (notPublishable.length > 0) {
    for (const line of notPublishable) console.error(line);
    process.exit(1);
  }
  loadReferences()
    .then((refs) =>
      refreshComtrade(
        countries,
        {
          fetch: fetchFn,
          refs,
          now: new Date(),
          delayMs: 5000,
          retryDelayMs: 60000,
        },
        { publishedDir: "data/raw/comtrade", stagingDir: STAGING_DIR },
        { resume, log: console.log },
      ),
    )
    .then(
      (s) =>
        console.log(
          `Comtrade : ${countries.length} snapshot(s) écrit(s) (${s.fetched} récupérés en ${s.apiCalls} appels, ${s.reused} repris)`,
        ),
      (err) => {
        console.error(err);
        console.error(
          "Les pays déjà prêts sont gardés : relancer avec --resume.",
        );
        process.exit(1);
      },
    );
}
