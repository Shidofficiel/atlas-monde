// The facts a fiche cannot give, with the reason and the source that was checked. The reasons
// are fixed templates filled with measured numbers: never a guessed cause.
import type { Absent } from "../../src/schema/profile.ts";
import type { Withheld } from "./cross-check.ts";
import { percent } from "./gap-note.ts";

/** Where the absence was checked: the source and the query that would have given the figure. */
export type AbsenceSource = Pick<
  Absent,
  "sourceId" | "queryUrl" | "humanUrl" | "retrievedAt"
>;

/** The two sources contradict each other by more than 50 % and no human has reviewed it. */
export function withheldFact(
  withheld: Withheld,
  source: AbsenceSource,
): Absent {
  return {
    kind: "absent",
    ...source,
    reason: `les deux sources se contredisent trop (écart de ${percent(withheld.deltaPct)})`,
  };
}

/** The World Bank has no sector shares for a recent year; `lastYear` is the newest it has, if any. */
export function sectorsTooOldFact(
  source: AbsenceSource,
  lastYear: number | undefined,
): Absent {
  return {
    kind: "absent",
    ...source,
    reason:
      "la Banque mondiale n'a pas publié de parts récentes pour les trois secteurs (agriculture, industrie, services)",
    ...(lastYear === undefined ? {} : { lastYear }),
  };
}
