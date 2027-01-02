// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectNewUrls, collectUrls } from "./collect.ts";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "atlas-links-"));
  mkdirSync(join(root, "data"), { recursive: true });
  mkdirSync(join(root, "public/data/countries"), { recursive: true });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const writeJson = (path: string, value: unknown) =>
  writeFileSync(join(root, path), JSON.stringify(value));

const fiche = (iso3: string, ...urls: string[]) => ({
  iso3,
  facts: urls.map((humanUrl) => ({
    humanUrl,
    queryUrl: "https://api.example/q",
  })),
});

/** Git isolé du dépôt englobant : un hook de commit exporte `GIT_DIR` et `GIT_INDEX_FILE`. */
const gitEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

const git = (...args: string[]) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8", env: gitEnv });

function commitAll(message: string) {
  git("add", "-A");
  git(
    "-c",
    "core.hooksPath=/dev/null",
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.org",
    "commit",
    "-q",
    "-m",
    message,
  );
}

describe("collectUrls", () => {
  it("lit les liens humains et le registre, sans les URL d'API ni les doublons", () => {
    writeJson("data/sources.json", {
      sources: [{ id: "a", methodologyUrl: "https://a.example/m" }],
    });
    const fact = {
      queryUrl: "https://api.example/q",
      humanUrl: "https://a.example/h",
      crossCheck: { queryUrl: "https://api.example/q2" },
    };
    writeJson("public/data/countries/FRA.json", {
      iso3: "FRA",
      economy: { gdp: fact, pop: fact },
    });
    const urls = collectUrls(root);
    expect([...urls.keys()].sort()).toEqual([
      "https://a.example/h",
      "https://a.example/m",
    ]);
    expect(urls.get("https://a.example/h")).toEqual(["FRA.json"]);
  });

  it("regroupe sous une seule entrée un lien cité par plusieurs fiches", () => {
    writeJson("data/sources.json", { sources: [] });
    writeJson("public/data/countries/FRA.json", fiche("FRA", "https://a/h"));
    writeJson("public/data/countries/DEU.json", fiche("DEU", "https://a/h"));
    expect(collectUrls(root).get("https://a/h")).toEqual([
      "DEU.json",
      "FRA.json",
    ]);
  });
});

describe("collectNewUrls", () => {
  beforeEach(() => {
    git("init", "-q");
    writeJson("data/sources.json", {
      sources: [{ methodologyUrl: "https://a/m" }],
    });
    writeJson(
      "public/data/countries/FRA.json",
      fiche("FRA", "https://a/h1", "https://a/h2"),
    );
    commitAll("base");
  });

  it("sans changement, rien n'est à tester", () => {
    expect(collectNewUrls(root, "HEAD").size).toBe(0);
  });

  it("une fiche ajoutée : seules ses URL nouvelles sont testées", () => {
    writeJson(
      "public/data/countries/DEU.json",
      fiche("DEU", "https://a/h1", "https://a/h3"),
    );
    const urls = collectNewUrls(root, "HEAD");
    expect([...urls]).toEqual([["https://a/h3", ["DEU.json"]]]);
  });

  it("une URL modifiée dans une fiche existante est testée", () => {
    writeJson(
      "public/data/countries/FRA.json",
      fiche("FRA", "https://a/h1", "https://a/h2-bis"),
    );
    expect([...collectNewUrls(root, "HEAD").keys()]).toEqual([
      "https://a/h2-bis",
    ]);
  });

  it("une nouvelle source du registre est testée", () => {
    writeJson("data/sources.json", {
      sources: [
        { methodologyUrl: "https://a/m" },
        { methodologyUrl: "https://b/m" },
      ],
    });
    expect([...collectNewUrls(root, "HEAD").keys()]).toEqual(["https://b/m"]);
  });

  it("une référence inconnue est une erreur claire", () => {
    expect(() => collectNewUrls(root, "origin/absente")).toThrow(
      /origin\/absente/,
    );
  });
});
