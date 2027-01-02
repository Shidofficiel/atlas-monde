import type { Measure } from "../../src/schema/profile.ts";
import type { CrosscheckConfig } from "../../src/schema/registry.ts";

/** Marge d'arrondi admise sur le `deltaPct` stocké (points de pourcentage). */
const DELTA_ROUNDING = 0.05;

/** Un chiffre recoupable : son chemin dans la fiche, le nom de son indicateur et sa valeur. */
export type MeasureAt = { path: string; indicator: string; measure: Measure };

/**
 * Vérifie le recoupement d'un chiffre contre la configuration, en recalculant
 * l'écart, le statut et la confiance au lieu de croire la fiche.
 */
export function checkCrossCheck(
  { path, indicator, measure }: MeasureAt,
  config: CrosscheckConfig,
): string[] {
  const crossCheck = measure.crossCheck;
  if (!crossCheck) {
    return measure.confidence === "moyenne"
      ? []
      : [
          `${path}.confidence : « moyenne » attendue sans recoupement, reçu « ${measure.confidence} »`,
        ];
  }
  const expected = (
    config.indicators as Record<
      string,
      CrosscheckConfig["indicators"]["gdp"] | undefined
    >
  )[indicator];
  if (!expected) {
    return [
      `${path}.crossCheck : aucun recoupement configuré pour « ${indicator} »`,
    ];
  }

  const errors: string[] = [];
  if (measure.sourceId !== expected.primary) {
    errors.push(
      `${path}.sourceId : source primaire attendue « ${expected.primary} »`,
    );
  }
  if (crossCheck.sourceId !== expected.secondary) {
    errors.push(
      `${path}.crossCheck.sourceId : source de recoupement attendue « ${expected.secondary} »`,
    );
  }
  if (crossCheck.tolerancePct !== expected.tolerancePct) {
    errors.push(
      `${path}.crossCheck.tolerancePct : tolérance attendue ${expected.tolerancePct} %, reçu ${crossCheck.tolerancePct} %`,
    );
  }
  if (crossCheck.refYear !== measure.refYear) {
    errors.push(
      `${path}.crossCheck.refYear : la même année de référence est requise (${measure.refYear})`,
    );
  }

  const delta = relativeDeltaPct(measure.value, crossCheck.value);
  if (Math.abs(delta - crossCheck.deltaPct) > DELTA_ROUNDING) {
    errors.push(
      `${path}.crossCheck.deltaPct : écart recalculé ${delta.toFixed(2)} %, reçu ${crossCheck.deltaPct} %`,
    );
  }
  const expectedStatus =
    crossCheck.deltaPct <= expected.tolerancePct ? "ok" : "divergent";
  if (crossCheck.status !== expectedStatus) {
    errors.push(
      `${path}.crossCheck.status : statut « ${expectedStatus} » attendu (écart ${crossCheck.deltaPct} %, tolérance ${expected.tolerancePct} %)`,
    );
  }
  const expectedConfidence = crossCheck.status === "ok" ? "élevée" : "faible";
  if (measure.confidence !== expectedConfidence) {
    errors.push(
      `${path}.confidence : « ${expectedConfidence} » attendue avec un recoupement ${crossCheck.status}, reçu « ${measure.confidence} »`,
    );
  }
  return errors;
}

/** Écart relatif à la source primaire, en pourcentage. */
function relativeDeltaPct(primary: number, secondary: number): number {
  return primary === 0
    ? Number.POSITIVE_INFINITY
    : (Math.abs(secondary - primary) / primary) * 100;
}
