import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { countryProfile } from "../src/schema/profile.ts";
import { eligibilityErrors } from "./eligibility/check.ts";
import { checkCrossCheck } from "./validate/cross-check.ts";
import { checkAbsence, checkFact, collectFacts } from "./validate/facts.ts";
import { issueMessages } from "./validate/issues.ts";
import { loadRegistry, type Registry, readJson } from "./validate/registry.ts";

/** Valide une fiche déjà lue (JSON brut). Renvoie la liste des erreurs, vide si la fiche est valide. */
export function validateProfile(raw: unknown, registry: Registry): string[] {
  const parsed = countryProfile.safeParse(raw);
  if (!parsed.success) {
    return parsed.error.issues.flatMap((issue) => issueMessages(issue));
  }
  const profile = parsed.data;
  const { facts, absences, measures } = collectFacts(profile);
  return [
    ...facts.flatMap((fact) => checkFact(fact, profile.generatedAt, registry)),
    ...absences.flatMap((absence) =>
      checkAbsence(absence, profile.generatedAt, registry),
    ),
    ...measures.flatMap((measure) =>
      checkCrossCheck(measure, registry.crosscheck),
    ),
  ];
}

/** Valide le registre et toutes les fiches de `public/data/countries` sous `root`. */
export function validateAll(root: string): string[] {
  const registry = loadRegistry(root);
  const dir = join(root, "public/data/countries");
  const files = profileFiles(dir);
  const errors = [
    ...eligibilityErrors(root),
    ...files.flatMap((file) => validateFile(dir, file, registry)),
  ];
  console.log(
    `validate : ${files.length} fiche(s), ${registry.sourceIds.size} source(s)`,
  );
  return errors;
}

function profileFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".json") && file !== "index.json")
    .sort();
}

function validateFile(dir: string, file: string, registry: Registry): string[] {
  let raw: unknown;
  try {
    raw = readJson(join(dir, file));
  } catch {
    return [`${file} : JSON invalide`];
  }
  const errors = validateProfile(raw, registry).map(
    (error) => `${file} : ${error}`,
  );
  const iso3 = (raw as { iso3?: unknown } | null)?.iso3;
  if (iso3 !== file.replace(/\.json$/, "")) {
    errors.push(
      `${file} : iso3 « ${String(iso3)} » ne correspond pas au nom du fichier`,
    );
  }
  return errors;
}

if (import.meta.main) {
  const errors = validateAll(".");
  if (errors.length > 0) {
    for (const error of errors) console.error(`  - ${error}`);
    console.error(`validate : ${errors.length} erreur(s)`);
    process.exit(1);
  }
}
