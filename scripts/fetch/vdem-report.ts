// Reads table 1 of the V-Dem Democracy Report (« Regimes of the World ») from the PDF pinned in
// data/ref/vdem-report.json and writes data/raw/vdem/table1-<year>.json: one row per country
// as printed, its ISO3 and a cross-check with Our World in Data.
// The PDF is never read before its SHA-256 equals the pin. Needs `pdftotext` (poppler-utils).
// Usage: node scripts/fetch/vdem-report.ts   (mise run data:vdem)

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { genericFetch, today } from "./common.ts";
import { OWID_CSV_URL } from "./owid.ts";
import {
  compareWithOwid,
  type NameAliases,
  parseNameAliases,
  parseOwidYear,
  resolveRows,
} from "./vdem-resolve.ts";
import {
  PIN_PATH,
  tablePath,
  type VdemPin,
  type VdemTable,
  vdemPin,
} from "./vdem-schema.ts";
import { parseRegimeTable } from "./vdem-table.ts";

const PUBLISHER = "V-Dem Institute, University of Gothenburg";
const ALIASES_PATH = "data/ref/vdem-names.json";

export type ReportInputs = {
  pin: VdemPin;
  aliases: NameAliases;
  owidCsv: string;
  retrievedAt: string;
  fetchPdf: (url: string) => Promise<Uint8Array>;
  /** Text of one page of the PDF, laid out in columns. */
  extractPage: (pdf: Uint8Array, page: number) => string;
};

const sha256Of = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

/** Downloads the pinned PDF and refuses any file whose checksum is not the pin's. */
async function fetchPinnedPdf({
  pin,
  fetchPdf,
}: ReportInputs): Promise<Uint8Array> {
  const pdf = await fetchPdf(pin.url);
  const actual = sha256Of(pdf);
  if (actual !== pin.sha256)
    throw new Error(
      `V-Dem : le PDF téléchargé a pour SHA-256 ${actual}, le repère ${PIN_PATH} attend ${pin.sha256} : rien n'est lu`,
    );
  return pdf;
}

export async function buildVdemTable(inputs: ReportInputs): Promise<VdemTable> {
  const { pin, aliases, owidCsv, retrievedAt, extractPage } = inputs;
  const pdf = await fetchPinnedPdf(inputs);
  const printed = parseRegimeTable(extractPage(pdf, pin.page));
  const owid = parseOwidYear(owidCsv, pin.year);
  const resolved = resolveRows(printed, owid, aliases);
  return {
    source: { ...pin, publisher: PUBLISHER, retrievedAt },
    rows: resolved.map(({ name, cell, iso3 }) => ({ name, cell, iso3 })),
    crossCheck: { owidUrl: OWID_CSV_URL, ...compareWithOwid(resolved, owid) },
  };
}

/** `pdftotext -layout` on one page, the PDF being given on its standard input. */
function pdftotextPage(pdf: Uint8Array, page: number): string {
  return execFileSync(
    "pdftotext",
    ["-layout", "-f", String(page), "-l", String(page), "-", "-"],
    { input: pdf, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] },
  );
}

async function download(url: string): Promise<Uint8Array> {
  const res = await genericFetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function downloadText(url: string): Promise<string> {
  const res = await genericFetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  return res.text();
}

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, "utf8"));

async function refreshVdemTable(): Promise<void> {
  const pin = vdemPin.parse(readJson(PIN_PATH));
  const table = await buildVdemTable({
    pin,
    aliases: parseNameAliases(readJson(ALIASES_PATH)),
    owidCsv: await downloadText(OWID_CSV_URL),
    retrievedAt: today(),
    fetchPdf: download,
    extractPage: pdftotextPage,
  });
  const path = tablePath(pin.year);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(table, null, 2)}\n`);
  const { matched, total, mismatches } = table.crossCheck;
  console.log(
    `V-Dem : ${table.rows.length} lignes écrites dans ${path}, ${matched}/${total} concordent avec OWID`,
  );
  for (const m of mismatches)
    console.log(
      `  écart : ${m.name} (${m.iso3 ?? "sans ISO3"}) ${m.cell} selon V-Dem, « ${m.owidLabel} » selon OWID`,
    );
}

if (import.meta.main) {
  refreshVdemTable().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
