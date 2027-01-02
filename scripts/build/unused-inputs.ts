// Editorial inputs (notes, sign-offs, overrides) that no fiche uses any more.
import {
  type CountryProfile,
  type CrossCheck,
  isAbsent,
} from "../../src/schema/profile.ts";
import { loadOverrides, OVERRIDABLE_FIELDS } from "../reference.ts";
import { loadEditorialNotes } from "./io.ts";
import type { CrossKey } from "./shared.ts";

/** The cross-check of a figure, or undefined when the fiche has none (or withholds the figure). */
function crossCheckOf(
  profiles: readonly CountryProfile[],
  key: string,
): CrossCheck | undefined {
  const [iso3, indicator] = key.split(".") as [string, CrossKey];
  const fact = profiles.find((p) => p.iso3 === iso3)?.economy[indicator];
  return fact === undefined || isAbsent(fact) ? undefined : fact.crossCheck;
}

/** Editorial inputs must describe something that exists: a typo or a removed country is an error. */
export function unusedEditorialInputs(
  root: string,
  profiles: readonly CountryProfile[],
): string[] {
  const errors: string[] = [];
  const notes = loadEditorialNotes(root);
  for (const key of Object.keys(notes.crosscheck))
    if (crossCheckOf(profiles, key)?.status !== "divergent")
      errors.push(`${key} : note inutilisée dans data/editorial-notes.json`);
  for (const key of Object.keys(notes.acknowledged))
    if (crossCheckOf(profiles, key)?.status !== "divergent")
      errors.push(
        `${key} : relecture inutilisée dans data/editorial-notes.json`,
      );
  const overrides = loadOverrides(root);
  for (const field of OVERRIDABLE_FIELDS)
    for (const iso3 of Object.keys(overrides[field]))
      if (!profiles.some((p) => p.iso3 === iso3))
        errors.push(
          `${iso3} : surcharge (${field}) inutilisée dans data/editorial-overrides.json`,
        );
  return errors;
}
