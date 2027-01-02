import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BUDGET, measureBuild, overBudget } from "./size-budget.ts";

const roots: string[] = [];

/** Un faux `dist/` : le HTML de la page carte, un script, un préchargé, une feuille, et la page Crédits. */
function fakeBuild(assets: Record<string, Buffer | string>): string {
  const root = mkdtempSync(join(tmpdir(), "atlas-size-"));
  roots.push(root);
  mkdirSync(join(root, "assets"));
  writeFileSync(
    join(root, "index.html"),
    `<script type="module" src="/atlas-monde/assets/main.js"></script>
     <link rel="modulepreload" href="/atlas-monde/assets/shared.js">
     <link rel="stylesheet" href="/atlas-monde/assets/main.css">`,
  );
  for (const [name, content] of Object.entries(assets)) {
    writeFileSync(join(root, "assets", name), content);
  }
  return root;
}
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

// Des octets aléatoires ne se compressent pas : la taille gzip est celle du fichier.
const incompressible = (kilobytes: number): Buffer =>
  randomBytes(kilobytes * 1024);

describe("measureBuild", () => {
  it("additionne le script de la page carte et ses modules préchargés, pas les autres pages", () => {
    const root = fakeBuild({
      "main.js": incompressible(10),
      "shared.js": incompressible(5),
      "credits.js": incompressible(50),
      "main.css": "a{color:red}",
    });
    const { mapPageJs } = measureBuild(root);
    expect(mapPageJs).toBeGreaterThan(15 * 1024);
    expect(mapPageJs).toBeLessThan(16 * 1024);
  });

  it("additionne toutes les feuilles CSS du build", () => {
    const root = fakeBuild({
      "main.js": "",
      "shared.js": "",
      "main.css": incompressible(3),
      "credits.css": incompressible(2),
    });
    const { allCss } = measureBuild(root);
    expect(allCss).toBeGreaterThan(5 * 1024);
    expect(allCss).toBeLessThan(6 * 1024);
  });
});

describe("overBudget", () => {
  it("ne dit rien quand tout est dans le budget", () => {
    expect(overBudget({ mapPageJs: BUDGET.mapPageJs, allCss: 1000 })).toEqual(
      [],
    );
  });

  it("échoue sur un bundle gonflé", () => {
    const root = fakeBuild({
      "main.js": incompressible(81),
      "shared.js": "",
      "main.css": "a{color:red}",
    });
    const problems = overBudget(measureBuild(root));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("JS de la page carte");
  });

  it("échoue sur un CSS gonflé", () => {
    const problems = overBudget({ mapPageJs: 1000, allCss: BUDGET.allCss + 1 });
    expect(problems).toEqual([expect.stringContaining("CSS")]);
  });
});
