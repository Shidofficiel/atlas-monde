import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { loadCountries, publishedIso3 } from "../countries.ts";

export type FetchFn = (input: string) => Promise<Response>;

/** Generic identification for the public APIs that ask for one (Wikimedia): no personal details. */
export const USER_AGENT =
  "atlas-monde-data-fetch/1.0 (educational open-source project)";

/** `fetch` that sends the generic User-Agent. */
export const genericFetch: FetchFn = (input) =>
  fetch(input, { headers: { "User-Agent": USER_AGENT } });

export const observation = z.strictObject({
  year: z.number().int(),
  value: z.number().finite().nullable(),
});
export type Observation = z.infer<typeof observation>;

/** Dernière année dont la valeur n'est pas nulle (les observations sont triées, la plus récente d'abord). */
export function latestNonNull(
  observations: readonly Observation[],
): { year: number; value: number } | undefined {
  for (const o of observations) {
    if (o.value !== null) return { year: o.year, value: o.value };
  }
  return undefined;
}

/** GET puis JSON. Toute réponse non 2xx ou non JSON lève une exception. */
export async function fetchJson(
  fetchFn: FetchFn,
  url: string,
): Promise<unknown> {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  try {
    return await res.json();
  } catch {
    throw new Error(`Réponse non JSON pour ${url}`);
  }
}

export const sortDesc = (obs: Observation[]): Observation[] =>
  obs.sort((x, y) => y.year - x.year);

/**
 * Écrit tous les fichiers ou aucun : chaque fichier est d'abord écrit sous un nom
 * temporaire, puis renommé. Appelée seulement une fois toutes les réponses reçues,
 * elle ne touche donc jamais un snapshot existant si une API a échoué.
 */
export async function writeSnapshots(
  dir: string,
  files: { iso3: string; data: unknown }[],
): Promise<void> {
  await mkdir(dir, { recursive: true });
  const staged: { tmp: string; target: string }[] = [];
  try {
    for (const f of files) {
      const target = join(dir, `${f.iso3}.json`);
      const tmp = `${target}.tmp`;
      staged.push({ tmp, target });
      await writeFile(tmp, `${JSON.stringify(f.data, null, 2)}\n`);
    }
    for (const s of staged) await rename(s.tmp, s.target);
  } finally {
    await Promise.all(staged.map((s) => rm(s.tmp, { force: true })));
  }
}

export const today = (): string => new Date().toISOString().slice(0, 10);

/** The ISO3 given on the command line, or else every country that gets a fiche (data/countries.json). */
export function parseIso3Args(args: string[]): string[] {
  const list = args.length > 0 ? args : publishedIso3(loadCountries());
  for (const c of list) {
    if (!/^[A-Z]{3}$/.test(c)) throw new Error(`ISO3 invalide : ${c}`);
  }
  return list;
}
