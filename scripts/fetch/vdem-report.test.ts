import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { OWID_2025_CSV, PAGE_TEXT } from "./vdem-fixtures.ts";
import { buildVdemTable } from "./vdem-report.ts";
import { parseNameAliases } from "./vdem-resolve.ts";
import { vdemPin } from "./vdem-schema.ts";

const pdfBytes = new TextEncoder().encode(
  "not a real pdf, only its checksum matters",
);
const sha256 = createHash("sha256").update(pdfBytes).digest("hex");
const pin = vdemPin.parse({
  name: "V-Dem Democracy Report 2026, table 1",
  url: "https://example.org/report.pdf",
  page: 15,
  year: 2025,
  sha256,
});
const aliases = parseNameAliases(
  JSON.parse(readFileSync("data/ref/vdem-names.json", "utf8")),
);

function deps(bytes: Uint8Array) {
  return {
    pin,
    aliases,
    owidCsv: OWID_2025_CSV,
    retrievedAt: "2027-01-02",
    fetchPdf: vi.fn(async () => bytes),
    extractPage: vi.fn(() => PAGE_TEXT),
  };
}

describe("buildVdemTable", () => {
  it("lit la page du PDF dont la somme de contrôle est celle du repère", async () => {
    const d = deps(pdfBytes);
    const table = await buildVdemTable(d);
    expect(d.extractPage).toHaveBeenCalledWith(pdfBytes, 15);
    expect(table.rows).toHaveLength(179);
    expect(table.source).toMatchObject({
      page: 15,
      year: 2025,
      retrievedAt: "2027-01-02",
      sha256,
    });
    expect(table.crossCheck.matched).toBe(176);
    expect(table.crossCheck.mismatches.map((m) => m.name).sort()).toEqual([
      "Madagascar",
      "Palestine/West Bank",
      "Uzbekistan",
    ]);
  });

  it("refuse un PDF dont la somme de contrôle diffère, sans l'ouvrir", async () => {
    const other = new TextEncoder().encode("another file");
    const d = deps(other);
    await expect(buildVdemTable(d)).rejects.toThrow(/SHA-256/);
    expect(d.extractPage).not.toHaveBeenCalled();
  });
});
