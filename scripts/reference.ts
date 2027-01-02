// Hand-checked inputs of the build that sit next to the raw snapshots:
// - data/editorial-overrides.json: cited corrections of a Wikidata value (never silent);
// - data/ref/vdem-row.json: V-Dem's own Regimes of the World classes (Democracy Report table 1),
//   the primary value the OWID series is checked against.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { httpsUrl, iso3, isoDate, refYear } from "../src/schema/primitives.ts";

export const headOfGovernmentOverride = z.strictObject({
  /** Wikidata value being replaced, as the build computes it: if Wikidata changes, the build stops. */
  replaces: z.string().trim().min(1),
  /** French label of the replacing person, as published by Wikidata (`wikidataQid`). */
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
export type HeadOfGovernmentOverride = z.infer<typeof headOfGovernmentOverride>;

export const editorialOverrides = z.strictObject({
  headOfGovernment: z.record(iso3, headOfGovernmentOverride),
});
export type EditorialOverrides = z.infer<typeof editorialOverrides>;

/** Printed in the report: LD, ED, EA or CA, with an optional +/- for the grey zone. */
const rowCell = z
  .string()
  .regex(
    /^(LD-?|ED[+-]?|EA[+-]?|CA\+?)$/,
    "classe imprimée par V-Dem attendue (LD-, ED+, CA+...)",
  );

export const vdemRowReference = z.strictObject({
  source: z.strictObject({
    name: z.string().min(1),
    publisher: z.string().min(1),
    url: httpsUrl,
    page: z.number().int().positive(),
    /** Year of the classes in the table. */
    year: refYear,
    retrievedAt: isoDate,
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    legend: z.string().min(1),
  }),
  countries: z.record(iso3, rowCell),
});
export type VdemRowReference = z.infer<typeof vdemRowReference>;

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

export const loadVdemRow = (root: string): VdemRowReference =>
  vdemRowReference.parse(readJson(join(root, "data/ref/vdem-row.json")));
