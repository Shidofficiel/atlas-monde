import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type CountryProfile,
  type CrossCheck,
  countryProfile,
  type Measure,
} from "../src/schema/profile.ts";
import {
  type CrosscheckConfig,
  crosscheckConfig,
  sourcesRegistry,
} from "../src/schema/registry.ts";

/** Écart de fraîcheur maximal (années) entre generatedAt et refYear. */
const MAX_AGE_YEARS = { economy: 3, politics: 2 } as const;
/** Âge maximal (jours) de retrievedAt par rapport à generatedAt. */
const MAX_RETRIEVAL_AGE_DAYS = 30;
/** Marge d'arrondi admise sur le `deltaPct` stocké (points de pourcentage). */
const DELTA_ROUNDING = 0.05;

export type Registry = { sourceIds: Set<string>; crosscheck: CrosscheckConfig };

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

/** Charge et valide `data/sources.json` et `data/crosscheck.config.json` sous `root`. */
export function loadRegistry(root: string): Registry {
  const sources = sourcesRegistry.parse(
    readJson(join(root, "data/sources.json")),
  );
  const crosscheck = crosscheckConfig.parse(
    readJson(join(root, "data/crosscheck.config.json")),
  );
  const sourceIds = new Set(sources.sources.map((s) => s.id));
  for (const [name, ind] of Object.entries(crosscheck.indicators)) {
    for (const id of [ind.primary, ind.secondary]) {
      if (!sourceIds.has(id))
        throw new Error(
          `crosscheck.config.json : ${name} cite la source inconnue « ${id} »`,
        );
    }
  }
  return { sourceIds, crosscheck };
}

const dayMs = 86_400_000;
const toMs = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);

type Fact = {
  path: string;
  sourceId: string;
  refYear: number;
  retrievedAt: string;
  group: keyof typeof MAX_AGE_YEARS;
  crossCheck?: CrossCheck | undefined;
};

function collectFacts(p: CountryProfile): {
  facts: Fact[];
  measures: [string, string, Measure][];
} {
  const facts: Fact[] = [];
  const measures: [string, string, Measure][] = [];
  const add = (
    path: string,
    group: Fact["group"],
    f: Omit<Fact, "path" | "group">,
  ) => facts.push({ ...f, path, group });

  const { sectorShares, ...economy } = p.economy;
  for (const [key, f] of Object.entries(economy))
    add(`economy.${key}`, "economy", f);
  for (const [key, f] of Object.entries(sectorShares)) {
    add(`economy.sectorShares.${key}`, "economy", f);
  }
  for (const [key, f] of Object.entries(p.politics ?? {}))
    add(`politics.${key}`, "politics", f);

  const { gdp, population, exportsGoods, importsGoods } = p.economy;
  for (const [key, m] of Object.entries({
    gdp,
    population,
    exportsGoods,
    importsGoods,
  })) {
    measures.push([`economy.${key}`, key, m]);
  }
  for (const [key, m] of Object.entries(sectorShares)) {
    measures.push([`economy.sectorShares.${key}`, key, m]);
  }
  return { facts, measures };
}

/** Valide une fiche déjà lue (JSON brut). Renvoie la liste des erreurs, vide si la fiche est valide. */
export function validateProfile(raw: unknown, registry: Registry): string[] {
  const parsed = countryProfile.safeParse(raw);
  if (!parsed.success) {
    return parsed.error.issues.map(
      (i) => `${i.path.join(".") || "(racine)"} : ${i.message}`,
    );
  }
  const profile = parsed.data;
  const errors: string[] = [];
  const generatedYear = Number(profile.generatedAt.slice(0, 4));
  const { facts, measures } = collectFacts(profile);

  for (const f of facts) {
    for (const [where, id] of [
      [f.path, f.sourceId],
      ...(f.crossCheck
        ? [[`${f.path}.crossCheck`, f.crossCheck.sourceId] as const]
        : []),
    ]) {
      if (!registry.sourceIds.has(id))
        errors.push(
          `${where}.sourceId inconnu : « ${id} » (absent de data/sources.json)`,
        );
    }
    if (f.refYear > generatedYear) {
      errors.push(
        `${f.path}.refYear postérieur à generatedAt (${f.refYear} > ${generatedYear})`,
      );
    } else if (f.refYear < generatedYear - MAX_AGE_YEARS[f.group]) {
      errors.push(
        `${f.path}.refYear trop ancien : ${f.refYear} (minimum ${generatedYear - MAX_AGE_YEARS[f.group]} pour generatedAt ${profile.generatedAt})`,
      );
    }
    const ageDays = (toMs(profile.generatedAt) - toMs(f.retrievedAt)) / dayMs;
    if (ageDays < 0)
      errors.push(`${f.path}.retrievedAt postérieur à generatedAt`);
    else if (ageDays > MAX_RETRIEVAL_AGE_DAYS) {
      errors.push(
        `${f.path}.retrievedAt de plus de ${MAX_RETRIEVAL_AGE_DAYS} j avant generatedAt (${Math.floor(ageDays)} j)`,
      );
    }
  }

  for (const [path, indicator, m] of measures) {
    errors.push(...checkMeasure(path, indicator, m, registry.crosscheck));
  }
  return errors;
}

function checkMeasure(
  path: string,
  indicator: string,
  m: Measure,
  config: CrosscheckConfig,
): string[] {
  const errors: string[] = [];
  const cfg = (
    config.indicators as Record<
      string,
      CrosscheckConfig["indicators"]["gdp"] | undefined
    >
  )[indicator];
  const c = m.crossCheck;

  if (!c) {
    if (m.confidence !== "moyenne") {
      errors.push(
        `${path}.confidence : « moyenne » attendue sans recoupement, reçu « ${m.confidence} »`,
      );
    }
    return errors;
  }
  if (!cfg)
    return [
      `${path}.crossCheck : aucun recoupement configuré pour « ${indicator} »`,
    ];

  if (m.sourceId !== cfg.primary)
    errors.push(
      `${path}.sourceId : source primaire attendue « ${cfg.primary} »`,
    );
  if (c.sourceId !== cfg.secondary)
    errors.push(
      `${path}.crossCheck.sourceId : source de recoupement attendue « ${cfg.secondary} »`,
    );
  if (c.tolerancePct !== cfg.tolerancePct) {
    errors.push(
      `${path}.crossCheck.tolerancePct : tolérance attendue ${cfg.tolerancePct} %, reçu ${c.tolerancePct} %`,
    );
  }
  if (c.refYear !== m.refYear)
    errors.push(
      `${path}.crossCheck.refYear : la même année de référence est requise (${m.refYear})`,
    );

  const delta =
    m.value === 0
      ? Number.POSITIVE_INFINITY
      : (Math.abs(c.value - m.value) / m.value) * 100;
  if (Math.abs(delta - c.deltaPct) > DELTA_ROUNDING) {
    errors.push(
      `${path}.crossCheck.deltaPct : écart recalculé ${delta.toFixed(2)} %, reçu ${c.deltaPct} %`,
    );
  }
  const expectedStatus = c.deltaPct <= cfg.tolerancePct ? "ok" : "divergent";
  if (c.status !== expectedStatus) {
    errors.push(
      `${path}.crossCheck.status : statut « ${expectedStatus} » attendu (écart ${c.deltaPct} %, tolérance ${cfg.tolerancePct} %)`,
    );
  }
  const expectedConfidence = c.status === "ok" ? "élevée" : "faible";
  if (m.confidence !== expectedConfidence) {
    errors.push(
      `${path}.confidence : « ${expectedConfidence} » attendue avec un recoupement ${c.status}, reçu « ${m.confidence} »`,
    );
  }
  return errors;
}

/** Valide le registre et toutes les fiches de `public/data/countries` sous `root`. */
export function validateAll(root: string): string[] {
  const registry = loadRegistry(root);
  const dir = join(root, "public/data/countries");
  const files = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json") && f !== "index.json")
        .sort()
    : [];
  const errors: string[] = [];
  for (const file of files) {
    let raw: unknown;
    try {
      raw = readJson(join(dir, file));
    } catch {
      errors.push(`${file} : JSON invalide`);
      continue;
    }
    for (const e of validateProfile(raw, registry))
      errors.push(`${file} : ${e}`);
    const iso3 = (raw as { iso3?: unknown } | null)?.iso3;
    if (iso3 !== file.replace(/\.json$/, ""))
      errors.push(
        `${file} : iso3 « ${String(iso3)} » ne correspond pas au nom du fichier`,
      );
  }
  console.log(
    `validate : ${files.length} fiche(s), ${registry.sourceIds.size} source(s)`,
  );
  return errors;
}

if (import.meta.main) {
  const errors = validateAll(".");
  if (errors.length > 0) {
    for (const e of errors) console.error(`  - ${e}`);
    console.error(`validate : ${errors.length} erreur(s)`);
    process.exit(1);
  }
}
