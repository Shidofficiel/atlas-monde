import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

/** Budget de DESIGN.md, section 11, en octets gzip. */
export const BUDGET = {
  mapPageJs: 80 * 1024,
  allCss: 15 * 1024,
} as const;

export type BuildSizes = { mapPageJs: number; allCss: number };

const gzipSize = (file: string): number => gzipSync(readFileSync(file)).length;

/** Fichiers `assets/…js` que la page carte charge : son script et ses `modulepreload`. */
function mapPageScripts(distDir: string): string[] {
  const html = readFileSync(join(distDir, "index.html"), "utf8");
  const pattern =
    /<(?:script|link rel="modulepreload")[^>]*?(?:src|href)="[^"]*\/(assets\/[^"]+\.js)"/g;
  return [...html.matchAll(pattern)].flatMap((match) => match[1] ?? []);
}

/** Taille gzip du JS de la page carte et de toutes les feuilles CSS du build. */
export function measureBuild(distDir: string): BuildSizes {
  const scripts = mapPageScripts(distDir);
  if (scripts.length === 0) {
    throw new Error(`aucun script trouvé dans ${join(distDir, "index.html")}`);
  }
  const stylesheets = readdirSync(join(distDir, "assets")).filter((name) =>
    name.endsWith(".css"),
  );
  const sum = (sizes: number[]): number => sizes.reduce((a, b) => a + b, 0);
  return {
    mapPageJs: sum(scripts.map((file) => gzipSize(join(distDir, file)))),
    allCss: sum(
      stylesheets.map((file) => gzipSize(join(distDir, "assets", file))),
    ),
  };
}

const formatKo = (bytes: number): string => `${(bytes / 1024).toFixed(1)} Ko`;

/** Une ligne par mesure qui dépasse son budget ; vide si tout est dans le budget. */
export function overBudget(sizes: BuildSizes, budget = BUDGET): string[] {
  const labels: Record<keyof BuildSizes, string> = {
    mapPageJs: "JS de la page carte",
    allCss: "CSS",
  };
  return (Object.keys(labels) as (keyof BuildSizes)[])
    .filter((key) => sizes[key] > budget[key])
    .map(
      (key) =>
        `${labels[key]} : ${formatKo(sizes[key])} gzip pour un budget de ${formatKo(budget[key])}`,
    );
}

if (import.meta.main) {
  const sizes = measureBuild(process.argv[2] ?? "dist");
  console.log(
    `budget : JS de la page carte ${formatKo(sizes.mapPageJs)} / ${formatKo(BUDGET.mapPageJs)}, CSS ${formatKo(sizes.allCss)} / ${formatKo(BUDGET.allCss)}`,
  );
  const problems = overBudget(sizes);
  for (const problem of problems) console.error(`budget dépassé, ${problem}`);
  if (problems.length > 0) process.exit(1);
}
