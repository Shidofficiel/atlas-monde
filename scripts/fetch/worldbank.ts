// Fetches World Bank indicators (public API, no key) and snapshots them to
// data/raw/worldbank/<iso3>.json. Usage: node scripts/fetch/worldbank.ts [ISO3...]
import { z } from "zod";
import {
  type FetchFn,
  fetchJson,
  latestNonNull,
  type Observation,
  observation,
  parseIso3Args,
  sortDesc,
  today,
  writeSnapshots,
} from "./common.ts";

export const WB_INDICATORS = {
  gdp: "NY.GDP.MKTP.CD",
  population: "SP.POP.TOTL",
  exportsGoods: "TX.VAL.MRCH.CD.WT",
  importsGoods: "TM.VAL.MRCH.CD.WT",
  agriShare: "NV.AGR.TOTL.ZS",
  industryShare: "NV.IND.TOTL.ZS",
  servicesShare: "NV.SRV.TOTL.ZS",
} as const;
export type WbKey = keyof typeof WB_INDICATORS;

export const wbSnapshot = z.strictObject({
  sourceId: z.literal("worldbank"),
  iso3: z.string().regex(/^[A-Z]{3}$/),
  retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  indicators: z.partialRecord(
    z.enum(Object.keys(WB_INDICATORS) as [WbKey, ...WbKey[]]),
    z.strictObject({
      indicatorId: z.string(),
      queryUrl: z.string().url(),
      observations: z.array(observation).min(1),
    }),
  ),
});
export type WbSnapshot = z.infer<typeof wbSnapshot>;

export const worldBankQueryUrl = (iso3: string, indicatorId: string): string =>
  `https://api.worldbank.org/v2/country/${iso3}/indicator/${indicatorId}?format=json&per_page=30`;

const row = z.looseObject({
  indicator: z.looseObject({ id: z.string() }),
  countryiso3code: z.string(),
  date: z.string().regex(/^\d{4}$/),
  value: z.number().finite().nullable(),
});
const okResponse = z.tuple([z.looseObject({}), z.array(row)]);
const errorResponse = z.tuple([
  z.looseObject({
    message: z.array(z.looseObject({ key: z.string(), value: z.string() })),
  }),
]);

/**
 * Valide une réponse de l'API et renvoie les observations (plus récente d'abord)
 * et la dernière année non nulle. Lève si la réponse est une erreur (l'API répond
 * parfois HTTP 200 avec un message), concerne un autre pays ou indicateur, ou n'a
 * aucune valeur.
 */
export function parseWorldBank(
  body: unknown,
  expected: { iso3: string; indicatorId: string },
): {
  observations: Observation[];
  latest: { year: number; value: number };
} {
  const err = errorResponse.safeParse(body);
  if (err.success) {
    const m = err.data[0].message.map((x) => `${x.key}: ${x.value}`).join("; ");
    throw new Error(`Banque mondiale : erreur de l'API (${m})`);
  }
  const rows = okResponse.parse(body)[1];
  for (const r of rows) {
    if (r.countryiso3code !== expected.iso3)
      throw new Error(
        `Banque mondiale : réponse pour ${r.countryiso3code}, ${expected.iso3} attendu`,
      );
    if (r.indicator.id !== expected.indicatorId)
      throw new Error(
        `Banque mondiale : indicateur ${r.indicator.id}, ${expected.indicatorId} attendu`,
      );
  }
  const observations = sortDesc(
    rows.map((r) => ({ year: Number(r.date), value: r.value })),
  );
  const latest = latestNonNull(observations);
  if (latest === undefined)
    throw new Error(
      `Banque mondiale : aucune valeur pour ${expected.iso3} ${expected.indicatorId}`,
    );
  return { observations, latest };
}

export async function fetchWorldBankCountry(
  fetchFn: FetchFn,
  iso3: string,
  retrievedAt: string,
  indicators: Partial<Record<WbKey, string>> = WB_INDICATORS,
): Promise<WbSnapshot> {
  const out: WbSnapshot["indicators"] = {};
  for (const [key, indicatorId] of Object.entries(indicators) as [
    WbKey,
    string,
  ][]) {
    const queryUrl = worldBankQueryUrl(iso3, indicatorId);
    const { observations } = parseWorldBank(
      await fetchJson(fetchFn, queryUrl),
      {
        iso3,
        indicatorId,
      },
    );
    out[key] = { indicatorId, queryUrl, observations };
  }
  return { sourceId: "worldbank", iso3, retrievedAt, indicators: out };
}

/** Récupère tous les pays puis écrit les snapshots ; une erreur n'en écrase aucun. */
export async function refreshWorldBank(
  fetchFn: FetchFn,
  iso3s: readonly string[],
  retrievedAt: string,
  dir: string,
  indicators: Partial<Record<WbKey, string>> = WB_INDICATORS,
): Promise<void> {
  const files = [];
  for (const iso3 of iso3s) {
    files.push({
      iso3,
      data: await fetchWorldBankCountry(fetchFn, iso3, retrievedAt, indicators),
    });
  }
  await writeSnapshots(dir, files);
}

if (import.meta.main) {
  const iso3s = parseIso3Args(process.argv.slice(2));
  refreshWorldBank(fetch, iso3s, today(), "data/raw/worldbank").then(
    () => console.log(`Banque mondiale : ${iso3s.length} snapshot(s) écrit(s)`),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
