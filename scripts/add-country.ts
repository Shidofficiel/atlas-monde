// Adds countries to the map with one command: checks they are eligible (data/eligibility.json),
// fetches their snapshots (only theirs), registers them in data/countries.json, rebuilds and
// validates, then prints what was added and what needs a human. All or nothing: the other
// countries' snapshots and fiches are never touched, and a crash is resumed by running the
// same command again (recent staged snapshots are reused, see add/sources.ts).
// Usage: node scripts/add-country.ts ISO3[,ISO3...] [--wave N]   (mise run data:add -- DEU)
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { countryProfile } from "../src/schema/profile.ts";
import { applyChange } from "./add/apply.ts";
import { planAdd } from "./add/plan.ts";
import {
  type Fetchers,
  liveFetchers,
  SOURCES,
  stageSnapshots,
} from "./add/sources.ts";
import { summarizeCountry } from "./add/summary.ts";
import { loadNames } from "./build/io.ts";
import type { BuildReport } from "./build/report.ts";
import {
  loadCountries,
  publishedIso3,
  saveCountries,
  withPublished,
} from "./countries.ts";
import { loadEligibility } from "./eligibility/schema.ts";

/** Where the fetched snapshots wait until the build accepts them (git-ignored). */
export const ADD_STAGING_DIR = "data/raw/.staging/add";

export type AddOptions = {
  root: string;
  now: Date;
  fetchers: Fetchers;
  /** Wave of the new fiches; by default the latest wave of the registry. */
  wave?: number;
  log?: (line: string) => void;
};

/** `ok: false` means nothing was added; `lines` is what to print either way. */
export type AddResult = { ok: boolean; lines: string[] };

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, "utf8"));

function installSnapshots(
  stagingDir: string,
  root: string,
  iso3s: readonly string[],
): void {
  for (const source of SOURCES) {
    mkdirSync(join(root, "data/raw", source), { recursive: true });
    for (const iso3 of iso3s)
      copyFileSync(
        join(stagingDir, source, `${iso3}.json`),
        join(root, "data/raw", source, `${iso3}.json`),
      );
  }
}

function summary(
  root: string,
  iso3s: readonly string[],
  wave: number,
): string[] {
  const report = readJson(join(root, "data/build-report.json")) as BuildReport;
  return iso3s.flatMap((iso3) => {
    const profile = countryProfile.parse(
      readJson(join(root, `public/data/countries/${iso3}.json`)),
    );
    return summarizeCountry(profile, wave, report.withheld);
  });
}

export async function addCountries(
  requested: readonly string[],
  o: AddOptions,
): Promise<AddResult> {
  const log = o.log ?? (() => {});
  const countries = loadCountries(o.root);
  const plan = planAdd(
    requested,
    countries,
    loadEligibility(o.root),
    loadNames(o.root),
  );
  const skipped = plan.alreadyPublished.map(
    (iso3) =>
      `${iso3} : a déjà une fiche, rien à faire (mise run data:refresh la met à jour)`,
  );
  if (plan.problems.length > 0)
    return {
      ok: false,
      lines: [...plan.problems, ...skipped, "Rien n'a été écrit."],
    };
  if (plan.toAdd.length === 0) return { ok: true, lines: skipped };

  const staging = join(o.root, ADD_STAGING_DIR);
  try {
    await stageSnapshots(plan.toAdd, o.fetchers, staging, o.now, log);
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      lines: [
        `Récupération interrompue : ${reason}`,
        "Rien n'a été écrit. Relancer la même commande : ce qui est prêt est repris.",
      ],
    };
  }

  const wave =
    o.wave ??
    Math.max(1, ...countries.flatMap((c) => ("wave" in c ? [c.wave] : [])));
  const errors = applyChange(o.root, (root) => {
    installSnapshots(staging, root, plan.toAdd);
    saveCountries(root, withPublished(loadCountries(root), plan.toAdd, wave));
  });
  if (errors.length > 0)
    return {
      ok: false,
      lines: [
        ...errors.map((e) => `  - ${e}`),
        "Rien n'a été ajouté. Les snapshots récupérés sont gardés : corriger puis relancer la même commande (pour tout redemander : supprimer data/raw/.staging/add).",
      ],
    };

  for (const source of SOURCES)
    for (const iso3 of plan.toAdd)
      rmSync(join(staging, source, `${iso3}.json`), { force: true });
  const total = publishedIso3(loadCountries(o.root)).length;
  return {
    ok: true,
    lines: [
      ...skipped,
      ...summary(o.root, plan.toAdd, wave),
      `${plan.toAdd.length} pays ajouté(s), ${total} fiches au total.`,
    ],
  };
}

/** `ISO3[,ISO3...]` (or several arguments) and `--wave N`. */
export function parseAddArgs(args: readonly string[]): {
  iso3s: string[];
  wave?: number;
} {
  const iso3s: string[] = [];
  let wave: number | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--wave" || arg.startsWith("--wave=")) {
      wave = Number(arg === "--wave" ? args[++i] : arg.slice(7));
      if (!Number.isInteger(wave) || wave < 1)
        throw new Error("--wave attend un entier positif");
    } else if (arg.startsWith("--"))
      throw new Error(`Option inconnue : ${arg} (--wave N)`);
    else iso3s.push(...arg.split(",").filter(Boolean));
  }
  if (iso3s.length === 0)
    throw new Error("Usage : mise run data:add -- ISO3[,ISO3...] [--wave N]");
  return wave === undefined ? { iso3s } : { iso3s, wave };
}

if (import.meta.main) {
  try {
    const { iso3s, wave } = parseAddArgs(process.argv.slice(2));
    const now = new Date();
    const fetchers = liveFetchers(".", now, console.log);
    const result = await addCountries(iso3s, {
      root: ".",
      now,
      fetchers,
      log: console.log,
      ...(wave === undefined ? {} : { wave }),
    });
    for (const line of result.lines)
      (result.ok ? console.log : console.error)(line);
    if (!result.ok) process.exit(1);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
