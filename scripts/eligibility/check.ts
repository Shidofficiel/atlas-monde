// The registry must agree with data/eligibility.json: a country gets a fiche only when it is
// eligible, and the reason the registry gives for a withheld country must still be the true one.
import { loadNames } from "../build/io.ts";
import { type Country, loadCountries } from "../countries.ts";
import {
  ELIGIBILITY_PATH,
  type EligibilityFile,
  loadEligibility,
} from "./schema.ts";

const REGISTRY = "data/countries.json";

/** The countries that cannot get a fiche today, each with the reason and where to fix it. */
export function checkPublishable(
  iso3s: readonly string[],
  file: EligibilityFile,
): string[] {
  return iso3s.flatMap((iso3) => {
    const entry = file.withheld[iso3];
    if (entry !== undefined)
      return `${iso3} : pas de fiche possible (${entry.sentence}) : le passer en withheld dans ${REGISTRY}`;
    if (!file.eligible.includes(iso3))
      return `${iso3} : absent de ${ELIGIBILITY_PATH} : lancer mise run eligibility`;
    return [];
  });
}

function checkWithheld(iso3: string, reason: string, file: EligibilityFile) {
  const entry = file.withheld[iso3];
  if (entry === undefined)
    return file.eligible.includes(iso3)
      ? [
          `${iso3} : retenu dans ${REGISTRY} (${reason}) mais éligible : le publier ou relancer mise run eligibility`,
        ]
      : [
          `${iso3} : absent de ${ELIGIBILITY_PATH} : lancer mise run eligibility`,
        ];
  return entry.reason === reason
    ? []
    : [
        `${iso3} : raison « ${reason} » dans ${REGISTRY}, « ${entry.reason} » dans ${ELIGIBILITY_PATH} : mettre le registre à jour`,
      ];
}

/** Every mismatch between the registry, the eligibility file and the countries of the map. */
export function checkRegistry(
  countries: readonly Country[],
  file: EligibilityFile,
  mapIso3: Iterable<string>,
): string[] {
  const onMap = new Set(mapIso3);
  const classified = [...file.eligible, ...Object.keys(file.withheld)];
  const errors = [
    ...countries.flatMap((c) =>
      "status" in c
        ? checkWithheld(c.iso3, c.reason, file)
        : checkPublishable([c.iso3], file),
    ),
    ...[...onMap]
      .filter((iso3) => !classified.includes(iso3))
      .map(
        (iso3) =>
          `${iso3} : absent de ${ELIGIBILITY_PATH} : lancer mise run eligibility`,
      ),
    ...classified
      .filter((iso3) => !onMap.has(iso3))
      .map(
        (iso3) =>
          `${iso3} : absent de la carte, à retirer de ${ELIGIBILITY_PATH}`,
      ),
  ];
  return [...new Set(errors)];
}

/** `checkRegistry` on the files under `root`; an unreadable or invalid file is an error, not a crash. */
export function eligibilityErrors(root: string): string[] {
  try {
    return checkRegistry(
      loadCountries(root),
      loadEligibility(root),
      Object.keys(loadNames(root)),
    );
  } catch (e) {
    return [(e as Error).message];
  }
}
