import { el } from "../dom.ts";
import { type CountryProfile, isAbsent } from "../schema/profile.ts";
import { formatDateLongFr } from "../text/format.ts";
import { createInfoButton } from "../ui/term.ts";
import type { Fact } from "./fact.ts";
import { sourceName } from "./source-name.ts";

const INFO_LABEL = "D'où viennent ces chiffres ?";

const uniqueSorted = (values: string[]): string[] =>
  [...new Set(values)].sort();

/** Les faits qui décrivent une année de données : l'économie et le régime (sans les faits absents). */
function yearFacts({ economy, politics }: CountryProfile): Fact[] {
  const facts = [
    economy.gdp,
    economy.population,
    economy.exportsGoods,
    economy.importsGoods,
    economy.topExports,
    economy.topImports,
    economy.exportPartners,
    economy.importPartners,
    politics.regime,
  ];
  return facts.filter((fact) => !isAbsent(fact));
}

/**
 * Wikidata (et l'agence saoudienne pour un chef de gouvernement) donne l'état du jour,
 * pas une année de données : on dit donc la date où il a été relu, jamais son `refYear`.
 */
function leaderFacts({ politics }: CountryProfile): Fact[] {
  return [
    politics.constitutionalForm,
    politics.headOfState,
    politics.headOfGovernment,
  ];
}

/** « 2025 », ou « 2024 à 2025 » quand les années diffèrent. */
function yearsText(profile: CountryProfile): string {
  const years = uniqueSorted(yearFacts(profile).map((f) => String(f.refYear)));
  const [first] = years;
  const last = years[years.length - 1];
  return first === last ? `${first}` : `${first} à ${last}`;
}

/** « au 2 janvier 2027 », ou « entre le … et le … » quand les dates diffèrent. */
function checkedText(profile: CountryProfile): string {
  const dates = uniqueSorted(leaderFacts(profile).map((f) => f.retrievedAt));
  const [first] = dates;
  const last = dates[dates.length - 1];
  if (first === undefined || last === undefined) return "";
  return first === last
    ? `au ${formatDateLongFr(first)}`
    : `entre le ${formatDateLongFr(first)} et le ${formatDateLongFr(last)}`;
}

/** Qui a publié les chiffres, de quelle année, et que les phrases sont composées automatiquement. */
function sourcesNoteText(profile: CountryProfile): string {
  const facts = [...yearFacts(profile), ...leaderFacts(profile)];
  const publishers = uniqueSorted(facts.map((f) => sourceName(f.sourceId)));
  return `Sources : ${publishers.join(", ")}. Données de ${yearsText(profile)} ; dirigeants et forme de l'État vérifiés ${checkedText(profile)}. Les phrases sont composées automatiquement, à partir de ces seules données. Chaque chiffre est détaillé plus bas.`;
}

/** La note des sources, repliée derrière une pastille « ? » pour garder la vue courte propre. */
export function renderSourcesNote(profile: CountryProfile): HTMLElement {
  const note = el("p", undefined, {
    class: "sources-note",
    "data-sources-note": "",
  });
  note.append(
    "Sources et dates ",
    createInfoButton(INFO_LABEL, sourcesNoteText(profile)),
  );
  return note;
}
