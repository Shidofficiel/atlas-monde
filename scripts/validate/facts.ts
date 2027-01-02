import { daysBetween } from "../../src/dates.ts";
import {
  type Absent,
  type CountryProfile,
  type CrossCheck,
  isAbsent,
} from "../../src/schema/profile.ts";
import type { MeasureAt } from "./cross-check.ts";
import type { Registry } from "./registry.ts";

/** Écart de fraîcheur maximal (années) entre generatedAt et refYear. */
const MAX_AGE_YEARS = { economy: 3, politics: 2 } as const;
/** Âge maximal (jours) de retrievedAt par rapport à generatedAt. */
const MAX_RETRIEVAL_AGE_DAYS = 30;

/** Un fait sourcé de la fiche, avec le chemin où le trouver. */
type Fact = {
  path: string;
  sourceId: string;
  refYear: number;
  retrievedAt: string;
  group: keyof typeof MAX_AGE_YEARS;
  crossCheck?: CrossCheck | undefined;
};

type Sourced = Omit<Fact, "path" | "group">;

/** Un fait que la fiche ne donne pas : il garde sa source et sa date de vérification. */
type Absence = {
  path: string;
  sourceId: string;
  retrievedAt: string;
  lastYear?: number | undefined;
};

/** Tous les faits de la fiche, ses absences déclarées, et parmi les faits les chiffres qui se recoupent. */
export function collectFacts(profile: CountryProfile): {
  facts: Fact[];
  absences: Absence[];
  measures: MeasureAt[];
} {
  const { sectorShares, ...economy } = profile.economy;
  const facts: Fact[] = [];
  const absences: Absence[] = [];
  const measures: MeasureAt[] = [];

  const add = (path: string, group: Fact["group"], fact: Sourced | Absent) => {
    if (isAbsent(fact)) absences.push({ ...fact, path });
    else facts.push({ ...fact, path, group });
  };
  for (const [key, fact] of Object.entries(economy))
    add(`economy.${key}`, "economy", fact);
  if (isAbsent(sectorShares))
    add("economy.sectorShares", "economy", sectorShares);
  else
    for (const [key, fact] of Object.entries(sectorShares))
      add(`economy.sectorShares.${key}`, "economy", fact);
  for (const [key, fact] of Object.entries(profile.politics))
    add(`politics.${key}`, "politics", fact);

  const { gdp, population, exportsGoods, importsGoods } = profile.economy;
  for (const [key, measure] of Object.entries({
    gdp,
    population,
    exportsGoods,
    importsGoods,
  }))
    if (!isAbsent(measure))
      measures.push({ path: `economy.${key}`, indicator: key, measure });
  if (!isAbsent(sectorShares))
    for (const [key, measure] of Object.entries(sectorShares))
      measures.push({
        path: `economy.sectorShares.${key}`,
        indicator: key,
        measure,
      });
  return { facts, absences, measures };
}

/** Vérifie les sources, l'année de référence et la date de récupération d'un fait. */
export function checkFact(
  fact: Fact,
  generatedAt: string,
  registry: Registry,
): string[] {
  return [
    ...checkSources(fact, registry),
    ...checkRefYear(fact, generatedAt),
    ...checkRetrieval(fact, generatedAt),
  ];
}

/** Une absence doit dire d'où elle vient : source connue, date de vérification récente. */
export function checkAbsence(
  absence: Absence,
  generatedAt: string,
  registry: Registry,
): string[] {
  const generatedYear = Number(generatedAt.slice(0, 4));
  return [
    ...checkSources(absence, registry),
    ...checkRetrieval(absence, generatedAt),
    ...(absence.lastYear !== undefined && absence.lastYear > generatedYear
      ? [
          `${absence.path}.lastYear postérieur à generatedAt (${absence.lastYear} > ${generatedYear})`,
        ]
      : []),
  ];
}

function checkSources(fact: Fact | Absence, registry: Registry): string[] {
  const cited: [where: string, sourceId: string][] = [
    [fact.path, fact.sourceId],
  ];
  if ("crossCheck" in fact && fact.crossCheck) {
    cited.push([`${fact.path}.crossCheck`, fact.crossCheck.sourceId]);
  }
  return cited
    .filter(([, id]) => !registry.sourceIds.has(id))
    .map(
      ([where, id]) =>
        `${where}.sourceId inconnu : « ${id} » (absent de data/sources.json)`,
    );
}

function checkRefYear(fact: Fact, generatedAt: string): string[] {
  const generatedYear = Number(generatedAt.slice(0, 4));
  if (fact.refYear > generatedYear) {
    return [
      `${fact.path}.refYear postérieur à generatedAt (${fact.refYear} > ${generatedYear})`,
    ];
  }
  const oldest = generatedYear - MAX_AGE_YEARS[fact.group];
  if (fact.refYear < oldest) {
    return [
      `${fact.path}.refYear trop ancien : ${fact.refYear} (minimum ${oldest} pour generatedAt ${generatedAt})`,
    ];
  }
  return [];
}

function checkRetrieval(fact: Fact | Absence, generatedAt: string): string[] {
  const ageDays = daysBetween(fact.retrievedAt, generatedAt);
  if (ageDays < 0) {
    return [`${fact.path}.retrievedAt postérieur à generatedAt`];
  }
  if (ageDays > MAX_RETRIEVAL_AGE_DAYS) {
    return [
      `${fact.path}.retrievedAt de plus de ${MAX_RETRIEVAL_AGE_DAYS} j avant generatedAt (${ageDays} j)`,
    ];
  }
  return [];
}
