// Takes countries off the map: their line of data/countries.json, their snapshots and their
// fiche, then rebuilds. All or nothing like `data:add`: a note or a sign-off that still names
// the country makes the build fail, and then nothing is removed.
// Usage: node scripts/remove-country.ts ISO3[,ISO3...]   (mise run data:remove -- DEU)
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { applyChange } from "./add/apply.ts";
import {
  loadCountries,
  publishedIso3,
  saveCountries,
  without,
} from "./countries.ts";

export type RemoveResult = { ok: boolean; lines: string[] };

export function removeCountries(
  root: string,
  iso3s: readonly string[],
): RemoveResult {
  const published = publishedIso3(loadCountries(root));
  const unknown = iso3s.filter((iso3) => !published.includes(iso3));
  if (unknown.length > 0)
    return {
      ok: false,
      lines: [
        `${unknown.join(", ")} : pas de fiche dans data/countries.json. Rien n'a été écrit.`,
      ],
    };
  const errors = applyChange(root, (dir) => {
    saveCountries(dir, without(loadCountries(dir), iso3s));
    const raw = join(dir, "data/raw");
    for (const source of readdirSync(raw, { withFileTypes: true }).filter(
      (d) => d.isDirectory() && !d.name.startsWith("."),
    ))
      for (const iso3 of iso3s)
        rmSync(join(raw, source.name, `${iso3}.json`), { force: true });
    for (const iso3 of iso3s)
      rmSync(join(dir, `public/data/countries/${iso3}.json`), { force: true });
  });
  return errors.length > 0
    ? {
        ok: false,
        lines: [...errors.map((e) => `  - ${e}`), "Rien n'a été retiré."],
      }
    : {
        ok: true,
        lines: [
          `${iso3s.join(", ")} retiré(s) : ligne du registre, snapshots et fiche.`,
        ],
      };
}

if (import.meta.main) {
  const iso3s = process.argv
    .slice(2)
    .flatMap((arg) => arg.split(","))
    .filter(Boolean);
  if (iso3s.length === 0) {
    console.error("Usage : mise run data:remove -- ISO3[,ISO3...]");
    process.exit(1);
  }
  const result = removeCountries(".", iso3s);
  for (const line of result.lines)
    (result.ok ? console.log : console.error)(line);
  if (!result.ok) process.exit(1);
}
