import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type CrosscheckConfig,
  crosscheckConfig,
  sourcesRegistry,
} from "../../src/schema/registry.ts";

export type Registry = { sourceIds: Set<string>; crosscheck: CrosscheckConfig };

/** Lit et analyse un fichier JSON. */
export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

/** Charge et valide `data/sources.json` et `data/crosscheck.config.json` sous `root`. */
export function loadRegistry(root: string): Registry {
  const sources = sourcesRegistry.parse(
    readJson(join(root, "data/sources.json")),
  );
  const crosscheck = crosscheckConfig.parse(
    readJson(join(root, "data/crosscheck.config.json")),
  );
  const sourceIds = new Set(sources.sources.map((s) => s.id));
  for (const [name, indicator] of Object.entries(crosscheck.indicators)) {
    for (const id of [indicator.primary, indicator.secondary]) {
      if (!sourceIds.has(id)) {
        throw new Error(
          `crosscheck.config.json : ${name} cite la source inconnue « ${id} »`,
        );
      }
    }
  }
  return { sourceIds, crosscheck };
}
