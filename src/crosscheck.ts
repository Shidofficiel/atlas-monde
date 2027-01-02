export type CrossCheckResult = {
  /** Écart relatif à la valeur primaire, en % (toujours positif ou nul). */
  deltaPct: number;
  tolerancePct: number;
  status: "ok" | "divergent";
};

const fail = (name: string, v: number): never => {
  throw new RangeError(`crossCheck : ${name} invalide (${v})`);
};

/**
 * Compare la valeur d'une source secondaire `b` à la valeur primaire `a`.
 * L'écart est `|b - a| / a * 100` (même formule que `scripts/validate.ts`) ;
 * il est `ok` s'il ne dépasse pas `tolPct`, sinon `divergent`.
 * Le statut n'est qu'un constat : une note humaine reste obligatoire si `divergent`.
 */
export function crossCheck(
  a: number,
  b: number,
  tolPct: number,
): CrossCheckResult {
  if (!Number.isFinite(a) || a <= 0) fail("valeur primaire", a);
  if (!Number.isFinite(b)) fail("valeur secondaire", b);
  if (!Number.isFinite(tolPct) || tolPct <= 0) fail("tolérance", tolPct);
  // Multiplier avant de diviser : (7 / 100) * 100 vaut 7.000000000000001.
  const deltaPct = (Math.abs(b - a) * 100) / a;
  return {
    deltaPct,
    tolerancePct: tolPct,
    status: deltaPct <= tolPct ? "ok" : "divergent",
  };
}
