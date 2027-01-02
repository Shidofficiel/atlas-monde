import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadCountries, publishedIso3 } from "../countries.ts";
import { refs } from "./comtrade-fixtures.ts";
import { singleQueryUrl } from "./comtrade-query.ts";
import { reporterOf } from "./comtrade-reporters.ts";
import { comtradeSnapshot } from "./comtrade-snapshot.ts";

describe("reference data", () => {
  it("labels the 97 HS2 chapters in French", async () => {
    const { chapters } = await refs();
    const expected = Array.from({ length: 97 }, (_, i) =>
      String(i + 1).padStart(2, "0"),
    );
    expect(Object.keys(chapters).sort()).toEqual(expected);
    for (const label of Object.values(chapters)) {
      expect(label.trim().length).toBeGreaterThan(3);
    }
    expect(chapters["84"]).toMatch(/^Réacteurs nucléaires, chaudières/);
  });

  it("cites its sources", async () => {
    for (const file of ["hs2-fr", "m49-iso3", "comtrade-reporters"]) {
      const json = JSON.parse(
        await readFile(`data/ref/${file}.json`, "utf8"),
      ) as { source: { url: string; retrievedAt: string } };
      expect(json.source.url).toMatch(/^https:\/\//);
      expect(json.source.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("has a reporter for every published country, and the area table agrees on its ISO3", async () => {
    const { countries, reporters } = await refs();
    for (const iso3 of publishedIso3(loadCountries())) {
      const { code } = reporterOf(reporters, iso3);
      expect(countries[String(code)]).toBe(iso3);
    }
  });

  it("keeps World, nes areas, bunkers and free zones out of the countries", async () => {
    const { countries, aggregates } = await refs();
    for (const code of ["0", "899", "837", "838", "839", "490", "568"]) {
      expect(aggregates[code]).toBeDefined();
      expect(countries[code]).toBeUndefined();
    }
    for (const iso3 of Object.values(countries)) {
      expect(iso3).toMatch(/^[A-Z]{3}$/);
    }
  });
});

describe("committed snapshots", () => {
  it("are valid and come from the recorded query URLs", async () => {
    const dir = "data/raw/comtrade";
    for (const file of (await readdir(dir)).filter((f) =>
      f.endsWith(".json"),
    )) {
      const snap = comtradeSnapshot.parse(
        JSON.parse(await readFile(join(dir, file), "utf8")),
      );
      expect(file).toBe(`${snap.iso3}.json`);
      expect(snap.exports.totalQueryUrl).toBe(
        singleQueryUrl({
          reporterCode: snap.reporterCode,
          year: snap.refYear,
          flow: "X",
          kind: "total",
        }),
      );
    }
  });
});
