import { z } from "zod";
import { type Withheld, withheldEntry } from "../schema/withheld.ts";

const catalogIndex = z.object({
  countries: z.array(z.object({ iso3: z.string() })),
  withheld: z.array(z.unknown()).default([]),
});

/** Ce que l'index des fiches dit de la couverture. */
export type Catalog = {
  /** ISO3 des pays qui ont une fiche ; `null` quand l'index est absent ou illisible. */
  coverage: ReadonlySet<string> | null;
  /** Les pays vérifiés et retenus, avec leur raison sourcée. */
  withheld: Withheld;
};

const UNKNOWN: Catalog = { coverage: null, withheld: new Map() };

/**
 * Lit `data/countries/index.json`. Une entrée de `withheld` illisible est ignorée : ce pays
 * aura le message simple « pas encore de fiche », sans rien inventer.
 */
export async function loadCatalog(
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<Catalog> {
  try {
    const response = await fetchFn(`${base}data/countries/index.json`);
    if (!response.ok) return UNKNOWN;
    const index = catalogIndex.parse(await response.json());
    const entries = index.withheld.flatMap((raw) => {
      const parsed = withheldEntry.safeParse(raw);
      return parsed.success ? [parsed.data] : [];
    });
    return {
      coverage: new Set(index.countries.map((country) => country.iso3)),
      withheld: new Map(entries.map((entry) => [entry.iso3, entry])),
    };
  } catch {
    return UNKNOWN;
  }
}
