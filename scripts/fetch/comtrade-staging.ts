// Checkpoints of a Comtrade refresh. Each finished country is written to a staging folder
// (git-ignored). After a crash, `--resume` reuses the recent ones instead of asking Comtrade
// again. The published snapshots are replaced only once every country is done.
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { writeSnapshots } from "./common.ts";
import { type Reporters, reporterOf } from "./comtrade-reporters.ts";
import {
  type ComtradeSnapshot,
  comtradeSnapshot,
} from "./comtrade-snapshot.ts";

export const STAGING_DIR = "data/raw/.staging/comtrade";
/** A staged snapshot older than this is fetched again. */
export const STAGING_MAX_AGE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export async function stageSnapshot(
  dir: string,
  snapshot: ComtradeSnapshot,
): Promise<void> {
  await writeSnapshots(dir, [{ iso3: snapshot.iso3, data: snapshot }]);
}

/**
 * The staged snapshot of a country when it can be trusted again: it parses, it is recent,
 * and it still matches the reporter of the reference list (code and note).
 */
export async function loadStaged(
  dir: string,
  iso3: string,
  reporters: Reporters,
  now: Date,
): Promise<ComtradeSnapshot | undefined> {
  let parsed: ReturnType<typeof comtradeSnapshot.safeParse>;
  try {
    const raw = await readFile(join(dir, `${iso3}.json`), "utf8");
    parsed = comtradeSnapshot.safeParse(JSON.parse(raw));
  } catch {
    return undefined; // missing, or cut in the middle by the crash
  }
  if (!parsed.success) return undefined;
  const snapshot = parsed.data;
  const { code, note } = reporterOf(reporters, iso3);
  const ageDays = (now.getTime() - Date.parse(snapshot.retrievedAt)) / DAY_MS;
  const fresh = ageDays <= STAGING_MAX_AGE_DAYS;
  const upToDate =
    snapshot.reporterCode === code && snapshot.reporterNote === note;
  return fresh && upToDate ? snapshot : undefined;
}

/** Replaces the published snapshots by the staged ones (all read first: a missing file publishes nothing), then empties the staging. */
export async function publishStaged(
  stagingDir: string,
  publishedDir: string,
  countries: readonly string[],
): Promise<void> {
  const files = [];
  for (const iso3 of countries) {
    const data = JSON.parse(
      await readFile(join(stagingDir, `${iso3}.json`), "utf8"),
    );
    files.push({ iso3, data });
  }
  await writeSnapshots(publishedDir, files);
  await Promise.all(
    countries.map((iso3) =>
      rm(join(stagingDir, `${iso3}.json`), { force: true }),
    ),
  );
}
