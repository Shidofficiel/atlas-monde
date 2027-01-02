// Fetches the constitutional form (P122), head of state (P35) and head of government (P6)
// from the Wikidata SPARQL endpoint and snapshots them to data/raw/wikidata/<iso3>.json.
// Usage: node scripts/fetch/wikidata.ts [ISO3...]   (defaults to the countries of data/countries.json)
import { z } from "zod";
import {
  type FetchFn,
  fetchJson,
  genericFetch,
  parseIso3Args,
  today,
  writeSnapshots,
} from "./common.ts";

export const WIKIDATA_ENDPOINT = "https://query.wikidata.org/sparql";

/** All P122/P35/P6 statements of the country with this ISO 3166-1 alpha-3 code (P298), with rank and P580/P582. */
export const sparqlQuery = (
  iso3: string,
): string => `SELECT ?country ?prop ?item ?labelFr ?labelMul ?rank ?start ?end WHERE {
  ?country wdt:P298 "${iso3}" .
  VALUES (?pp ?ps ?prop) { (p:P122 ps:P122 "P122") (p:P35 ps:P35 "P35") (p:P6 ps:P6 "P6") }
  ?country ?pp ?st .
  ?st ?ps ?item ; wikibase:rank ?rank .
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?st pq:P582 ?end }
  OPTIONAL { ?item rdfs:label ?labelFr FILTER(LANG(?labelFr) = "fr") }
  OPTIONAL { ?item rdfs:label ?labelMul FILTER(LANG(?labelMul) = "mul") }
}`;

export const wikidataQueryUrl = (iso3: string): string =>
  `${WIKIDATA_ENDPOINT}?format=json&query=${encodeURIComponent(sparqlQuery(iso3))}`;

const RANKS = {
  "http://wikiba.se/ontology#PreferredRank": "preferred",
  "http://wikiba.se/ontology#NormalRank": "normal",
  "http://wikiba.se/ontology#DeprecatedRank": "deprecated",
} as const;

export const wikidataStatement = z.strictObject({
  qid: z.string().regex(/^Q\d+$/),
  label: z.string().trim().min(1),
  /** `fr`, or `mul` (one label valid in every language, e.g. a person's name). Never English. */
  labelLang: z.enum(["fr", "mul"]),
  rank: z.enum(["preferred", "normal"]),
  /** P580, kept for reading the diff; P582 statements never reach a snapshot. */
  start: z.string().optional(),
});
export type WikidataStatement = Omit<
  z.infer<typeof wikidataStatement>,
  "rank"
> & { rank: "preferred" | "normal" | "deprecated"; end?: string };

/** May be empty: Wikidata sometimes has no current value. The build then demands a cited override. */
const statements = z.array(wikidataStatement);

export const wikidataSnapshot = z.strictObject({
  sourceId: z.literal("wikidata"),
  iso3: z.string().regex(/^[A-Z]{3}$/),
  retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  queryUrl: z.string().url(),
  countryQid: z.string().regex(/^Q\d+$/),
  /** P122 */
  constitutionalForm: statements,
  /** P35 */
  headOfState: statements,
  /** P6 */
  headOfGovernment: statements,
});
export type WikidataSnapshot = z.infer<typeof wikidataSnapshot>;

/**
 * Statements that describe the present on `date` (ISO): no end date (P582), no start after
 * `date`, not deprecated. When some remaining statements have the preferred rank, only those
 * are kept (Wikidata's own way of flagging the current value); otherwise all normal ones.
 */
export function selectCurrent(
  rows: readonly WikidataStatement[],
  date: string,
): WikidataStatement[] {
  const live = rows.filter(
    (r) =>
      r.rank !== "deprecated" &&
      r.end === undefined &&
      (r.start === undefined || r.start.slice(0, 10) <= date),
  );
  const preferred = live.filter((r) => r.rank === "preferred");
  const kept = preferred.length > 0 ? preferred : live;
  const seen = new Set<string>();
  return kept.filter((r) => !seen.has(r.qid) && seen.add(r.qid));
}

const cell = z.looseObject({ value: z.string() });
const response = z.looseObject({
  results: z.looseObject({
    bindings: z.array(
      z.looseObject({
        country: cell,
        prop: cell,
        item: cell,
        rank: cell,
        labelFr: cell.optional(),
        labelMul: cell.optional(),
        start: cell.optional(),
        end: cell.optional(),
      }),
    ),
  }),
});

const qidOf = (uri: string): string => uri.slice(uri.lastIndexOf("/") + 1);

const PROPS = {
  P122: "constitutionalForm",
  P35: "headOfState",
  P6: "headOfGovernment",
} as const;

/**
 * Parses a SPARQL JSON response for one country into the current values of P122, P35 and
 * P6 (see `selectCurrent`). A property without current value gives an empty list (the build
 * refuses it unless a cited override supplies the value). Throws if the country is unknown or
 * ambiguous, or if an item has neither a French nor a `mul` label: nothing is guessed and
 * English is never a fallback.
 */
export function parseWikidata(
  body: unknown,
  iso3: string,
  retrievedAt: string,
): Omit<WikidataSnapshot, "sourceId" | "queryUrl" | "retrievedAt" | "iso3"> {
  const rows = response.parse(body).results.bindings;
  if (rows.length === 0)
    throw new Error(`Wikidata : aucune déclaration pour ${iso3}`);
  const countries = new Set(rows.map((r) => qidOf(r.country.value)));
  const [countryQid] = countries;
  if (countries.size !== 1 || countryQid === undefined)
    throw new Error(
      `Wikidata : plusieurs pays pour ${iso3} (${[...countries].join(", ")})`,
    );

  const byProp: Record<keyof typeof PROPS, WikidataStatement[]> = {
    P122: [],
    P35: [],
    P6: [],
  };
  for (const r of rows) {
    const prop = r.prop.value as keyof typeof PROPS;
    if (!(prop in byProp))
      throw new Error(`Wikidata : propriété inattendue ${prop}`);
    const rank = RANKS[r.rank.value as keyof typeof RANKS];
    if (rank === undefined)
      throw new Error(`Wikidata : rang inconnu ${r.rank.value}`);
    const fr = r.labelFr?.value;
    const mul = r.labelMul?.value;
    const label = fr ?? mul;
    byProp[prop].push({
      qid: qidOf(r.item.value),
      label: label ?? "",
      labelLang: fr === undefined ? "mul" : "fr",
      rank,
      ...(r.start ? { start: r.start.value } : {}),
      ...(r.end ? { end: r.end.value } : {}),
    });
  }

  const out = {} as Record<
    (typeof PROPS)[keyof typeof PROPS],
    z.infer<typeof wikidataStatement>[]
  >;
  for (const [prop, key] of Object.entries(PROPS) as [
    keyof typeof PROPS,
    (typeof PROPS)[keyof typeof PROPS],
  ][]) {
    const current = selectCurrent(byProp[prop], retrievedAt);
    for (const s of current) {
      if (s.label === "")
        throw new Error(
          `Wikidata : ${s.qid} (${iso3} ${prop}) n'a pas de libellé français`,
        );
    }
    // SPARQL rows come in no fixed order: sort so that the same data gives the same bytes.
    out[key] = current
      .map(({ end: _end, ...s }) => ({
        ...s,
        rank:
          s.rank === "preferred" ? ("preferred" as const) : ("normal" as const),
      }))
      .sort(
        (a, b) =>
          a.label.localeCompare(b.label, "fr") || a.qid.localeCompare(b.qid),
      );
  }
  return { countryQid, ...out };
}

export async function fetchWikidataCountry(
  fetchFn: FetchFn,
  iso3: string,
  retrievedAt: string,
): Promise<WikidataSnapshot> {
  const queryUrl = wikidataQueryUrl(iso3);
  const parsed = parseWikidata(
    await fetchJson(fetchFn, queryUrl),
    iso3,
    retrievedAt,
  );
  return wikidataSnapshot.parse({
    sourceId: "wikidata",
    iso3,
    retrievedAt,
    queryUrl,
    ...parsed,
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Fetches all countries (one request at a time, `pauseMs` apart), then writes all snapshots or none. */
export async function refreshWikidata(
  fetchFn: FetchFn,
  iso3s: readonly string[],
  retrievedAt: string,
  dir: string,
  pauseMs = 2000,
): Promise<void> {
  const files = [];
  for (const [i, iso3] of iso3s.entries()) {
    if (i > 0) await sleep(pauseMs);
    files.push({
      iso3,
      data: await fetchWikidataCountry(fetchFn, iso3, retrievedAt),
    });
  }
  await writeSnapshots(dir, files);
}

if (import.meta.main) {
  const iso3s = parseIso3Args(process.argv.slice(2));
  refreshWikidata(genericFetch, iso3s, today(), "data/raw/wikidata").then(
    () => console.log(`Wikidata : ${iso3s.length} snapshot(s) écrit(s)`),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
