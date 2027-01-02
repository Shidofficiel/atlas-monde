import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { daysBetween } from "../src/dates.ts";
import { checkLinks } from "./links/check-all.ts";
import type { LinkResult } from "./links/check-url.ts";
import { collectUrls } from "./links/collect.ts";

/** Même seuil que le bandeau d'obsolescence du panneau (`STALE_BANNER_DAYS`). */
export const MAX_PROFILE_AGE_DAYS = 180;

export type StaleProfile = {
  iso3: string;
  generatedAt: string;
  ageDays: number;
};

/** Fiches dont `generatedAt` a plus de 180 jours par rapport à `today` (AAAA-MM-JJ). */
export function findStaleProfiles(root: string, today: string): StaleProfile[] {
  const dir = join(root, "public/data/countries");
  if (!existsSync(dir)) return [];
  const stale: StaleProfile[] = [];
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".json") || file === "index.json") continue;
    const iso3 = file.replace(/\.json$/, "");
    const generatedAt = String(
      (
        JSON.parse(readFileSync(join(dir, file), "utf8")) as {
          generatedAt?: unknown;
        }
      ).generatedAt,
    );
    const ageDays = daysBetween(generatedAt, today);
    // Date illisible (NaN) : signalée aussi, une fiche sans date n'est pas fraîche.
    if (!(ageDays <= MAX_PROFILE_AGE_DAYS))
      stale.push({ iso3, generatedAt, ageDays });
  }
  return stale;
}

export type AuditInput = {
  date: string;
  stale: StaleProfile[];
  links: LinkResult[];
};

/** Rapport Markdown de l'issue ; chaîne vide quand il n'y a rien à signaler (les avertissements seuls n'ouvrent pas d'issue). */
export function renderReport({ date, stale, links }: AuditInput): string {
  const dead = links.filter((l) => l.status === "fail");
  if (stale.length === 0 && dead.length === 0) return "";
  const lines = [`Audit hebdomadaire du ${date}.`, ""];
  if (stale.length > 0) {
    lines.push(
      `## Fiches à rafraîchir (plus de ${MAX_PROFILE_AGE_DAYS} jours)`,
      "",
      "Lancer `mise run data:refresh`, relire les écarts `divergent`, puis ouvrir une PR.",
      "",
    );
    for (const s of stale)
      lines.push(
        `- ${s.iso3} : généré le ${s.generatedAt} (${Number.isNaN(s.ageDays) ? "date illisible" : `${s.ageDays} j`})`,
      );
    lines.push("");
  }
  if (dead.length > 0) {
    lines.push("## Liens morts", "");
    for (const l of dead)
      lines.push(`- ${l.url} : ${l.detail} (${l.files.join(", ")})`);
    lines.push("");
  }
  return lines.join("\n");
}

if (import.meta.main) {
  const out = process.argv[2] ?? "audit-report.md";
  const date = new Date().toISOString().slice(0, 10);
  const stale = findStaleProfiles(".", date);
  const links = await checkLinks(collectUrls("."));
  const report = renderReport({ date, stale, links });
  // Fichier vide = rien à signaler : le workflow n'ouvre alors pas d'issue.
  writeFileSync(out, report);
  console.log(
    `audit : ${stale.length} fiche(s) ancienne(s), ${links.filter((l) => l.status === "fail").length} lien(s) mort(s), ${links.filter((l) => l.status === "warn").length} avertissement(s)`,
  );
  if (report) console.log(report);
}
