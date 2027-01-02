// Fetches the V-Dem "Regimes of the World" classification as published by Our World in Data
// (political-regime.csv) and snapshots each country to data/raw/owid/<iso3>.json.
// Usage: node scripts/fetch/owid.ts [ISO3...]   (defaults to the countries of data/countries.json)
import { z } from "zod";
import {
  type FetchFn,
  genericFetch,
  parseIso3Args,
  today,
  writeSnapshots,
} from "./common.ts";

export const OWID_CSV_URL =
  "https://ourworldindata.org/grapher/political-regime.csv?v=1&csvType=full&useColumnShortNames=true";
export const OWID_METADATA_URL =
  "https://ourworldindata.org/grapher/political-regime.metadata.json?v=1&csvType=full&useColumnShortNames=true";
/** Years of history kept per country in the snapshot (the latest one is what is displayed). */
export const HISTORY_YEARS = 10;

/** RoW classes: code 0 to 3 as in V-Dem, label as in the OWID file, French label. */
export const ROW_CLASSES = {
  "Closed autocracy": { code: 0, labelFr: "autocratie fermée" },
  "Electoral autocracy": { code: 1, labelFr: "autocratie électorale" },
  "Electoral democracy": { code: 2, labelFr: "démocratie électorale" },
  "Liberal democracy": { code: 3, labelFr: "démocratie libérale" },
} as const;
export type RowClass = (typeof ROW_CLASSES)[keyof typeof ROW_CLASSES];

export function rowFromLabel(label: string): RowClass {
  const found = (ROW_CLASSES as Record<string, RowClass | undefined>)[label];
  if (!found) throw new Error(`OWID : classe de régime inconnue « ${label} »`);
  return found;
}

export const owidObservation = z.strictObject({
  year: z.number().int(),
  code: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  /** Label as published by OWID (English), kept so the French one can be checked against it. */
  label: z.enum(
    Object.keys(ROW_CLASSES) as [
      keyof typeof ROW_CLASSES,
      ...(keyof typeof ROW_CLASSES)[],
    ],
  ),
});
export type OwidObservation = z.infer<typeof owidObservation>;

export const owidSnapshot = z
  .strictObject({
    sourceId: z.literal("owid-vdem"),
    iso3: z.string().regex(/^[A-Z]{3}$/),
    retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    queryUrl: z.string().url(),
    metadataUrl: z.string().url(),
    /** `lastUpdated` of the series in the OWID metadata. */
    lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    citation: z.string().min(1),
    entity: z.string().min(1),
    observations: z.array(owidObservation).min(1),
  })
  .superRefine((snap, ctx) => {
    for (const [i, o] of snap.observations.entries()) {
      if (ROW_CLASSES[o.label].code !== o.code) {
        ctx.addIssue({
          code: "custom",
          path: ["observations", i, "code"],
          message: `le code ${o.code} ne correspond pas à « ${o.label} »`,
        });
      }
    }
  });
export type OwidSnapshot = z.infer<typeof owidSnapshot>;

/** Splits one CSV line (RFC 4180 quotes, no embedded newlines). */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      cells.push(cur);
      cur = "";
    } else cur += c;
  }
  cells.push(cur);
  return cells;
}

/** Observations of the requested countries, most recent year first. Throws if a country is missing. */
export function parseOwidCsv(
  text: string,
  iso3s: readonly string[],
): Record<string, { entity: string; observations: OwidObservation[] }> {
  const [header, ...lines] = text.split(/\r?\n/).filter((l) => l !== "");
  if (header !== "entity,code,year,regime_row_owid")
    throw new Error(`OWID : en-tête inattendu « ${header} »`);
  const wanted = new Set(iso3s);
  const out: Record<
    string,
    { entity: string; observations: OwidObservation[] }
  > = {};
  for (const line of lines) {
    const [entity, code, year, label] = splitCsvLine(line);
    if (entity === undefined || code === undefined || !wanted.has(code))
      continue;
    const row = rowFromLabel(label ?? "");
    const entry = out[code] ?? { entity, observations: [] };
    out[code] = entry;
    entry.observations.push({
      year: Number(year),
      code: row.code,
      label: label as OwidObservation["label"],
    });
  }
  for (const iso3 of iso3s) {
    const entry = out[iso3];
    if (!entry) throw new Error(`OWID : ${iso3} absent du fichier`);
    entry.observations.sort((a, b) => b.year - a.year);
  }
  return out;
}

const metadataShape = z.looseObject({
  columns: z.looseObject({
    regime_row_owid: z.looseObject({
      lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      citationShort: z.string().min(1),
    }),
  }),
});

export function parseOwidMetadata(body: unknown): {
  lastUpdated: string;
  citation: string;
} {
  const c = metadataShape.parse(body).columns.regime_row_owid;
  return { lastUpdated: c.lastUpdated, citation: c.citationShort };
}

async function getText(fetchFn: FetchFn, url: string): Promise<string> {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  return res.text();
}

/** One request for the CSV and one for the metadata, then one snapshot per country. */
export async function fetchOwid(
  fetchFn: FetchFn,
  iso3s: readonly string[],
  retrievedAt: string,
): Promise<{ iso3: string; data: OwidSnapshot }[]> {
  const byCountry = parseOwidCsv(await getText(fetchFn, OWID_CSV_URL), iso3s);
  const meta = parseOwidMetadata(
    JSON.parse(await getText(fetchFn, OWID_METADATA_URL)),
  );
  return iso3s.map((iso3) => {
    const entry = byCountry[iso3];
    if (!entry) throw new Error(`OWID : ${iso3} absent du fichier`);
    return {
      iso3,
      data: owidSnapshot.parse({
        sourceId: "owid-vdem",
        iso3,
        retrievedAt,
        queryUrl: OWID_CSV_URL,
        metadataUrl: OWID_METADATA_URL,
        ...meta,
        entity: entry.entity,
        observations: entry.observations.slice(0, HISTORY_YEARS),
      }),
    };
  });
}

export async function refreshOwid(
  fetchFn: FetchFn,
  iso3s: readonly string[],
  retrievedAt: string,
  dir: string,
): Promise<void> {
  await writeSnapshots(dir, await fetchOwid(fetchFn, iso3s, retrievedAt));
}

if (import.meta.main) {
  const iso3s = parseIso3Args(process.argv.slice(2));
  refreshOwid(genericFetch, iso3s, today(), "data/raw/owid").then(
    () => console.log(`OWID : ${iso3s.length} snapshot(s) écrit(s)`),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
