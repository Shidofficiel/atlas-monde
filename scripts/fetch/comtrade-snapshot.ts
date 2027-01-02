// Shape of data/raw/comtrade/<iso3>.json: what the fetcher writes and the build reads.
import { z } from "zod";
import {
  httpsUrl,
  iso3,
  isoDate,
  refYear,
} from "../../src/schema/primitives.ts";

/** Number of products and of partners kept per flow. */
export const TOP_N = 5;

const rankedShare = {
  valueUsd: z.number().nonnegative(),
  sharePct: z.number().min(0).max(100),
};

const productItem = z.strictObject({
  code: z.string().regex(/^\d{2}$/),
  labelFr: z.string().min(1),
  ...rankedShare,
});

const partnerItem = z.strictObject({ code: iso3, ...rankedShare });

const excludedPartner = z.strictObject({
  code: z.number().int(),
  label: z.string().min(1),
  valueUsd: z.number().positive(),
});

const flowSnapshot = z.strictObject({
  totalUsd: z.number().positive(),
  totalQueryUrl: httpsUrl,
  topProducts: z.strictObject({
    queryUrl: httpsUrl,
    items: z.array(productItem).min(1).max(TOP_N),
  }),
  topPartners: z.strictObject({
    queryUrl: httpsUrl,
    items: z.array(partnerItem).min(1).max(TOP_N),
    excluded: z.array(excludedPartner),
  }),
});

export const comtradeSnapshot = z.strictObject({
  sourceId: z.literal("comtrade"),
  iso3,
  reporterCode: z.number().int(),
  /** What the reporter covers besides the country ("France, Monaco"), when Comtrade says so. */
  reporterNote: z.string().min(1).optional(),
  refYear,
  retrievedAt: isoDate,
  classification: z.literal("HS2022"),
  exports: flowSnapshot,
  imports: flowSnapshot,
});
export type ComtradeSnapshot = z.infer<typeof comtradeSnapshot>;
