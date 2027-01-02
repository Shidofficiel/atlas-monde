import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findStaleProfiles, renderReport } from "./audit.ts";

const roots: string[] = [];
function sandbox(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "atlas-audit-"));
  roots.push(root);
  mkdirSync(join(root, "public/data/countries"), { recursive: true });
  for (const [iso3, generatedAt] of Object.entries(files)) {
    writeFileSync(
      join(root, `public/data/countries/${iso3}.json`),
      JSON.stringify({ iso3, generatedAt }),
    );
  }
  writeFileSync(
    join(root, "public/data/countries/index.json"),
    JSON.stringify({ generatedAt: "2000-01-01", countries: [] }),
  );
  return root;
}
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

describe("findStaleProfiles", () => {
  it("signale une fiche dont generatedAt a plus de 180 jours, pas à 180", () => {
    // 2026-12-15 + 180 j = 2027-06-13
    const root = sandbox({ AAA: "2026-12-15" });
    expect(findStaleProfiles(root, "2027-06-13")).toEqual([]);
    const stale = findStaleProfiles(root, "2027-06-14");
    expect(stale.map((s) => [s.iso3, s.ageDays])).toEqual([["AAA", 181]]);
  });

  it("calcule l'âge par rapport à la date du jour", () => {
    const root = sandbox({ AAA: "2026-12-15", BBB: "2026-06-01" });
    expect(findStaleProfiles(root, "2027-01-02")).toEqual([
      { iso3: "BBB", generatedAt: "2026-06-01", ageDays: 215 },
    ]);
  });

  it("ignore index.json et signale une date illisible", () => {
    const root = sandbox({ AAA: "pas une date" });
    const stale = findStaleProfiles(root, "2027-01-02");
    expect(stale).toHaveLength(1);
    expect(stale[0]?.iso3).toBe("AAA");
  });
});

describe("renderReport", () => {
  it("est vide quand tout va bien (avertissements seuls compris)", () => {
    expect(
      renderReport({
        date: "2027-01-02",
        stale: [],
        links: [
          {
            url: "https://x.example",
            status: "warn",
            detail: "429",
            files: ["A.json"],
          },
        ],
      }),
    ).toBe("");
  });

  it("liste les fiches anciennes et les liens morts", () => {
    const md = renderReport({
      date: "2027-01-02",
      stale: [{ iso3: "FRA", generatedAt: "2026-06-01", ageDays: 215 }],
      links: [
        {
          url: "https://x.example/dead",
          status: "fail",
          detail: "HTTP 404",
          files: ["FRA.json"],
        },
        {
          url: "https://x.example/ok",
          status: "ok",
          detail: "HTTP 200",
          files: [],
        },
      ],
    });
    expect(md).toContain("FRA");
    expect(md).toContain("215");
    expect(md).toContain("https://x.example/dead");
    expect(md).toContain("HTTP 404");
    expect(md).not.toContain("https://x.example/ok");
  });
});
