import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanUpCopies, repoCopy, snapshotOf } from "./add/test-support.ts";
import { loadCountries, publishedIso3 } from "./countries.ts";
import { removeCountries } from "./remove-country.ts";

cleanUpCopies();

describe("removeCountries", () => {
  it("removes the registry line, the snapshots and the fiche, and leaves the other fiches as they are", () => {
    const root = repoCopy();
    const result = removeCountries(root, ["CHE"]);
    expect(result.ok).toBe(true);
    expect(publishedIso3(loadCountries(root))).not.toContain("CHE");
    for (const source of ["comtrade", "worldbank", "imf", "owid", "wikidata"])
      expect(existsSync(join(root, "data/raw", source, "CHE.json"))).toBe(
        false,
      );
    const fiches = snapshotOf(join(root, "public/data/countries"));
    expect(fiches["/CHE.json"]).toBeUndefined();
    expect(JSON.parse(fiches["/index.json"] ?? "").countries).toHaveLength(39);
    for (const [file, content] of Object.entries(
      snapshotOf("public/data/countries"),
    ))
      if (file !== "/CHE.json" && file !== "/index.json")
        expect(fiches[file]).toBe(content);
  });

  it("refuses a country without a fiche and writes nothing", () => {
    const root = repoCopy();
    const before = snapshotOf(root);
    expect(removeCountries(root, ["AUT"]).ok).toBe(false);
    expect(snapshotOf(root)).toEqual(before);
  });

  it("refuses to remove a country that a human note still describes, and writes nothing", () => {
    const root = repoCopy();
    const before = snapshotOf(root);
    const result = removeCountries(root, ["ZAF"]);
    expect(result.ok).toBe(false);
    expect(result.lines.join("\n")).toContain(
      "inutilisée dans data/editorial-notes.json",
    );
    expect(snapshotOf(root)).toEqual(before);
    expect(readFileSync(join(root, "data/countries.json"), "utf8")).toContain(
      "ZAF",
    );
  });
});
