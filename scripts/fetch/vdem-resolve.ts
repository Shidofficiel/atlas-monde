// Gives each row of V-Dem's table the country it stands for, using Our World in Data's list of
// entities as the reference, and compares V-Dem's class with OWID's for the same year.
import { z } from "zod";
import { iso3 } from "../../src/schema/primitives.ts";
import { parseRowCell } from "../reference.ts";
import { rowFromLabel, splitCsvLine } from "./owid.ts";
import type { TableRow } from "./vdem-table.ts";

/** Below this share of agreement with OWID, the table was misread: nothing is written. */
const MIN_AGREEMENT = 0.95;

const nameAliases = z.strictObject({
  note: z.string().min(1),
  aliases: z.record(z.string().min(1), iso3),
});
export type NameAliases = Record<string, string>;

/** Printed name -> ISO3, for the few names that OWID writes differently. */
export const parseNameAliases = (raw: unknown): NameAliases =>
  nameAliases.parse(raw).aliases;

export type OwidEntry = {
  entity: string;
  /** ISO3 of OWID, or null for the entities that have none (Gaza, Somaliland, Zanzibar, Kosovo). */
  iso3: string | null;
  /** Class code 0 to 3 and the label as OWID writes it (English). */
  code: number;
  label: string;
};

/** The entities OWID classifies for one year, from its CSV (`entity,code,year,regime_row_owid`). */
export function parseOwidYear(csv: string, year: number): OwidEntry[] {
  const [, ...lines] = csv.split(/\r?\n/).filter((l) => l !== "");
  return lines
    .map(splitCsvLine)
    .filter(([, , y]) => Number(y) === year)
    .map(([entity, code, , label]) => ({
      entity: entity ?? "",
      iso3: /^[A-Z]{3}$/.test(code ?? "") ? (code ?? null) : null,
      code: rowFromLabel(label ?? "").code,
      label: label ?? "",
    }));
}

export type ResolvedRow = {
  name: string;
  cell: string;
  iso3: string | null;
  /** OWID entity of the row: the join key with OWID, also for the entities without ISO3. */
  entity: string;
};

function entryFor(
  name: string,
  owid: readonly OwidEntry[],
  aliases: NameAliases,
): OwidEntry | undefined {
  const alias = aliases[name];
  return alias === undefined
    ? owid.find((e) => e.entity === name)
    : owid.find((e) => e.iso3 === alias);
}

/**
 * One country per row. Throws on every name OWID does not know, on a country listed twice and on
 * an OWID entity the table does not list (a row lost by the extraction would otherwise go unseen).
 */
export function resolveRows(
  rows: readonly TableRow[],
  owid: readonly OwidEntry[],
  aliases: NameAliases,
): ResolvedRow[] {
  const unknown: string[] = [];
  const seen = new Map<string, string>();
  const resolved: ResolvedRow[] = [];
  for (const { name, cell } of rows) {
    const entry = entryFor(name, owid, aliases);
    if (entry === undefined) {
      unknown.push(name);
      continue;
    }
    const twin = seen.get(entry.entity);
    if (twin !== undefined)
      throw new Error(
        `V-Dem : « ${name} » et « ${twin} » désignent ${entry.entity} : un pays figure deux fois dans le tableau`,
      );
    seen.set(entry.entity, name);
    resolved.push({ name, cell, iso3: entry.iso3, entity: entry.entity });
  }
  if (unknown.length > 0)
    throw new Error(
      `V-Dem : nom(s) inconnu(s) d'OWID : ${unknown.map((n) => `« ${n} »`).join(", ")} (ajouter un alias dans data/ref/vdem-names.json)`,
    );
  const missing = owid.filter((e) => !seen.has(e.entity));
  if (missing.length > 0)
    throw new Error(
      `V-Dem : absent(s) du tableau lu, présent(s) chez OWID : ${missing.map((e) => `« ${e.entity} »`).join(", ")}`,
    );
  return resolved;
}

export type OwidMismatch = {
  name: string;
  iso3: string | null;
  cell: string;
  /** OWID's own label (English) for the same year. */
  owidLabel: string;
};

/** Rows where V-Dem and OWID disagree, and the agreement count. Throws under 95 %. */
export function compareWithOwid(
  rows: readonly ResolvedRow[],
  owid: readonly OwidEntry[],
): { matched: number; total: number; mismatches: OwidMismatch[] } {
  const entries = new Map(owid.map((e) => [e.entity, e]));
  const mismatches = rows.flatMap(({ name, cell, iso3, entity }) => {
    const entry = entries.get(entity);
    if (entry === undefined || entry.code === parseRowCell(cell).code)
      return [];
    return [{ name, iso3, cell, owidLabel: entry.label }];
  });
  const matched = rows.length - mismatches.length;
  if (matched / rows.length < MIN_AGREEMENT)
    throw new Error(
      `V-Dem : ${matched} classes sur ${rows.length} concordent avec OWID, moins de ${MIN_AGREEMENT * 100} % : le tableau est mal lu`,
    );
  return { matched, total: rows.length, mismatches };
}
