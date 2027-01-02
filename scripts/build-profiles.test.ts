import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ASOF } from "./build/test-support.ts";
import { buildAll } from "./build-profiles.ts";
import { MVP_ISO3 } from "./fetch/common.ts";
import { validateAll } from "./validate.ts";

const roots: string[] = [];
/** Copie jetable des entrées du build (snapshots, géodonnées, registre, notes). */
function sandbox(): string {
  const root = mkdtempSync(join(tmpdir(), "atlas-build-"));
  roots.push(root);
  cpSync("data", join(root, "data"), { recursive: true });
  mkdirSync(join(root, "public/geo"), { recursive: true });
  cpSync(
    "public/geo/world-50m.topo.json",
    join(root, "public/geo/world-50m.topo.json"),
  );
  return root;
}
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

const readAll = (root: string): Record<string, string> => {
  const dir = join(root, "public/data/countries");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => [f, readFileSync(join(dir, f), "utf8")]),
  );
};

describe("buildAll", () => {
  it("deux exécutions donnent des octets identiques", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    const first = readAll(root);
    expect(buildAll(root)).toEqual([]);
    expect(readAll(root)).toEqual(first);
  });

  it("les fiches versionnées sont exactement celles que les snapshots produisent", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    const fresh = readAll(root);
    expect(Object.keys(fresh)).toEqual(
      [...MVP_ISO3.map((c) => `${c}.json`), "index.json"].sort(),
    );
    expect(readAll(".")).toEqual(fresh);
  });

  it("les 10 fiches passent validate", () => {
    const root = sandbox();
    expect(buildAll(root)).toEqual([]);
    expect(validateAll(root)).toEqual([]);
  });

  it("une note sans écart divergent correspondant fait échouer le build", () => {
    const root = sandbox();
    const file = join(root, "data/editorial-notes.json");
    const n = JSON.parse(readFileSync(file, "utf8"));
    n.crosscheck["XXX.gdp"] = { refYear: 2025, deltaPct: 1, note: "orpheline" };
    writeFileSync(file, JSON.stringify(n));
    expect(buildAll(root).join("\n")).toMatch(/XXX\.gdp : note inutilisée/);
  });

  it("une surcharge sur un pays sans fiche fait échouer le build", () => {
    const root = sandbox();
    const file = join(root, "data/editorial-overrides.json");
    const o = JSON.parse(readFileSync(file, "utf8"));
    o.headOfGovernment.XXX = o.headOfGovernment.SAU;
    writeFileSync(file, JSON.stringify(o));
    expect(buildAll(root).join("\n")).toMatch(
      /XXX : surcharge inutilisée dans data\/editorial-overrides.json/,
    );
  });

  it("l'index liste les 10 pays avec leur nom français", () => {
    const root = sandbox();
    buildAll(root);
    const index = JSON.parse(readAll(root)["index.json"] ?? "");
    expect(index.generatedAt).toBe(ASOF);
    expect(index.countries).toHaveLength(10);
    expect(index.countries).toContainEqual({ iso3: "FRA", nameFr: "France" });
  });

  it("sans donnée dans la fenêtre : aucune fiche, erreur et code de sortie non nul", () => {
    const root = sandbox();
    const file = join(root, "data/raw/comtrade/FRA.json");
    const snap = JSON.parse(readFileSync(file, "utf8"));
    snap.refYear = 2020;
    writeFileSync(file, JSON.stringify(snap));
    const errors = buildAll(root);
    expect(errors.join("\n")).toMatch(/FRA.*aucune donnée Comtrade/);
    expect(existsSync(join(root, "public/data/countries"))).toBe(false);

    const run = spawnSync(
      process.execPath,
      [resolve("scripts/build-profiles.ts")],
      { cwd: root, encoding: "utf8" },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("rien n'a été écrit");
    expect(existsSync(join(root, "public/data/countries"))).toBe(false);
  });
});
