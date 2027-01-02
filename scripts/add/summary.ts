// The few lines a person reads after `data:add`: per new country the key values with their
// confidence, the gaps between sources, what is absent, and what needs a human. Pure: it only
// reads the fiche that was built and the build report.
import {
  type CountryProfile,
  isAbsent,
  type Measure,
} from "../../src/schema/profile.ts";
import { formatMeasure } from "../../src/text/format.ts";
import type { BuildReport } from "../build/report.ts";

type Economy = CountryProfile["economy"];
type Politics = CountryProfile["politics"];

const MEASURES = [
  ["gdp", "PIB"],
  ["population", "population"],
  ["exportsGoods", "exports"],
  ["importsGoods", "imports"],
] as const satisfies readonly (readonly [keyof Economy, string])[];

const FACTS = [
  ...MEASURES,
  ["topExports", "produits exportés"],
  ["topImports", "produits importés"],
  ["exportPartners", "partenaires de vente"],
  ["importPartners", "partenaires d'achat"],
  ["sectorShares", "parts des secteurs"],
] as const satisfies readonly (readonly [keyof Economy, string])[];

const LEADERS = [
  ["headOfState", "chef d'État"],
  ["headOfGovernment", "chef du gouvernement"],
] as const satisfies readonly (readonly [keyof Politics, string])[];

/** « 5,01 % » : the gap as measured, two decimals at most (the tolerance is compared to it). */
const percent = (value: number): string =>
  `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value)} %`;

const describe = (fact: Measure): string =>
  `${formatMeasure(fact.value, fact.unit)} (${fact.refYear}, fiabilité ${fact.confidence})`;

/** Wikidata lists every current holder: several, or a bare identifier, means a person must look. */
const suspicious = (leader: string): boolean =>
  leader.includes(" ; ") || /^Q\d+$/.test(leader);

function keyValues(profile: CountryProfile): string[] {
  const { economy, politics } = profile;
  const figures = MEASURES.flatMap(([key, label]) => {
    const fact = economy[key];
    return isAbsent(fact) ? [] : `  ${label} ${describe(fact)}`;
  });
  return [
    ...figures,
    `  régime ${politics.regime.labelFr} (${politics.regime.refYear}, fiabilité ${politics.regime.confidence})`,
    ...LEADERS.map(([key, label]) => `  ${label} ${politics[key].value}`),
  ];
}

function gaps(profile: CountryProfile): string[] {
  const lines = MEASURES.flatMap(([key, label]) => {
    const fact = profile.economy[key];
    const check = isAbsent(fact) ? undefined : fact.crossCheck;
    return check?.status === "divergent"
      ? `${label} : ${percent(check.deltaPct)} avec ${check.sourceId} (tolérance ${percent(check.tolerancePct)})`
      : [];
  });
  return lines.length > 0
    ? lines.map((l) => `  écart ${l}`)
    : ["  écarts : aucun"];
}

function absences(profile: CountryProfile): string[] {
  return FACTS.flatMap(([key, label]) => {
    const fact = profile.economy[key];
    return isAbsent(fact)
      ? `  absent : ${label} (${fact.reason}${fact.lastYear ? `, dernière année connue ${fact.lastYear}` : ""})`
      : [];
  });
}

/** What no template or rule can settle: a gap above 50 %, a leader Wikidata may have wrong. */
function forHuman(
  profile: CountryProfile,
  report: BuildReport["withheld"],
): string[] {
  const unpublished = report
    .filter((w) => w.key.startsWith(`${profile.iso3}.`))
    .map(
      (w) =>
        `${w.key} : écart de ${percent(w.deltaPct)} non publié, à relire puis signer dans data/editorial-notes.json (voir data/build-report.json)`,
    );
  const leaders = LEADERS.flatMap(([key, label]) =>
    suspicious(profile.politics[key].value)
      ? `${label} : « ${profile.politics[key].value} » (Wikidata), à vérifier`
      : [],
  );
  return [...unpublished, ...leaders].map((line) => `  À RELIRE : ${line}`);
}

/** The summary of one new country, ready to print. */
export function summarizeCountry(
  profile: CountryProfile,
  wave: number,
  report: BuildReport["withheld"],
): string[] {
  return [
    `${profile.iso3} ${profile.nameFr} (vague ${wave})`,
    ...keyValues(profile),
    ...gaps(profile),
    ...absences(profile),
    ...forHuman(profile, report),
  ];
}
