// Test support: a throwaway copy of the repo (data, map, fiches) and fetchers that answer with
// the committed snapshots of a country, so that adding back a country must rebuild its fiche
// exactly as it is committed. The HTTP of each fetcher is tested in scripts/fetch.
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "vitest";
import { loadCountries, saveCountries, without } from "../countries.ts";
import { type Fetchers, SOURCES } from "./sources.ts";

export const NOW = new Date("2027-01-02T10:00:00Z");

const roots: string[] = [];

/** Removes the copies made by `repoCopy` after each test. */
export function cleanUpCopies(): void {
  afterEach(() => {
    for (const r of roots.splice(0))
      rmSync(r, { recursive: true, force: true });
  });
}

/** A copy of the repo; `without` lists countries taken out of the registry, the snapshots and the fiches. */
export function repoCopy(withoutIso3: readonly string[] = []): string {
  const root = mkdtempSync(join(tmpdir(), "atlas-repo-"));
  roots.push(root);
  cpSync("data", join(root, "data"), { recursive: true });
  cpSync("public/geo", join(root, "public/geo"), { recursive: true });
  cpSync("public/data", join(root, "public/data"), { recursive: true });
  saveCountries(root, without(loadCountries(root), withoutIso3));
  for (const iso3 of withoutIso3) {
    for (const source of SOURCES)
      rmSync(join(root, "data/raw", source, `${iso3}.json`));
    rmSync(join(root, `public/data/countries/${iso3}.json`));
  }
  return root;
}

export type Replay = {
  fetchers: Fetchers;
  /** Countries asked of each source, one entry per call. */
  calls: Record<string, string[][]>;
};

/**
 * Fetchers that copy the committed snapshots of each country asked. `edit` may change a
 * snapshot on the way (another date, a tampered figure); `failing` makes a source throw.
 */
export function replayCommitted(
  o: {
    edit?: (source: string, snapshot: Record<string, unknown>) => void;
    failing?: string;
  } = {},
): Replay {
  const calls: Record<string, string[][]> = {};
  const fetcher =
    (source: string) => async (iso3s: readonly string[], dir: string) => {
      calls[source] = [...(calls[source] ?? []), [...iso3s]];
      if (o.failing === source) throw new Error(`${source} : connexion coupée`);
      mkdirSync(dir, { recursive: true });
      for (const iso3 of iso3s) {
        const snapshot = JSON.parse(
          readFileSync(join("data/raw", source, `${iso3}.json`), "utf8"),
        );
        o.edit?.(source, snapshot);
        writeFileSync(join(dir, `${iso3}.json`), JSON.stringify(snapshot));
      }
    };
  return {
    calls,
    fetchers: Object.fromEntries(
      SOURCES.map((s) => [s, fetcher(s)]),
    ) as Fetchers,
  };
}

/** Every file under `dir` with its content, for "nothing changed" assertions. */
export function snapshotOf(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (path: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) walk(full);
      else out[full.slice(dir.length)] = readFileSync(full, "utf8");
    }
  };
  walk(dir);
  return out;
}
