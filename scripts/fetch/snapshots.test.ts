import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crossCheck } from "../../src/crosscheck.ts";
import { latestNonNull, MVP_ISO3 } from "./common.ts";
import { alignImf, imfSnapshot } from "./imf.ts";
import { OWID_CSV_URL, owidSnapshot } from "./owid.ts";
import { wikidataQueryUrl, wikidataSnapshot } from "./wikidata.ts";
import { WB_INDICATORS, wbSnapshot } from "./worldbank.ts";

const read = (dir: string, iso3: string): unknown =>
  JSON.parse(readFileSync(join("data/raw", dir, `${iso3}.json`), "utf8"));

describe("snapshots versionnés (hors ligne)", () => {
  it.each(["worldbank", "imf", "owid", "wikidata"])(
    "%s : un fichier par pays du MVP",
    (dir) => {
      const files = readdirSync(join("data/raw", dir)).sort();
      expect(files).toEqual(MVP_ISO3.map((c) => `${c}.json`).sort());
    },
  );

  it.each(MVP_ISO3)(
    "%s : snapshots valides, requête et date enregistrées",
    (iso3) => {
      const wb = wbSnapshot.parse(read("worldbank", iso3));
      const imf = imfSnapshot.parse(read("imf", iso3));
      expect(wb.iso3).toBe(iso3);
      expect(imf.iso3).toBe(iso3);
      expect(Object.keys(wb.indicators).sort()).toEqual(
        Object.keys(WB_INDICATORS).sort(),
      );
      for (const ind of [
        ...Object.values(wb.indicators),
        ...Object.values(imf.indicators),
      ]) {
        expect(ind.queryUrl).toMatch(/^https:\/\//);
        expect(ind.queryUrl).toContain(iso3);
      }
      expect(wb.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(imf.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    },
  );

  it.each(MVP_ISO3)(
    "%s : PIB et population recoupés sur la même année",
    (iso3) => {
      const wb = wbSnapshot.parse(read("worldbank", iso3));
      const imf = imfSnapshot.parse(read("imf", iso3));
      for (const [key, tol] of [
        ["gdp", 5],
        ["population", 3],
      ] as const) {
        const latest = latestNonNull(wb.indicators[key]?.observations ?? []);
        expect(latest).toBeDefined();
        const other = alignImf(imf, key, latest?.year ?? 0);
        expect(other?.refYear).toBe(latest?.year);
        if (latest && other) {
          // Sanity only: status is not asserted, data changes between refreshes.
          expect(
            crossCheck(latest.value, other.value, tol).deltaPct,
          ).toBeLessThan(50);
        }
      }
    },
  );

  it.each(MVP_ISO3)(
    "%s : politique, requête exacte et date enregistrées",
    (iso3) => {
      const owid = owidSnapshot.parse(read("owid", iso3));
      const wd = wikidataSnapshot.parse(read("wikidata", iso3));
      expect(owid.iso3).toBe(iso3);
      expect(wd.iso3).toBe(iso3);
      expect(owid.queryUrl).toBe(OWID_CSV_URL);
      expect(wd.queryUrl).toBe(wikidataQueryUrl(iso3));
      for (const snap of [owid, wd])
        expect(snap.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    },
  );
});
