// The two files of the V-Dem table: the pin (what a human typed and checked) and the table
// extracted from the pinned PDF (what the script wrote).
import { z } from "zod";
import {
  httpsUrl,
  iso3,
  isoDate,
  refYear,
} from "../../src/schema/primitives.ts";

export const PIN_PATH = "data/ref/vdem-report.json";
export const tablePath = (year: number): string =>
  `data/raw/vdem/table1-${year}.json`;

/** data/ref/vdem-report.json: the report the table is read from. Changing it is a human decision. */
export const vdemPin = z.strictObject({
  /** Title shown in the note of a fiche. */
  name: z.string().min(1),
  url: httpsUrl,
  /** Page of the PDF that holds table 1. */
  page: z.number().int().positive(),
  /** Year of the classes in the table. */
  year: refYear,
  /** Checksum of the PDF: a download that does not match is never read. */
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});
export type VdemPin = z.infer<typeof vdemPin>;

/** Printed in the report: LD, ED, EA or CA, with an optional +/- for the grey zone. */
const rowCell = z
  .string()
  .regex(
    /^(LD-?|ED[+-]?|EA[+-]?|CA\+?)$/,
    "classe imprimée par V-Dem attendue (LD-, ED+, CA+...)",
  );

/** data/raw/vdem/table1-<year>.json. */
export const vdemTable = z.strictObject({
  source: z.strictObject({
    ...vdemPin.shape,
    publisher: z.string().min(1),
    retrievedAt: isoDate,
  }),
  rows: z.array(
    z.strictObject({
      /** Name as printed, typos included. */
      name: z.string().min(1),
      cell: rowCell,
      /** Null for the entities without ISO3 (Gaza, West Bank, Somaliland, Zanzibar, Kosovo). */
      iso3: iso3.nullable(),
    }),
  ),
  /** The same year in Our World in Data: the rows where the two disagree are listed, not hidden. */
  crossCheck: z.strictObject({
    owidUrl: httpsUrl,
    matched: z.number().int().nonnegative(),
    total: z.number().int().positive(),
    mismatches: z.array(
      z.strictObject({
        name: z.string().min(1),
        iso3: iso3.nullable(),
        cell: rowCell,
        owidLabel: z.string().min(1),
      }),
    ),
  }),
});
export type VdemTable = z.infer<typeof vdemTable>;
