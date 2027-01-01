// Downloads Natural Earth admin-0 (1:50m, public domain) and writes
// public/geo/world-50m.topo.json with only ISO_A3_EH and NAME_FR.
// Usage: node scripts/geo/build.ts
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import mapshaper from "mapshaper";

export const NE_URL =
  "https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip";
// Pinned so the output is reproducible. If Natural Earth re-releases the file,
// the build fails loudly: review the new data, then update this hash.
export const NE_SHA256 =
  "5fed433373581fa648920435f937d95f2d3c0200e067409c6478dcdf1b853139";
const LAYER = "ne_50m_admin_0_countries";
const OUT_DIR = resolve("public/geo"); // run from the repo root (npm run geo:build)
const OUTPUT = resolve(OUT_DIR, "world-50m.topo.json");

export const MAPSHAPER_COMMANDS = [
  `-i ne.zip`,
  // ISO_A3_EH is -99 for a few disputed or unrecognised entities: fall back to ADM0_A3.
  `-each "ISO_A3_EH = ISO_A3_EH == '-99' ? ADM0_A3 : ISO_A3_EH" target=${LAYER}`,
  // Several Australian external territories share AUS: merge them into Australia so each ISO3 is unique.
  `-dissolve ISO_A3_EH copy-fields=NAME_FR target=${LAYER}`,
  `-filter-fields ISO_A3_EH,NAME_FR target=${LAYER}`,
  `-o out.topojson format=topojson quantization=10000 target=${LAYER}`,
].join(" ");

export async function buildTopology(zip: Buffer): Promise<string> {
  const digest = createHash("sha256").update(zip).digest("hex");
  if (digest !== NE_SHA256) {
    throw new Error(
      `Natural Earth archive changed (sha256 ${digest}). Review it, then update NE_SHA256.`,
    );
  }
  const out = await mapshaper.applyCommands(MAPSHAPER_COMMANDS, {
    "ne.zip": zip,
  });
  const topo = out["out.topojson"];
  if (topo === undefined) throw new Error("mapshaper produced no output");
  return topo.toString();
}

async function main(): Promise<void> {
  const res = await fetch(NE_URL);
  if (!res.ok)
    throw new Error(`Download failed: HTTP ${res.status} for ${NE_URL}`);
  const topo = await buildTopology(Buffer.from(await res.arrayBuffer()));
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUTPUT, topo);
  console.log(`Wrote ${OUTPUT}`);
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
