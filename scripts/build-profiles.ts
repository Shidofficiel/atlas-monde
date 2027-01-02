// Builds public/data/countries/<iso3>.json and index.json from the committed snapshots in
// data/raw (never from the network, never from hand-typed numbers). Deterministic: the same
// inputs give the same bytes. `buildProfile` is pure; the steps live in scripts/build/.
// Usage: node scripts/build-profiles.ts   (run from the repo root; mise run data:build)
import {
  type CountryProfile,
  countryProfile,
  PROFILE_SCHEMA_VERSION,
} from "../src/schema/profile.ts";
import type { Withheld } from "./build/cross-check.ts";
import {
  loadEditorialNotes,
  loadNames,
  loadRaw,
  writeProfiles,
  writeReport,
} from "./build/io.ts";
import { buildMeasures } from "./build/measures.ts";
import { buildPolitics } from "./build/politics.ts";
import { buildRankings } from "./build/rankings.ts";
import { buildSectorShares } from "./build/sectors.ts";
import { BuildError, type RawCountry } from "./build/shared.ts";
import { unusedEditorialInputs } from "./build/unused-inputs.ts";
import { checkAgainstMap, loadCountries, publishedIso3 } from "./countries.ts";
import { eligibilityErrors } from "./eligibility/check.ts";
import { loadEligibility } from "./eligibility/schema.ts";
import { loadRegistry } from "./validate/registry.ts";
import { validateProfile } from "./validate.ts";

/** Same window as the validator: economy and trade facts may be at most 3 years old. */
const MAX_AGE_YEARS = 3;

/** A profile, and the values that were measured but left out of it (see `Withheld`). */
type BuiltProfile = { profile: CountryProfile; withheld: Withheld[] };

/**
 * Builds one profile from the raw snapshots. `asOf` (ISO date) becomes `generatedAt`.
 * Throws BuildError when GDP, population or trade have no data in the freshness window, or
 * when a human note or sign-off no longer describes the data. A trade figure whose sources
 * contradict each other by more than 50 % is left out of the profile and listed in `withheld`.
 */
export function buildProfileWithReport(
  raw: RawCountry,
  asOf: string,
): BuiltProfile {
  const iso3 = raw.worldbank.iso3;
  const sameCountry = [raw.imf, raw.comtrade, raw.owid, raw.wikidata].every(
    (snapshot) => snapshot.iso3 === iso3,
  );
  if (!sameCountry)
    throw new BuildError(`${iso3} : snapshots de pays différents`);
  const nameFr = raw.names[iso3];
  if (!nameFr) throw new BuildError(`${iso3} : nom français absent`);
  const year = Number(asOf.slice(0, 4));
  const minYear = year - MAX_AGE_YEARS;

  const { facts, withheld } = buildMeasures(raw, minYear, year);
  const profile = countryProfile.parse({
    schemaVersion: PROFILE_SCHEMA_VERSION,
    iso3,
    nameFr,
    generatedAt: asOf,
    economy: {
      ...facts,
      ...buildRankings(raw, facts),
      sectorShares: buildSectorShares(raw, minYear, year),
    },
    politics: buildPolitics(raw, year),
  });
  return { profile, withheld };
}

/** The profile alone, for callers that do not need the report. */
export const buildProfile = (raw: RawCountry, asOf: string): CountryProfile =>
  buildProfileWithReport(raw, asOf).profile;

/** Loads every snapshot; a country whose snapshot cannot be read is reported, not skipped. */
function loadAllRaw(root: string, iso3s: readonly string[]) {
  const names = loadNames(root);
  const notes = loadEditorialNotes(root);
  const raws: RawCountry[] = [];
  const errors: string[] = [];
  for (const iso3 of iso3s) {
    try {
      raws.push(loadRaw(root, iso3, names, notes));
    } catch (e) {
      errors.push(`${iso3} : snapshot illisible (${(e as Error).message})`);
    }
  }
  return { raws, errors };
}

/** Latest retrieval date of all snapshots: the date the fiches are "as of". */
const latestRetrievalDate = (raws: readonly RawCountry[]): string | undefined =>
  raws
    .flatMap((r) => [
      r.worldbank.retrievedAt,
      r.imf.retrievedAt,
      r.comtrade.retrievedAt,
      r.owid.retrievedAt,
      r.wikidata.retrievedAt,
    ])
    .sort()
    .at(-1);

/** Builds and validates every profile; the errors of all countries are collected. */
function buildValidProfiles(
  raws: readonly RawCountry[],
  asOf: string,
  root: string,
) {
  const registry = loadRegistry(root);
  const profiles: CountryProfile[] = [];
  const withheld: Withheld[] = [];
  const errors: string[] = [];
  for (const raw of raws) {
    try {
      const built = buildProfileWithReport(raw, asOf);
      const problems = validateProfile(built.profile, registry);
      if (problems.length > 0)
        errors.push(...problems.map((m) => `${built.profile.iso3} : ${m}`));
      else {
        profiles.push(built.profile);
        withheld.push(...built.withheld);
      }
    } catch (e) {
      if (!(e instanceof BuildError)) throw e;
      errors.push(e.message);
    }
  }
  return { profiles, withheld, errors };
}

/** The countries that get a fiche, or the errors of a registry that is invalid, lists a country missing from the map or publishes one that is not eligible. */
function registeredIso3(root: string): { iso3s: string[]; errors: string[] } {
  try {
    const countries = loadCountries(root);
    const errors = [
      ...checkAgainstMap(countries, loadNames(root)),
      ...eligibilityErrors(root),
    ];
    return { iso3s: publishedIso3(countries), errors };
  } catch (e) {
    return { iso3s: [], errors: [(e as Error).message] };
  }
}

/**
 * Builds all profiles and the index, then writes them. Nothing is written if any country
 * fails or any profile fails `validate`: the caller gets the list of errors.
 * `asOf` is the latest retrieval date of the snapshots.
 */
export function buildAll(root: string): string[] {
  const registered = registeredIso3(root);
  if (registered.errors.length > 0) return registered.errors;

  const { raws, errors: loadErrors } = loadAllRaw(root, registered.iso3s);
  const asOf = latestRetrievalDate(raws);
  if (asOf === undefined) return [...loadErrors, "aucun snapshot"];

  const {
    profiles,
    withheld,
    errors: buildErrors,
  } = buildValidProfiles(raws, asOf, root);
  const errors = [
    ...loadErrors,
    ...buildErrors,
    ...unusedEditorialInputs(root, profiles),
  ];
  if (errors.length > 0) return errors;

  writeProfiles(root, profiles, asOf, loadEligibility(root).withheld);
  writeReport(root, withheld);
  console.log(`build-profiles : ${profiles.length} fiche(s), asOf ${asOf}`);
  for (const w of withheld)
    console.log(
      `  non publié : ${w.noteKey}, écart de ${w.deltaPct} % (voir data/build-report.json)`,
    );
  return [];
}

if (import.meta.main) {
  const errors = buildAll(".");
  if (errors.length > 0) {
    for (const e of errors) console.error(`  - ${e}`);
    console.error(
      `build-profiles : ${errors.length} erreur(s), rien n'a été écrit`,
    );
    process.exit(1);
  }
}
