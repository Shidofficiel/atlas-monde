// What every step of the profile build shares: the raw inputs of one country, the error that
// stops the build, and the small helpers that build links and round numbers.
import { z } from "zod";
import { isoDate } from "../../src/schema/primitives.ts";
import type { ComtradeSnapshot } from "../fetch/comtrade-snapshot.ts";
import type { ImfSnapshot } from "../fetch/imf.ts";
import type { OwidSnapshot } from "../fetch/owid.ts";
import type { WikidataSnapshot } from "../fetch/wikidata.ts";
import type { WbSnapshot } from "../fetch/worldbank.ts";
import type { EditorialOverrides, VdemRowReference } from "../reference.ts";

const crossKeyPattern =
  /^[A-Z]{3}\.(gdp|population|exportsGoods|importsGoods)$/;

/**
 * Human-written notes (data/editorial-notes.json). Numbers in them are checked, not trusted.
 * `acknowledged` is a human's sign-off on a gap above the template limit: without it the
 * figure is not published. It says which gap was reviewed, so a changed gap needs a new review.
 */
export const editorialNotes = z.strictObject({
  crosscheck: z.record(
    z.string().regex(crossKeyPattern),
    z.strictObject({
      refYear: z.number().int(),
      deltaPct: z.number().positive(),
      note: z.string().trim().min(1),
    }),
  ),
  acknowledged: z.record(
    z.string().regex(crossKeyPattern),
    z.strictObject({
      refYear: z.number().int(),
      deltaPct: z.number().positive(),
      reviewedAt: isoDate,
    }),
  ),
  excludedAreas: z.record(z.string().regex(/^\d+$/), z.string().trim().min(1)),
});
export type EditorialNotes = z.infer<typeof editorialNotes>;

/** The four figures that are compared with a second source. */
export type CrossKey = "gdp" | "population" | "exportsGoods" | "importsGoods";

/** Everything the build reads about one country. */
export type RawCountry = {
  worldbank: WbSnapshot;
  imf: ImfSnapshot;
  comtrade: ComtradeSnapshot;
  owid: OwidSnapshot;
  wikidata: WikidataSnapshot;
  /** ISO3 -> French name (Natural Earth NAME_FR). */
  names: Record<string, string>;
  notes: EditorialNotes;
  /** Cited corrections of a Wikidata value (data/editorial-overrides.json). */
  overrides: EditorialOverrides;
  /** V-Dem's own classes, the primary value the OWID series is checked against. */
  vdemRow: VdemRowReference;
};

/** A profile cannot be built honestly: the caller must stop, not fake it. */
export class BuildError extends Error {}

export const round2 = (n: number): number => Math.round(n * 100) / 100;

export const worldBankPageUrl = (indicatorId: string): string =>
  `https://data.worldbank.org/indicator/${indicatorId}`;

/** Page of the Comtrade viewer that shows the same numbers as one API query. */
export const comtradePageUrl = (
  reporterCode: number,
  year: number,
  flow: "X" | "M",
  commodity: "TOTAL" | "AG2",
  partners: "0" | "all",
): string =>
  `https://comtradeplus.un.org/TradeFlow?Frequency=A&Flows=${flow}&CommodityCodes=${commodity}&Partners=${partners}&Reporters=${reporterCode}&period=${year}&AggregateBy=none&BreakdownMode=plus`;
