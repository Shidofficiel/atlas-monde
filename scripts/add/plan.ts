// What `data:add` will do, decided before any network call: which of the requested countries
// get a fiche, and why the others cannot. Pure: it reads nothing, writes nothing.
import { type Country, publishedIso3 } from "../countries.ts";
import type { EligibilityFile } from "../eligibility/schema.ts";

export type AddPlan = {
  /** Countries to fetch and publish. */
  toAdd: string[];
  /** Requested countries that already have a fiche: left alone. */
  alreadyPublished: string[];
  /** Why the request cannot go on. Any problem stops everything: nothing is written. */
  problems: string[];
};

/** A country the eligibility check withholds: the sourced reason, and the registry line to keep it on record. */
function refusal(iso3: string, file: EligibilityFile, listed: boolean): string {
  const entry = file.withheld[iso3];
  if (entry === undefined)
    return `${iso3} : absent de data/eligibility.json : lancer mise run eligibility`;
  const line = JSON.stringify({
    iso3,
    status: "withheld",
    reason: entry.reason,
  });
  const proposal = listed
    ? ""
    : `\n    pour le garder en mémoire, ajouter à data/countries.json : ${line}`;
  return `${iso3} : pas de fiche possible. ${entry.sentence} Source : ${entry.source}, vérifié le ${entry.checkedAt} : ${entry.queryUrl}${proposal}`;
}

/** Sorts the requested ISO3 codes into the ones to add, the ones to skip and the problems. */
export function planAdd(
  requested: readonly string[],
  countries: readonly Country[],
  file: EligibilityFile,
  names: Readonly<Record<string, string>>,
): AddPlan {
  const published = new Set(publishedIso3(countries));
  const listed = new Set(countries.map((c) => c.iso3));
  const plan: AddPlan = { toAdd: [], alreadyPublished: [], problems: [] };
  for (const iso3 of new Set(requested)) {
    if (!/^[A-Z]{3}$/.test(iso3))
      plan.problems.push(
        `${iso3} : code ISO3 invalide (trois lettres majuscules)`,
      );
    else if (names[iso3] === undefined)
      plan.problems.push(`${iso3} : absent de la carte Natural Earth`);
    else if (published.has(iso3)) plan.alreadyPublished.push(iso3);
    else if (file.eligible.includes(iso3)) plan.toAdd.push(iso3);
    else plan.problems.push(refusal(iso3, file, listed.has(iso3)));
  }
  return plan;
}
