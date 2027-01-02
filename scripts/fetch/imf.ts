// Fetches IMF DataMapper indicators (public API, no key) and snapshots them to
// data/raw/imf/<iso3>.json. Usage: node scripts/fetch/imf.ts [ISO3...]
import { z } from "zod";
import {
  type FetchFn,
  fetchJson,
  type Observation,
  observation,
  parseIso3Args,
  sortDesc,
  today,
  writeSnapshots,
} from "./common.ts";

/** Unités vérifiées sur https://www.imf.org/external/datamapper/api/v1/indicators */
export const IMF_INDICATORS = {
  gdp: {
    id: "NGDPD",
    unit: "Billions of U.S. dollars",
    multiplier: 1e9,
    targetUnit: "USD",
  },
  population: {
    id: "LP",
    unit: "Millions of people",
    multiplier: 1e6,
    targetUnit: "personnes",
  },
} as const;
export type ImfKey = keyof typeof IMF_INDICATORS;
const IMF_KEYS = ["gdp", "population"] as const;

export const imfSnapshot = z.strictObject({
  sourceId: z.literal("imf"),
  iso3: z.string().regex(/^[A-Z]{3}$/),
  retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  indicators: z.partialRecord(
    z.enum(IMF_KEYS),
    z.strictObject({
      indicatorId: z.string(),
      unit: z.string(),
      /** Édition du WEO qui a produit la série, ex. « World Economic Outlook (October 2026) ». */
      vintage: z.string(),
      queryUrl: z.string().url(),
      observations: z.array(observation).min(1),
    }),
  ),
});
export type ImfSnapshot = z.infer<typeof imfSnapshot>;

/** La réponse contient tous les pays quel que soit le code demandé : on ne garde que le pays voulu. */
export const imfQueryUrl = (indicatorId: string, iso3: string): string =>
  `https://www.imf.org/external/datamapper/api/v1/${indicatorId}/${iso3}`;

export const IMF_METADATA_URL =
  "https://www.imf.org/external/datamapper/api/v1/indicators";

const metadataResponse = z.looseObject({
  indicators: z.record(
    z.string(),
    z.looseObject({
      unit: z.string().nullish(),
      source: z.string().nullish(),
    }),
  ),
});

export type ImfMeta = Record<ImfKey, { unit: string; vintage: string }>;

/** Année de l'édition du WEO, lue dans « World Economic Outlook (October 2026) ». */
export const vintageYear = (vintage: string): number => {
  const m = /\((?:April|October) (\d{4})\)/.exec(vintage);
  if (m?.[1] === undefined)
    throw new Error(`FMI : édition du WEO illisible (« ${vintage} »)`);
  return Number(m[1]);
};

/** Lit l'unité et l'édition de chaque indicateur ; lève si l'unité n'est plus celle du multiplicateur. */
export function parseImfMetadata(body: unknown): ImfMeta {
  const { indicators } = metadataResponse.parse(body);
  const meta = {} as ImfMeta;
  for (const key of IMF_KEYS) {
    const def = IMF_INDICATORS[key];
    const ind = indicators[def.id];
    if (ind?.unit !== def.unit)
      throw new Error(
        `FMI : unité de ${def.id} « ${ind?.unit} », « ${def.unit} » attendue`,
      );
    if (ind.source == null)
      throw new Error(`FMI : édition de ${def.id} absente`);
    vintageYear(ind.source);
    meta[key] = { unit: ind.unit, vintage: ind.source };
  }
  return meta;
}

// L'API ajoute une entrée parasite `"": null` dans `values`.
const yearly = z.record(z.string(), z.number().finite());
const response = z.looseObject({
  values: z.record(
    z.string(),
    z.record(z.string(), yearly.nullable()).nullable(),
  ),
});

export function parseImf(
  body: unknown,
  expected: { iso3: string; indicatorId: string },
): Observation[] {
  const { values } = response.parse(body);
  const byCountry = values[expected.indicatorId];
  if (byCountry === undefined || byCountry === null)
    throw new Error(`FMI : indicateur ${expected.indicatorId} absent`);
  const byYear = byCountry[expected.iso3];
  if (byYear === undefined || byYear === null)
    throw new Error(`FMI : pays ${expected.iso3} absent`);
  const obs = Object.entries(byYear).map(([y, value]) => ({
    year: Number(y),
    value,
  }));
  if (obs.length === 0 || obs.some((o) => !Number.isInteger(o.year)))
    throw new Error(`FMI : série invalide pour ${expected.iso3}`);
  return sortDesc(obs);
}

export async function fetchImfCountry(
  fetchFn: FetchFn,
  iso3: string,
  retrievedAt: string,
  meta: ImfMeta,
  keys: readonly ImfKey[] = IMF_KEYS,
): Promise<ImfSnapshot> {
  const out: ImfSnapshot["indicators"] = {};
  for (const key of keys) {
    const indicatorId = IMF_INDICATORS[key].id;
    const { unit, vintage } = meta[key];
    const queryUrl = imfQueryUrl(indicatorId, iso3);
    const observations = parseImf(await fetchJson(fetchFn, queryUrl), {
      iso3,
      indicatorId,
    });
    out[key] = { indicatorId, unit, vintage, queryUrl, observations };
  }
  return { sourceId: "imf", iso3, retrievedAt, indicators: out };
}

/**
 * Valeur du FMI pour exactement `refYear`, convertie en USD ou en personnes.
 * `undefined` si l'année manque (on ne prend jamais une autre année) ou si elle est
 * une projection : le DataMapper mêle valeurs observées et projections sans les
 * marquer, donc toute année >= l'année de l'édition du WEO est refusée (le WEO
 * d'octobre 2026 ne porte des valeurs observées que jusqu'en 2025).
 */
export function alignImf(
  snapshot: ImfSnapshot,
  key: ImfKey,
  refYear: number,
): { refYear: number; value: number } | undefined {
  const ind = snapshot.indicators[key];
  if (ind === undefined) return undefined;
  if (refYear >= vintageYear(ind.vintage)) return undefined;
  const o = ind.observations.find((x) => x.year === refYear);
  if (o === undefined || o.value === null) return undefined;
  return {
    refYear,
    value: Math.round(o.value * IMF_INDICATORS[key].multiplier),
  };
}

/** Récupère tous les pays puis écrit les snapshots ; une erreur n'en écrase aucun. */
export async function refreshImf(
  fetchFn: FetchFn,
  iso3s: readonly string[],
  retrievedAt: string,
  dir: string,
): Promise<void> {
  const meta = parseImfMetadata(await fetchJson(fetchFn, IMF_METADATA_URL));
  const files = [];
  for (const iso3 of iso3s) {
    files.push({
      iso3,
      data: await fetchImfCountry(fetchFn, iso3, retrievedAt, meta),
    });
  }
  await writeSnapshots(dir, files);
}

if (import.meta.main) {
  const iso3s = parseIso3Args(process.argv.slice(2));
  refreshImf(fetch, iso3s, today(), "data/raw/imf").then(
    () => console.log(`FMI : ${iso3s.length} snapshot(s) écrit(s)`),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
