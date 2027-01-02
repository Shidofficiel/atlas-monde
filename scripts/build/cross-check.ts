// Compares a figure with a second source and turns the gap into a cross-check: status,
// rounded gap and, for a divergence, the human note that explains it.
import { crossCheck } from "../../src/crosscheck.ts";
import type { CrossCheck } from "../../src/schema/profile.ts";
import {
  BuildError,
  type CrossKey,
  type EditorialNotes,
  round2,
} from "./shared.ts";

/** How far (in %) two sources may be apart before the figure is called divergent. */
const TOLERANCE_PCT: Record<CrossKey, number> = {
  gdp: 5,
  population: 3,
  exportsGoods: 10,
  importsGoods: 10,
};

type Secondary = { sourceId: string; queryUrl: string; value: number };

/**
 * The human note that goes with a cross-check. A divergence needs a note that still describes
 * it; a note on a figure that agrees is an error. Returns undefined when no note applies.
 */
function editorialNoteFor(
  noteKey: string,
  status: CrossCheck["status"],
  gap: { deltaPct: number; refYear: number; tolerancePct: number },
  notes: EditorialNotes,
): string | undefined {
  const editorial = notes.crosscheck[noteKey];
  const { deltaPct, refYear, tolerancePct } = gap;
  if (status === "ok") {
    if (editorial)
      throw new BuildError(
        `${noteKey} : écart ok (${deltaPct} %) mais une note existe dans data/editorial-notes.json : la supprimer`,
      );
    return undefined;
  }
  if (!editorial)
    throw new BuildError(
      `${noteKey} : écart divergent (${deltaPct} % > ${tolerancePct} %, ${refYear}) sans note dans data/editorial-notes.json`,
    );
  if (editorial.refYear !== refYear || editorial.deltaPct !== deltaPct)
    throw new BuildError(
      `${noteKey} : la note décrit ${editorial.deltaPct} % en ${editorial.refYear}, les données donnent ${deltaPct} % en ${refYear} : relire la note`,
    );
  return editorial.note;
}

/** Compares two values, rounds the gap like the validator expects and applies the human note. */
export function compareSources(
  iso3: string,
  key: CrossKey,
  primary: number,
  secondary: Secondary,
  refYear: number,
  notes: EditorialNotes,
): CrossCheck {
  const tolerancePct = TOLERANCE_PCT[key];
  const deltaPct = round2(
    crossCheck(primary, secondary.value, tolerancePct).deltaPct,
  );
  const status = deltaPct <= tolerancePct ? "ok" : "divergent";
  const check = {
    sourceId: secondary.sourceId,
    queryUrl: secondary.queryUrl,
    value: secondary.value,
    refYear,
    deltaPct,
    tolerancePct,
    status,
  } as const;
  const note = editorialNoteFor(
    `${iso3}.${key}`,
    status,
    { deltaPct, refYear, tolerancePct },
    notes,
  );
  return note === undefined ? check : { ...check, note };
}
