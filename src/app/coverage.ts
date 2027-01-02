import { z } from "zod";

const coverageIndex = z.object({
  countries: z.array(z.object({ iso3: z.string() })),
});

/**
 * ISO3 des pays qui ont une fiche, lus dans `data/countries/index.json`.
 * `null` quand l'index est absent ou illisible : la couverture est alors inconnue.
 */
export async function loadCoverage(
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<ReadonlySet<string> | null> {
  try {
    const response = await fetchFn(`${base}data/countries/index.json`);
    if (!response.ok) return null;
    const index = coverageIndex.parse(await response.json());
    return new Set(index.countries.map((country) => country.iso3));
  } catch {
    return null;
  }
}
