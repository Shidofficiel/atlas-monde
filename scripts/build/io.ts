// Everything the build reads from and writes to disk: the snapshots, the editorial inputs and
// the generated fiches.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CountryProfile } from "../../src/schema/profile.ts";
import type { EligibilityFile } from "../eligibility/schema.ts";
import { comtradeSnapshot } from "../fetch/comtrade-snapshot.ts";
import { imfSnapshot } from "../fetch/imf.ts";
import { owidSnapshot } from "../fetch/owid.ts";
import { wikidataSnapshot } from "../fetch/wikidata.ts";
import { wbSnapshot } from "../fetch/worldbank.ts";
import { loadOverrides, loadVdemRow } from "../reference.ts";
import type { Withheld } from "./cross-check.ts";
import { buildReport } from "./report.ts";
import {
  type EditorialNotes,
  editorialNotes,
  type RawCountry,
} from "./shared.ts";

const PROFILES_DIR = "public/data/countries";

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, "utf8"));

/** Bytes written for a JSON file: 2 spaces, final newline. */
const serialize = (data: unknown): string =>
  `${JSON.stringify(data, null, 2)}\n`;

type NaturalEarthTopology = {
  objects: Record<
    string,
    { geometries: { properties?: { ISO_A3_EH?: string; NAME_FR?: string } }[] }
  >;
};

/** ISO3 -> NAME_FR from public/geo/world-50m.topo.json (properties only, no geometry decoding). */
export function loadNames(root: string): Record<string, string> {
  const topo = readJson(
    join(root, "public/geo/world-50m.topo.json"),
  ) as NaturalEarthTopology;
  const names: Record<string, string> = {};
  for (const layer of Object.values(topo.objects)) {
    for (const geometry of layer.geometries) {
      const { ISO_A3_EH: code, NAME_FR: name } = geometry.properties ?? {};
      if (code && name) names[code] = name;
    }
  }
  return names;
}

export const loadEditorialNotes = (root: string): EditorialNotes =>
  editorialNotes.parse(readJson(join(root, "data/editorial-notes.json")));

export function loadRaw(
  root: string,
  iso3: string,
  names: Record<string, string>,
  notes: EditorialNotes,
): RawCountry {
  const snapshot = (source: string) =>
    readJson(join(root, "data/raw", source, `${iso3}.json`));
  return {
    worldbank: wbSnapshot.parse(snapshot("worldbank")),
    imf: imfSnapshot.parse(snapshot("imf")),
    comtrade: comtradeSnapshot.parse(snapshot("comtrade")),
    owid: owidSnapshot.parse(snapshot("owid")),
    wikidata: wikidataSnapshot.parse(snapshot("wikidata")),
    names,
    notes,
    overrides: loadOverrides(root),
    vdemRow: loadVdemRow(root),
  };
}

/**
 * Writes one fiche per country and the index, sorted by ISO3. The index also lists the countries
 * checked and withheld, each with its sourced reason (data/eligibility.json).
 */
export function writeProfiles(
  root: string,
  profiles: readonly CountryProfile[],
  asOf: string,
  withheld: EligibilityFile["withheld"],
): void {
  const dir = join(root, PROFILES_DIR);
  mkdirSync(dir, { recursive: true });
  for (const profile of profiles)
    writeFileSync(join(dir, `${profile.iso3}.json`), serialize(profile));
  const index = {
    generatedAt: asOf,
    countries: profiles
      .map((p) => ({ iso3: p.iso3, nameFr: p.nameFr }))
      .sort((a, b) => a.iso3.localeCompare(b.iso3)),
    withheld: Object.entries(withheld)
      .map(([iso3, entry]) => ({ iso3, ...entry }))
      .sort((a, b) => a.iso3.localeCompare(b.iso3)),
  };
  writeFileSync(join(dir, "index.json"), serialize(index));
}

/** Writes data/build-report.json: the figures that were measured but not published. */
export function writeReport(root: string, withheld: readonly Withheld[]): void {
  writeFileSync(
    join(root, "data/build-report.json"),
    serialize(buildReport(withheld)),
  );
}
