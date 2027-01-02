// Real recorded inputs of the V-Dem table tests (see fixtures/README.md).
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (name: string): string =>
  readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");

/** `pdftotext -layout -f 15 -l 15` on the Democracy Report 2026: the page of table 1. */
export const PAGE_TEXT = read("vdem-table1-page15.txt");

/** OWID's political-regime.csv reduced to the year 2025. */
export const OWID_2025_CSV = read("owid-political-regime-2025.csv");
