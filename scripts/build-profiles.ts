// Builds public/data/countries/<iso3>.json and index.json from the committed snapshots in
// data/raw (never from the network, never from hand-typed numbers). Deterministic: the same
// inputs give the same bytes. `buildProfile` is pure; the steps live in scripts/build/.
// Usage: node scripts/build-profiles.ts   (run from the repo root; mise run data:build)
import { type CountryProfile, countryProfile } from "../src/schema/profile.ts";
import {
  loadEditorialNotes,
  loadNames,
  loadRaw,
  writeProfiles,
} from "./build/io.ts";
import { buildMeasures, buildSectorShares } from "./build/measures.ts";
import { buildPolitics } from "./build/politics.ts";
import { buildRankings } from "./build/rankings.ts";
import { BuildError, type CrossKey, type RawCountry } from "./build/shared.ts";
import { checkAgainstMap, loadCountries, publishedIso3 } from "./countries.ts";
import { loadOverrides } from "./reference.ts";
import { loadRegistry } from "./validate/registry.ts";
import { validateProfile } from "./validate.ts";

/** Same window as the validator: economy and trade facts may be at most 3 years old. */
const MAX_AGE_YEARS = 3;

/**
 * Builds one profile from the raw snapshots. `asOf` (ISO date) becomes `generatedAt`.
 * Throws BuildError when a fact has no data in the freshness window or a divergence has
 * no human note.
 */
export function buildProfile(raw: RawCountry, asOf: string): CountryProfile {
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

  const measures = buildMeasures(raw, minYear, year);
  return countryProfile.parse({
    iso3,
    nameFr,
    generatedAt: asOf,
    economy: {
      ...measures,
      ...buildRankings(raw, measures),
      sectorShares: buildSectorShares(raw, minYear, year),
    },
    politics: buildPolitics(raw, year),
  });
}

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
  const errors: string[] = [];
  for (const raw of raws) {
    try {
      const profile = buildProfile(raw, asOf);
      const problems = validateProfile(profile, registry);
      if (problems.length > 0)
        errors.push(...problems.map((m) => `${profile.iso3} : ${m}`));
      else profiles.push(profile);
    } catch (e) {
      if (!(e instanceof BuildError)) throw e;
      errors.push(e.message);
    }
  }
  return { profiles, errors };
}

/** Editorial inputs must describe something that exists: a typo or a removed country is an error. */
function unusedEditorialInputs(
  root: string,
  profiles: readonly CountryProfile[],
): string[] {
  const errors: string[] = [];
  for (const key of Object.keys(loadEditorialNotes(root).crosscheck)) {
    const [iso3, indicator] = key.split(".") as [string, CrossKey];
    const profile = profiles.find((p) => p.iso3 === iso3);
    if (profile?.economy[indicator].crossCheck?.status !== "divergent")
      errors.push(`${key} : note inutilisée dans data/editorial-notes.json`);
  }
  for (const key of Object.keys(loadEditorialNotes(root).acknowledged)) {
    const [iso3, indicator] = key.split(".") as [string, CrossKey];
    const profile = profiles.find((p) => p.iso3 === iso3);
    if (profile?.economy[indicator].crossCheck?.status !== "divergent")
      errors.push(
        `${key} : relecture inutilisée dans data/editorial-notes.json`,
      );
  }
  for (const iso3 of Object.keys(loadOverrides(root).headOfGovernment)) {
    if (!profiles.some((p) => p.iso3 === iso3))
      errors.push(
        `${iso3} : surcharge inutilisée dans data/editorial-overrides.json`,
      );
  }
  return errors;
}

/** The countries that get a fiche, or the errors of a registry that is invalid or lists a country missing from the map. */
function registeredIso3(root: string): { iso3s: string[]; errors: string[] } {
  try {
    const countries = loadCountries(root);
    const errors = checkAgainstMap(countries, loadNames(root));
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

  const { profiles, errors: buildErrors } = buildValidProfiles(
    raws,
    asOf,
    root,
  );
  const errors = [
    ...loadErrors,
    ...buildErrors,
    ...unusedEditorialInputs(root, profiles),
  ];
  if (errors.length > 0) return errors;

  writeProfiles(root, profiles, asOf);
  console.log(`build-profiles : ${profiles.length} fiche(s), asOf ${asOf}`);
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
