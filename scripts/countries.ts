// The registry of countries (data/countries.json): which countries get a fiche, in which
// wave, and which ones are withheld on purpose with a reason code. Adding a country is one
// more line here. The fetch scripts and the build read the list from this file only.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { iso3 } from "../src/schema/primitives.ts";

/**
 * Why a country is evaluated but has no fiche. Fixed codes: the text is a template, never free.
 * Missing sector shares alone do not withhold a country (the fiche shows the fact as absent).
 */
export const withheldReason = z.enum([
  "trade-not-reported",
  "trade-too-old",
  "no-worldbank",
  "no-vdem",
]);

const publishedCountry = z.strictObject({
  iso3,
  /** Batch in which the fiche was (or will be) added. */
  wave: z.number().int().positive(),
});
type PublishedCountry = z.infer<typeof publishedCountry>;

const withheldCountry = z.strictObject({
  iso3,
  status: z.literal("withheld"),
  reason: withheldReason,
});
type WithheldCountry = z.infer<typeof withheldCountry>;

export type Country = PublishedCountry | WithheldCountry;

/** `status` tells the two shapes apart, so a mistake is reported against the right one. */
const country = z.unknown().transform((raw, ctx): Country => {
  const isWithheld = typeof raw === "object" && raw !== null && "status" in raw;
  const parsed = (isWithheld ? withheldCountry : publishedCountry).safeParse(
    raw,
  );
  if (parsed.success) return parsed.data;
  for (const issue of parsed.error.issues)
    ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
  return z.NEVER;
});

const countryRegistry = z
  .strictObject({ countries: z.array(country) })
  .superRefine(({ countries }, ctx) => {
    const seen = new Set<string>();
    countries.forEach((c, index) => {
      if (seen.has(c.iso3))
        ctx.addIssue({
          code: "custom",
          path: ["countries", index, "iso3"],
          message: `${c.iso3} en double`,
        });
      seen.add(c.iso3);
    });
  });

const REGISTRY_PATH = "data/countries.json";

/** Validates the content of the registry. Throws an error that names every problem. */
export function parseCountries(raw: unknown): Country[] {
  const parsed = countryRegistry.safeParse(raw);
  if (parsed.success) return parsed.data.countries;
  const problems = parsed.error.issues.map(
    (issue) => `${issue.path.join(".")} : ${issue.message}`,
  );
  throw new Error(
    `${REGISTRY_PATH} invalide :\n  - ${problems.join("\n  - ")}`,
  );
}

export const loadCountries = (root = "."): Country[] =>
  parseCountries(JSON.parse(readFileSync(join(root, REGISTRY_PATH), "utf8")));

const isPublished = (c: Country): c is PublishedCountry => !("status" in c);

/** ISO3 of the countries that get a fiche, in registry order. */
export const publishedIso3 = (countries: readonly Country[]): string[] =>
  countries.filter(isPublished).map((c) => c.iso3);

/** Every listed country must exist on the map: `names` is ISO3 -> French name of Natural Earth. */
export const checkAgainstMap = (
  countries: readonly Country[],
  names: Readonly<Record<string, string>>,
): string[] =>
  countries
    .filter((c) => names[c.iso3] === undefined)
    .map(
      (c) => `${c.iso3} : absent de la carte Natural Earth (${REGISTRY_PATH})`,
    );
