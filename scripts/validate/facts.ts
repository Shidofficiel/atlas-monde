import type { CountryProfile, CrossCheck } from "../../src/schema/profile.ts";
import type { MeasureAt } from "./cross-check.ts";
import type { Registry } from "./registry.ts";

/** Écart de fraîcheur maximal (années) entre generatedAt et refYear. */
const MAX_AGE_YEARS = { economy: 3, politics: 2 } as const;
/** Âge maximal (jours) de retrievedAt par rapport à generatedAt. */
const MAX_RETRIEVAL_AGE_DAYS = 30;

const DAY_MS = 86_400_000;
const toMs = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);

/** Un fait sourcé de la fiche, avec le chemin où le trouver. */
type Fact = {
  path: string;
  sourceId: string;
  refYear: number;
  retrievedAt: string;
  group: keyof typeof MAX_AGE_YEARS;
  crossCheck?: CrossCheck | undefined;
};

/** Tous les faits de la fiche, et parmi eux les chiffres qui se recoupent. */
export function collectFacts(profile: CountryProfile): {
  facts: Fact[];
  measures: MeasureAt[];
} {
  const { sectorShares, ...economy } = profile.economy;
  const facts: Fact[] = [
    ...Object.entries(economy).map(([key, fact]) =>
      factAt(`economy.${key}`, "economy", fact),
    ),
    ...Object.entries(sectorShares).map(([key, fact]) =>
      factAt(`economy.sectorShares.${key}`, "economy", fact),
    ),
    ...Object.entries(profile.politics).map(([key, fact]) =>
      factAt(`politics.${key}`, "politics", fact),
    ),
  ];

  const { gdp, population, exportsGoods, importsGoods } = profile.economy;
  const measures: MeasureAt[] = [
    ...Object.entries({ gdp, population, exportsGoods, importsGoods }).map(
      ([key, measure]) => ({ path: `economy.${key}`, indicator: key, measure }),
    ),
    ...Object.entries(sectorShares).map(([key, measure]) => ({
      path: `economy.sectorShares.${key}`,
      indicator: key,
      measure,
    })),
  ];
  return { facts, measures };
}

function factAt(
  path: string,
  group: Fact["group"],
  fact: Omit<Fact, "path" | "group">,
): Fact {
  return { ...fact, path, group };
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

function checkSources(fact: Fact, registry: Registry): string[] {
  const cited: [where: string, sourceId: string][] = [
    [fact.path, fact.sourceId],
  ];
  if (fact.crossCheck) {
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

function checkRetrieval(fact: Fact, generatedAt: string): string[] {
  const ageDays = (toMs(generatedAt) - toMs(fact.retrievedAt)) / DAY_MS;
  if (ageDays < 0) {
    return [`${fact.path}.retrievedAt postérieur à generatedAt`];
  }
  if (ageDays > MAX_RETRIEVAL_AGE_DAYS) {
    return [
      `${fact.path}.retrievedAt de plus de ${MAX_RETRIEVAL_AGE_DAYS} j avant generatedAt (${Math.floor(ageDays)} j)`,
    ];
  }
  return [];
}
