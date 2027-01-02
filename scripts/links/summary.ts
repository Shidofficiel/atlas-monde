import type { LinkResult } from "./check-url.ts";

type Scope = {
  /** Étendue du contrôle, par exemple « complet » ou « depuis origin/main ». */
  scope: string;
  /** Liens connus et inchangés, laissés de côté par `--changed-since`. */
  unchanged?: number | undefined;
};

/** Une ligne de bilan : combien de liens, combien d'avertissements et d'erreurs. */
export function summarize(
  results: LinkResult[],
  { scope, unchanged }: Scope,
): string {
  const count = (status: LinkResult["status"]) =>
    results.filter((r) => r.status === status).length;
  const line = `check-links (${scope}) : ${results.length} lien(s), ${count("ok")} ok, ${count("warn")} avertissement(s), ${count("fail")} erreur(s)`;
  return unchanged === undefined
    ? line
    : `${line} ; ${unchanged} lien(s) inchangé(s) non testé(s)`;
}
