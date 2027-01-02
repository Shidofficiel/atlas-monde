// data/eligibility.json: which countries can get a fiche under today's rules, and for each
// country that cannot, a short sourced reason. Written by `mise run eligibility`, read by the
// validation, the build (the index lists the withheld countries) and the Comtrade refresh.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  httpsUrl,
  iso3,
  isoDate,
  refYear,
} from "../../src/schema/primitives.ts";
import { withheldReason } from "../countries.ts";

export const ELIGIBILITY_PATH = "data/eligibility.json";

const withheldEntry = z.strictObject({
  reason: withheldReason,
  /** Plain French, filled from a template with the measured years: never free text. */
  sentence: z.string().min(1),
  /** Who was asked ("UN Comtrade", "Banque mondiale", "V-Dem"). */
  source: z.string().min(1),
  /** The query anyone can replay to see the same answer. */
  queryUrl: httpsUrl,
  yearChecked: refYear,
  checkedAt: isoDate,
});
export type WithheldEntry = z.infer<typeof withheldEntry>;

/** An eligible country whose fiche will show one fact as absent (sector shares too old). */
const partialEntry = z.strictObject({
  reason: z.literal("sectors-too-old"),
  /** Latest year with the three shares, or null when none was found in the years searched. */
  lastYear: refYear.nullable(),
});
export type PartialEntry = z.infer<typeof partialEntry>;

const eligibilityFile = z
  .strictObject({
    checkedAt: isoDate,
    /** Oldest year a fact may have to be shown (3 years before `checkedAt`). */
    oldestYear: refYear,
    eligible: z.array(iso3),
    partial: z.record(iso3, partialEntry),
    withheld: z.record(iso3, withheldEntry),
  })
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    for (const code of [...file.eligible, ...Object.keys(file.withheld)]) {
      if (seen.has(code))
        ctx.addIssue({ code: "custom", message: `${code} classé deux fois` });
      seen.add(code);
    }
    for (const code of Object.keys(file.partial)) {
      if (!file.eligible.includes(code))
        ctx.addIssue({
          code: "custom",
          message: `${code} : partiel mais pas éligible`,
        });
    }
  });
export type EligibilityFile = z.infer<typeof eligibilityFile>;

export function parseEligibility(raw: unknown): EligibilityFile {
  const parsed = eligibilityFile.safeParse(raw);
  if (parsed.success) return parsed.data;
  const problems = parsed.error.issues.map(
    (issue) => `${issue.path.join(".")} : ${issue.message}`,
  );
  throw new Error(
    `${ELIGIBILITY_PATH} invalide :\n  - ${problems.join("\n  - ")}`,
  );
}

export const loadEligibility = (root = "."): EligibilityFile =>
  parseEligibility(
    JSON.parse(readFileSync(join(root, ELIGIBILITY_PATH), "utf8")),
  );
