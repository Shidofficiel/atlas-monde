// Hand-checked inputs of the build that sit next to the raw snapshots:
// - data/editorial-overrides.json: cited corrections of a Wikidata value, or of a missing one (never silent);
// - data/ref/vdem-report.json and data/raw/vdem/: V-Dem's own Regimes of the World classes
//   (Democracy Report table 1, read from the pinned PDF), the primary value the OWID series is
//   checked against.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { httpsUrl, iso3, isoDate, refYear } from "../src/schema/primitives.ts";
import {
  PIN_PATH,
  tablePath,
  type VdemPin,
  type VdemTable,
  vdemPin,
  vdemTable,
} from "./fetch/vdem-schema.ts";

export const politicsOverride = z.strictObject({
  /**
   * Wikidata value being replaced, as the build computes it: if Wikidata changes, the build
   * stops. Empty when Wikidata has no current value.
   */
  replaces: z.string().trim(),
  /** French label of the replacing person or form, as published by Wikidata (`wikidataQid`). */
  value: z.string().trim().min(1),
  wikidataQid: z.string().regex(/^Q\d+$/),
  sourceId: z.string().min(1),
  queryUrl: httpsUrl,
  humanUrl: httpsUrl,
  refYear,
  retrievedAt: isoDate,
  /** Says that Wikidata is overridden, why, and on which sources. */
  note: z
    .string()
    .trim()
    .min(1)
    .refine((n) => /remplace/.test(n) && /Wikidata/.test(n), {
      message: "la note doit dire que la valeur remplace celle de Wikidata",
    }),
});
export type PoliticsOverride = z.infer<typeof politicsOverride>;

/** The three political facts taken from Wikidata, each of which a cited override can replace. */
export const OVERRIDABLE_FIELDS = [
  "constitutionalForm",
  "headOfState",
  "headOfGovernment",
] as const;
export type OverridableField = (typeof OVERRIDABLE_FIELDS)[number];

export const editorialOverrides = z.strictObject({
  constitutionalForm: z.record(iso3, politicsOverride).default({}),
  headOfState: z.record(iso3, politicsOverride).default({}),
  headOfGovernment: z.record(iso3, politicsOverride),
});
export type EditorialOverrides = z.infer<typeof editorialOverrides>;

/** V-Dem's class of each country in the pinned report, with the report it comes from. */
export type VdemRowReference = {
  source: VdemTable["source"];
  /** ISO3 -> class as printed (LD-, ED+, CA...). */
  countries: Record<string, string>;
};

/**
 * The table read from the PDF, as a country -> class map. Refuses a table that was not read from
 * the report the pin names: a changed pin without a new `mise run data:vdem` stops the build.
 */
export function vdemRowFrom(pin: VdemPin, table: VdemTable): VdemRowReference {
  const { source } = table;
  const sameReport = (["sha256", "year", "page", "url"] as const).every(
    (key) => source[key] === pin[key],
  );
  if (!sameReport)
    throw new Error(
      `${tablePath(pin.year)} ne vient pas du rapport de ${PIN_PATH} (SHA-256, année, page ou URL différents) : lancer mise run data:vdem`,
    );
  const countries: Record<string, string> = {};
  for (const { iso3: country, cell } of table.rows)
    if (country !== null) countries[country] = cell;
  return { source, countries };
}

export const ROW_ABBREVIATIONS = { CA: 0, EA: 1, ED: 2, LD: 3 } as const;

/** Class code and grey-zone direction (+1 higher, -1 lower, 0 none) of a printed cell. */
export function parseRowCell(cell: string): {
  code: 0 | 1 | 2 | 3;
  grey: -1 | 0 | 1;
} {
  const abbr = cell.slice(0, 2) as keyof typeof ROW_ABBREVIATIONS;
  const mark = cell.slice(2);
  return {
    code: ROW_ABBREVIATIONS[abbr],
    grey: mark === "+" ? 1 : mark === "-" ? -1 : 0,
  };
}

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, "utf8"));

export const loadOverrides = (root: string): EditorialOverrides =>
  editorialOverrides.parse(
    readJson(join(root, "data/editorial-overrides.json")),
  );

export function loadVdemRow(root: string): VdemRowReference {
  const pin = vdemPin.parse(readJson(join(root, PIN_PATH)));
  const table = vdemTable.parse(readJson(join(root, tablePath(pin.year))));
  return vdemRowFrom(pin, table);
}
