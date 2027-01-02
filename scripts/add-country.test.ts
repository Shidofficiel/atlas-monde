import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cleanUpCopies,
  NOW,
  replayCommitted,
  repoCopy,
  snapshotOf,
} from "./add/test-support.ts";
import { ADD_STAGING_DIR, addCountries, parseAddArgs } from "./add-country.ts";
import { loadCountries, publishedIso3 } from "./countries.ts";

cleanUpCopies();

const fiches = (root: string) =>
  snapshotOf(join(root, "public/data/countries"));
const raw = (root: string) => snapshotOf(join(root, "data/raw"));
const STAGED = "/.staging/add/";
/** The snapshots that are published (not the staged ones). */
const published = (root: string) =>
  Object.fromEntries(
    Object.entries(raw(root)).filter(([file]) => !file.includes("/.staging/")),
  );
const registry = (root: string) =>
  readFileSync(join(root, "data/countries.json"), "utf8");

describe("addCountries", () => {
  it("adds back a country: its fiche is the committed one, every other file is untouched", async () => {
    const root = repoCopy(["CHE"]);
    const before = raw(root);
    const { fetchers, calls } = replayCommitted();
    const result = await addCountries(["CHE"], {
      root,
      now: NOW,
      fetchers,
      wave: 1,
    });
    expect(result.ok).toBe(true);
    expect(result.lines[0]).toBe("CHE Suisse (vague 1)");
    expect(fiches(root)).toEqual(snapshotOf("public/data/countries"));
    for (const source of ["comtrade", "worldbank", "imf", "owid", "wikidata"])
      expect(calls[source]).toEqual([["CHE"]]);
    const after = raw(root);
    for (const [file, content] of Object.entries(before))
      expect(after[file]).toBe(content);
    expect(Object.keys(after).filter((f) => !(f in before))).toHaveLength(5);
    expect(publishedIso3(loadCountries(root))).toContain("CHE");
    expect(existsSync(join(root, ADD_STAGING_DIR, "wikidata/CHE.json"))).toBe(
      false,
    );
  });

  it("a later retrieval date changes only the new fiche and the index, never the other fiches", async () => {
    const root = repoCopy(["CHE"]);
    const before = fiches(root);
    const { fetchers } = replayCommitted({
      edit: (_source, snapshot) => {
        snapshot.retrievedAt = "2027-01-20";
      },
    });
    const now = new Date("2027-01-20T10:00:00Z");
    expect((await addCountries(["CHE"], { root, now, fetchers })).ok).toBe(
      true,
    );
    const after = fiches(root);
    for (const [file, content] of Object.entries(before)) {
      if (file !== "/CHE.json" && file !== "/index.json")
        expect(after[file]).toBe(content);
    }
    expect(JSON.parse(after["/CHE.json"] ?? "").generatedAt).toBe("2027-01-20");
    expect(JSON.parse(after["/index.json"] ?? "").generatedAt).toBe(
      "2027-01-20",
    );
  });

  it("uses the latest wave of the registry unless told otherwise", async () => {
    const root = repoCopy(["CHE"]);
    const { fetchers } = replayCommitted();
    await addCountries(["CHE"], { root, now: NOW, fetchers });
    expect(registry(root)).toContain('{ "iso3": "CHE", "wave": 1 }');
  });

  it("refuses a withheld country with its sourced reason and the registry line, and writes nothing", async () => {
    const root = repoCopy();
    const before = {
      raw: raw(root),
      fiches: fiches(root),
      registry: registry(root),
    };
    const { fetchers, calls } = replayCommitted();
    const result = await addCountries(["AFG"], { root, now: NOW, fetchers });
    expect(result.ok).toBe(false);
    const text = result.lines.join("\n");
    expect(text).toContain(
      "AFG : pas de fiche possible. Pas de chiffres du commerce publiés par l'ONU",
    );
    expect(text).toContain("comtradeapi.un.org");
    expect(text).toContain(
      '{"iso3":"AFG","status":"withheld","reason":"trade-not-reported"}',
    );
    expect(calls).toEqual({});
    expect({
      raw: raw(root),
      fiches: fiches(root),
      registry: registry(root),
    }).toEqual(before);
  });

  it("one refused country stops the whole request", async () => {
    const root = repoCopy(["CHE"]);
    const { fetchers, calls } = replayCommitted();
    const result = await addCountries(["CHE", "AFG"], {
      root,
      now: NOW,
      fetchers,
    });
    expect(result.ok).toBe(false);
    expect(calls).toEqual({});
    expect(publishedIso3(loadCountries(root))).not.toContain("CHE");
  });

  it("refuses a code that is not on the map and a malformed one", async () => {
    const root = repoCopy();
    const { fetchers } = replayCommitted();
    const result = await addCountries(["XXX", "de"], {
      root,
      now: NOW,
      fetchers,
    });
    expect(result.ok).toBe(false);
    expect(result.lines.join("\n")).toContain("XXX : absent de la carte");
    expect(result.lines.join("\n")).toContain("de : code ISO3 invalide");
  });

  it("leaves a country that already has a fiche alone", async () => {
    const root = repoCopy();
    const before = { raw: raw(root), fiches: fiches(root) };
    const { fetchers, calls } = replayCommitted();
    const result = await addCountries(["FRA"], { root, now: NOW, fetchers });
    expect(result.ok).toBe(true);
    expect(result.lines[0]).toContain("FRA : a déjà une fiche");
    expect(calls).toEqual({});
    expect({ raw: raw(root), fiches: fiches(root) }).toEqual(before);
  });

  it("a source that fails publishes nothing, and the same command resumes without asking again what was fetched", async () => {
    const root = repoCopy(["CHE"]);
    const before = { raw: published(root), registry: registry(root) };
    const broken = replayCommitted({ failing: "wikidata" });
    const failed = await addCountries(["CHE"], {
      root,
      now: NOW,
      fetchers: broken.fetchers,
    });
    expect(failed.ok).toBe(false);
    expect(failed.lines.join("\n")).toContain("wikidata : connexion coupée");
    expect(published(root)).toEqual(before.raw);
    expect(registry(root)).toBe(before.registry);
    expect(
      Object.keys(raw(root)).filter((f) => f.includes(STAGED)),
    ).toHaveLength(4);

    const working = replayCommitted();
    const resumed = await addCountries(["CHE"], {
      root,
      now: NOW,
      fetchers: working.fetchers,
    });
    expect(resumed.ok).toBe(true);
    expect(working.calls).toEqual({ wikidata: [["CHE"]] });
    expect(fiches(root)).toEqual(snapshotOf("public/data/countries"));
  });

  it("staged snapshots older than 7 days are fetched again", async () => {
    const root = repoCopy(["CHE"]);
    const broken = replayCommitted({ failing: "wikidata" });
    await addCountries(["CHE"], { root, now: NOW, fetchers: broken.fetchers });
    const later = new Date("2027-01-12T10:00:00Z");
    const fresh = replayCommitted();
    await addCountries(["CHE"], { root, now: later, fetchers: fresh.fetchers });
    expect(Object.keys(fresh.calls).sort()).toEqual([
      "comtrade",
      "imf",
      "owid",
      "wikidata",
      "worldbank",
    ]);
  });

  it("figures that cannot be published add nothing and keep the fetched snapshots for the retry", async () => {
    const root = repoCopy(["CHE"]);
    const before = {
      raw: raw(root),
      fiches: fiches(root),
      registry: registry(root),
    };
    const { fetchers } = replayCommitted({
      edit: (source, snapshot) => {
        if (source !== "worldbank") return;
        const gdp = (
          snapshot.indicators as Record<
            string,
            { observations: { value: number | null }[] }
          >
        ).gdp;
        for (const o of gdp?.observations ?? [])
          if (o.value !== null) o.value *= 3;
      },
    });
    const result = await addCountries(["CHE"], { root, now: NOW, fetchers });
    expect(result.ok).toBe(false);
    expect(result.lines.join("\n")).toContain("CHE");
    expect(result.lines.join("\n")).toContain("Rien n'a été ajouté");
    const kept = raw(root);
    for (const [file, content] of Object.entries(before.raw))
      expect(kept[file]).toBe(content);
    expect(fiches(root)).toEqual(before.fiches);
    expect(registry(root)).toBe(before.registry);
    expect(existsSync(join(root, ADD_STAGING_DIR, "worldbank/CHE.json"))).toBe(
      true,
    );
  });
});

describe("parseAddArgs", () => {
  it("reads codes separated by commas or spaces and the wave", () => {
    expect(parseAddArgs(["DEU,GBR", "ITA", "--wave", "2"])).toEqual({
      iso3s: ["DEU", "GBR", "ITA"],
      wave: 2,
    });
    expect(parseAddArgs(["DEU", "--wave=3"])).toEqual({
      iso3s: ["DEU"],
      wave: 3,
    });
    expect(parseAddArgs(["DEU"])).toEqual({ iso3s: ["DEU"] });
  });
  it("refuses a missing code, a bad wave and an unknown option", () => {
    expect(() => parseAddArgs([])).toThrow("Usage");
    expect(() => parseAddArgs(["DEU", "--wave", "x"])).toThrow("--wave");
    expect(() => parseAddArgs(["DEU", "--force"])).toThrow("Option inconnue");
  });
});
