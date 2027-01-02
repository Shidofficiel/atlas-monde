// Decides which countries of the map can get a fiche under today's rules, and why the others
// cannot: GDP and population at the World Bank, goods trade at UN Comtrade, a regime class at
// V-Dem, all at most 3 years old. 13 calls for the whole world. Writes data/eligibility.json.
// Usage: node scripts/eligibility.ts   (mise run eligibility, network)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadNames } from "./build/io.ts";
import { loadCountries, publishedIso3 } from "./countries.ts";
import { decideAll } from "./eligibility/decide.ts";
import { type GatherOptions, gatherEvidence } from "./eligibility/evidence.ts";
import {
  ELIGIBILITY_PATH,
  type EligibilityFile,
  parseEligibility,
} from "./eligibility/schema.ts";
import { parseReporters } from "./fetch/comtrade-reporters.ts";
import { loadVdemRow } from "./reference.ts";

/** Evaluates every country of the map (public/geo) and returns the file, without writing it. */
export async function evaluate(
  root: string,
  o: Pick<GatherOptions, "fetch" | "sleep" | "now">,
): Promise<{ file: EligibilityFile; apiCalls: number }> {
  const reporters = parseReporters(
    JSON.parse(
      readFileSync(join(root, "data/ref/comtrade-reporters.json"), "utf8"),
    ),
  );
  const { evidence, apiCalls } = await gatherEvidence({
    ...o,
    reporters,
    vdem: loadVdemRow(root),
  });
  const file = decideAll(Object.keys(loadNames(root)), evidence);
  return { file: parseEligibility(file), apiCalls };
}

export const serialize = (file: EligibilityFile): string =>
  `${JSON.stringify(file, null, 2)}\n`;

/** The lines the person running it wants: counts, reasons, and what could join the next wave. */
export function summarize(file: EligibilityFile, apiCalls: number): string[] {
  const byReason = new Map<string, string[]>();
  for (const [iso3, { reason }] of Object.entries(file.withheld))
    byReason.set(reason, [...(byReason.get(reason) ?? []), iso3]);
  const registered = new Set(loadCountries().map((country) => country.iso3));
  const candidates = file.eligible.filter((iso3) => !registered.has(iso3));
  return [
    `eligibility : ${file.eligible.length} éligibles (${Object.keys(file.partial).length} partiels), ${Object.keys(file.withheld).length} retenus, ${apiCalls} appels`,
    ...[...byReason].map(([reason, list]) => `  ${reason} : ${list.length}`),
    `  ${candidates.length} éligibles pas encore dans data/countries.json`,
    `  ${publishedIso3(loadCountries()).length} pays publiés`,
  ];
}

if (import.meta.main) {
  evaluate(".", { fetch, now: new Date() }).then(
    ({ file, apiCalls }) => {
      writeFileSync(ELIGIBILITY_PATH, serialize(file));
      for (const line of summarize(file, apiCalls)) console.log(line);
    },
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
