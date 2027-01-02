import type { Country } from "../geo/countries.ts";

export type SearchResult = {
  iso3: string;
  nameFr: string;
  /** `null` tant qu'on ne sait pas quels pays ont une fiche. */
  hasProfile: boolean | null;
};

type Coverage = ReadonlySet<string> | null;

/** Minuscules, sans accents ni ponctuation : « Côte d’Ivoire » devient « cote d ivoire ». */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** 0 : le nom commence par la saisie ; 1 : un de ses mots ; 2 : elle apparaît plus loin. */
function matchRank(name: string, query: string): number | null {
  if (name.startsWith(query)) return 0;
  if (name.includes(` ${query}`)) return 1;
  return name.includes(query) ? 2 : null;
}

/**
 * Prépare la recherche par nom français. Les pays avec fiche passent devant, puis
 * les meilleures correspondances, puis l'ordre alphabétique. Saisie vide : les pays avec fiche.
 */
export function createCountryFinder(
  countries: readonly Country[],
): (query: string, coverage: Coverage) => SearchResult[] {
  const entries = countries.map(({ iso3, nameFr }) => ({
    iso3,
    nameFr,
    searchable: normalizeText(nameFr),
  }));

  return (query, coverage) => {
    const wanted = normalizeText(query);
    const matches: { result: SearchResult; rank: number }[] = [];
    for (const { iso3, nameFr, searchable } of entries) {
      const hasProfile = coverage === null ? null : coverage.has(iso3);
      const rank = wanted === "" ? 0 : matchRank(searchable, wanted);
      if (rank === null) continue;
      if (wanted === "" && hasProfile !== true) continue;
      matches.push({ result: { iso3, nameFr, hasProfile }, rank });
    }
    return matches.sort(compareMatches).map(({ result }) => result);
  };
}

function compareMatches(
  a: { result: SearchResult; rank: number },
  b: { result: SearchResult; rank: number },
): number {
  const withProfileFirst =
    Number(b.result.hasProfile === true) - Number(a.result.hasProfile === true);
  return (
    withProfileFirst ||
    a.rank - b.rank ||
    a.result.nameFr.localeCompare(b.result.nameFr, "fr")
  );
}
