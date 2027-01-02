// The five fetchers `data:add` runs, only for the new countries. Each one writes its snapshots
// to a staging folder, never to data/raw: the snapshots of the other countries are not touched
// and a crash publishes nothing. A staged snapshot that is recent and valid is not fetched
// again, so the same command resumes where it stopped.
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { z } from "zod";
import { genericFetch } from "../fetch/common.ts";
import { loadReferences, refreshComtrade } from "../fetch/comtrade.ts";
import { comtradeSnapshot } from "../fetch/comtrade-snapshot.ts";
import {
  STAGING_DIR,
  STAGING_MAX_AGE_DAYS,
} from "../fetch/comtrade-staging.ts";
import { imfSnapshot, refreshImf } from "../fetch/imf.ts";
import { owidSnapshot, refreshOwid } from "../fetch/owid.ts";
import { refreshWikidata, wikidataSnapshot } from "../fetch/wikidata.ts";
import { refreshWorldBank, wbSnapshot } from "../fetch/worldbank.ts";

/** Comtrade first: it is the slowest and the one that most often has nothing for a country. */
export const SOURCES = [
  "comtrade",
  "worldbank",
  "imf",
  "owid",
  "wikidata",
] as const;
type Source = (typeof SOURCES)[number];

/** Fetches the snapshots of `iso3s` into `dir` (one file per country), or throws and writes none. */
type Fetcher = (iso3s: readonly string[], dir: string) => Promise<void>;
export type Fetchers = Record<Source, Fetcher>;

const SCHEMAS: Record<Source, z.ZodType<{ retrievedAt: string }>> = {
  comtrade: comtradeSnapshot,
  worldbank: wbSnapshot,
  imf: imfSnapshot,
  owid: owidSnapshot,
  wikidata: wikidataSnapshot,
};

/** The real fetchers: public APIs, no key, the same calls and pauses as `data:refresh`. */
export function liveFetchers(
  root: string,
  now: Date,
  log: (line: string) => void,
): Fetchers {
  const date = now.toISOString().slice(0, 10);
  return {
    comtrade: async (iso3s, dir) => {
      const refs = await loadReferences(root);
      const o = { fetch, refs, now, delayMs: 5000, retryDelayMs: 60000 };
      const paths = { publishedDir: dir, stagingDir: join(root, STAGING_DIR) };
      await refreshComtrade(iso3s, o, paths, { resume: true, log });
    },
    worldbank: (iso3s, dir) => refreshWorldBank(fetch, iso3s, date, dir),
    imf: (iso3s, dir) => refreshImf(fetch, iso3s, date, dir),
    owid: (iso3s, dir) => refreshOwid(genericFetch, iso3s, date, dir),
    wikidata: (iso3s, dir) => refreshWikidata(genericFetch, iso3s, date, dir),
  };
}

/** A staged snapshot that parses and is recent enough to be trusted again. */
async function isReusable(
  file: string,
  source: Source,
  now: Date,
): Promise<boolean> {
  try {
    const parsed = SCHEMAS[source].safeParse(
      JSON.parse(await readFile(file, "utf8")),
    );
    if (!parsed.success) return false;
    const ageDays =
      (now.getTime() - Date.parse(parsed.data.retrievedAt)) / 86_400_000;
    return ageDays <= STAGING_MAX_AGE_DAYS;
  } catch {
    return false; // missing, or cut in the middle by the crash
  }
}

/** Fills `<stagingDir>/<source>/<iso3>.json` for every country that does not have a reusable one yet. */
export async function stageSnapshots(
  iso3s: readonly string[],
  fetchers: Fetchers,
  stagingDir: string,
  now: Date,
  log: (line: string) => void,
): Promise<void> {
  for (const source of SOURCES) {
    const dir = join(stagingDir, source);
    const todo: string[] = [];
    for (const iso3 of iso3s)
      if (!(await isReusable(join(dir, `${iso3}.json`), source, now)))
        todo.push(iso3);
    log(
      `${source} : ${iso3s.length - todo.length} déjà prêt(s), ${todo.length} à récupérer`,
    );
    if (todo.length === 0) continue;
    await mkdir(dir, { recursive: true });
    await fetchers[source](todo, dir);
  }
}
