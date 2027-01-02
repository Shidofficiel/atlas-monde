// Compares a figure with a second source and turns the gap into a cross-check: status,
// rounded gap and, for a divergence, its note: written by a human, or filled from a template.
import { crossCheck } from "../../src/crosscheck.ts";
import type { CrossCheck } from "../../src/schema/profile.ts";
import { type GapSide, gapNote } from "./gap-note.ts";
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

/** Above this gap (in %) no template is enough: a human must have reviewed the figure. */
const TEMPLATE_MAX_GAP_PCT = 50;

const SIGN_OFF_HINT =
  'ajouter { "refYear", "deltaPct", "reviewedAt" } dans « acknowledged » de data/editorial-notes.json après relecture';

type Gap = { deltaPct: number; refYear: number; tolerancePct: number };

/** A note written by a human: it must still describe the gap the data gives today. */
function humanNote(
  noteKey: string,
  editorial: { refYear: number; deltaPct: number; note: string },
  gap: Gap,
): string {
  if (editorial.refYear !== gap.refYear || editorial.deltaPct !== gap.deltaPct)
    throw new BuildError(
      `${noteKey} : la note décrit ${editorial.deltaPct} % en ${editorial.refYear}, les données donnent ${gap.deltaPct} % en ${gap.refYear} : relire la note`,
    );
  return editorial.note;
}

/** A human's sign-off on a gap above the template limit: required, and tied to that gap. */
function checkSignOff(noteKey: string, gap: Gap, notes: EditorialNotes): void {
  const signOff = notes.acknowledged[noteKey];
  if (!signOff)
    throw new BuildError(
      `${noteKey} : écart de ${gap.deltaPct} % en ${gap.refYear} (plus de ${TEMPLATE_MAX_GAP_PCT} %) à valider, valeur non publiée : ${SIGN_OFF_HINT}`,
    );
  if (signOff.refYear !== gap.refYear || signOff.deltaPct !== gap.deltaPct)
    throw new BuildError(
      `${noteKey} : la relecture décrit ${signOff.deltaPct} % en ${signOff.refYear}, les données donnent ${gap.deltaPct} % en ${gap.refYear} : relire l'écart`,
    );
}

/**
 * The note that goes with a cross-check, or undefined when the sources agree. A human note
 * always comes first. Otherwise the template describes a gap up to 50 %; a larger one is only
 * published once a human has signed it off.
 */
function noteFor(
  noteKey: string,
  status: CrossCheck["status"],
  gap: Gap,
  notes: EditorialNotes,
  describe: () => string,
): string | undefined {
  const editorial = notes.crosscheck[noteKey];
  const signedOff = notes.acknowledged[noteKey];
  if (status === "ok") {
    if (editorial || signedOff)
      throw new BuildError(
        `${noteKey} : écart ok (${gap.deltaPct} %) mais une entrée existe dans data/editorial-notes.json : la supprimer`,
      );
    return undefined;
  }
  if (editorial) {
    if (signedOff)
      throw new BuildError(
        `${noteKey} : relecture inutile, une note humaine existe déjà : la supprimer`,
      );
    return humanNote(noteKey, editorial, gap);
  }
  if (gap.deltaPct > TEMPLATE_MAX_GAP_PCT) checkSignOff(noteKey, gap, notes);
  else if (signedOff)
    throw new BuildError(
      `${noteKey} : relecture inutile, l'écart (${gap.deltaPct} %) ne dépasse pas ${TEMPLATE_MAX_GAP_PCT} % : la supprimer`,
    );
  return describe();
}

/** Compares two values, rounds the gap like the validator expects and attaches its note. */
export function compareSources(
  iso3: string,
  key: CrossKey,
  primary: GapSide,
  secondary: GapSide,
  refYear: number,
  notes: EditorialNotes,
): CrossCheck {
  const tolerancePct = TOLERANCE_PCT[key];
  const deltaPct = round2(
    crossCheck(primary.value, secondary.value, tolerancePct).deltaPct,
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
  const gap = { deltaPct, refYear, tolerancePct };
  const note = noteFor(`${iso3}.${key}`, status, gap, notes, () =>
    gapNote({ key, ...gap, primary, secondary }),
  );
  return note === undefined ? check : { ...check, note };
}
