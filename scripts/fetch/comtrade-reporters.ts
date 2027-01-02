// Comtrade reporter areas (data/ref/comtrade-reporters.json): ISO3 -> the code Comtrade asks
// for. It is close to M49 but not equal: France is 251, India 699 (not 356).
import { z } from "zod";
import { iso3 } from "../../src/schema/primitives.ts";

const reporter = z.strictObject({
  code: z.number().int().positive(),
  /** Short English label of Comtrade. */
  name: z.string().min(1),
  /** What the reporter covers besides the country ("France, Monaco"), when Comtrade says so. */
  note: z.string().min(1).optional(),
});
export type Reporter = z.infer<typeof reporter>;
export type Reporters = Record<string, Reporter>;

const reportersFile = z.object({
  reporters: z.record(iso3, reporter),
});

/** Validates the reporters of the reference file: one code per country, never twice. */
export function parseReporters(raw: unknown): Reporters {
  const { reporters } = reportersFile.parse(raw);
  const ownerOfCode = new Map<number, string>();
  for (const [country, { code }] of Object.entries(reporters)) {
    const other = ownerOfCode.get(code);
    if (other !== undefined)
      throw new Error(`Comtrade : code ${code} donné à ${other} et ${country}`);
    ownerOfCode.set(code, country);
  }
  return reporters;
}

/** The reporter of a country. Throws when Comtrade has no reporter for it. */
export function reporterOf(reporters: Reporters, country: string): Reporter {
  const found = reporters[country];
  if (found === undefined)
    throw new Error(`${country} : pas de déclarant Comtrade`);
  return found;
}
