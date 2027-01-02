// The political facts of one profile: regime (V-Dem, checked against V-Dem's own table),
// constitutional form and leaders (Wikidata, each with a cited override when Wikidata is wrong,
// stale or empty).
import type { CountryProfile } from "../../src/schema/profile.ts";
import { ROW_CLASSES, rowFromLabel } from "../fetch/owid.ts";
import type { WikidataSnapshot } from "../fetch/wikidata.ts";
import { type OverridableField, parseRowCell } from "../reference.ts";
import { BuildError, type RawCountry } from "./shared.ts";

/** Same window as the validator: the regime may be at most 2 years old. */
const MAX_POLITICS_AGE_YEARS = 2;

/** Page of the chart that shows the definition of each class, and the chart of one country. */
const VDEM_DEFINITION_URL =
  "https://ourworldindata.org/grapher/political-regime";

const rowClassByCode = Object.values(ROW_CLASSES);

type Politics = CountryProfile["politics"];

/**
 * The V-Dem class of the year of V-Dem's own table, read from the OWID series and required to
 * be identical: OWID reclasses years without a scheduled legislative election as closed
 * autocracies, which V-Dem does not always do, so an OWID value that V-Dem's table does not
 * confirm is never shown. OWID years after the table are ignored (nothing confirms them).
 */
function buildRegime(raw: RawCountry, year: number): Politics["regime"] {
  const { owid, vdemRow } = raw;
  const iso3 = owid.iso3;
  const { source: ref } = vdemRow;
  const cell = vdemRow.countries[iso3];
  if (cell === undefined)
    throw new BuildError(
      `${iso3} régime : aucune référence V-Dem dans data/raw/vdem/table1-2025.json`,
    );
  const minYear = year - MAX_POLITICS_AGE_YEARS;
  if (ref.year < minYear || ref.year > year)
    throw new BuildError(
      `${iso3} régime : la référence V-Dem date de ${ref.year}, hors de la fenêtre ${minYear}-${year}`,
    );
  const obs = owid.observations.find((o) => o.year === ref.year);
  if (obs === undefined)
    throw new BuildError(
      `${iso3} régime : OWID n'a pas de donnée V-Dem pour ${ref.year}, année de la référence V-Dem`,
    );
  const row = rowFromLabel(obs.label);
  const primary = parseRowCell(cell);
  const primaryRow = rowClassByCode[primary.code];
  if (primary.code !== row.code || primaryRow === undefined)
    throw new BuildError(
      `${iso3} régime : OWID classe ${ref.year} en « ${row.labelFr} » mais V-Dem (${ref.name}, page ${ref.page}) en « ${primaryRow?.labelFr} » : valeur refusée, relire data/raw/vdem/table1-2025.json et la série OWID`,
    );
  const grey = rowClassByCode[primary.code + primary.grey];
  const greyZoneSentence =
    grey === undefined || primary.grey === 0
      ? ""
      : ` V-Dem signale une zone grise : le pays pourrait aussi relever de la catégorie « ${grey.labelFr} ».`;
  return {
    kind: "classification",
    scheme: "V-Dem RoW",
    sourceId: "owid-vdem",
    queryUrl: owid.queryUrl,
    humanUrl: `${VDEM_DEFINITION_URL}?tab=table&country=~${iso3}`,
    refYear: ref.year,
    retrievedAt: owid.retrievedAt,
    confidence: "moyenne",
    code: row.code,
    labelFr: row.labelFr,
    definitionUrl: VDEM_DEFINITION_URL,
    note: `Recoupé avec V-Dem lui-même : ${ref.name}, page ${ref.page} (${ref.url}) classe ce pays en « ${primaryRow.labelFr} » (${cell}) pour ${ref.year}, comme la série d'Our World in Data.${greyZoneSentence}`,
  };
}

/** A Wikidata statement list shown as it is: every current value, separated by « ; ». */
function wikidataFact(
  wikidata: WikidataSnapshot,
  statements: WikidataSnapshot["headOfState"],
) {
  return {
    kind: "label" as const,
    sourceId: "wikidata",
    queryUrl: wikidata.queryUrl,
    humanUrl: `https://www.wikidata.org/wiki/${wikidata.countryQid}`,
    refYear: Number(wikidata.retrievedAt.slice(0, 4)),
    retrievedAt: wikidata.retrievedAt,
    confidence: "moyenne" as const,
    value: statements.map((s) => s.label).join(" ; "),
  };
}

/**
 * A Wikidata fact, unless a cited editorial override replaces it. The override states the value
 * it replaces (empty when Wikidata has none), so a Wikidata change stops the build for review.
 * Without an override, an empty Wikidata value is an error: nothing is guessed.
 */
function buildOverridable(
  raw: RawCountry,
  field: OverridableField,
): Politics[OverridableField] {
  const iso3 = raw.owid.iso3;
  const fromWikidata = wikidataFact(raw.wikidata, raw.wikidata[field]);
  const override = raw.overrides[field][iso3];
  if (override === undefined) {
    if (fromWikidata.value === "")
      throw new BuildError(
        `${iso3} ${FIELD_NAMES[field]} : Wikidata n'a aucune valeur courante et aucune surcharge citée n'existe dans data/editorial-overrides.json`,
      );
    return fromWikidata;
  }
  if (fromWikidata.value !== override.replaces)
    throw new BuildError(
      `${iso3} ${FIELD_NAMES[field]} : la surcharge remplaçait « ${override.replaces} » mais Wikidata donne « ${fromWikidata.value} » : relire data/editorial-overrides.json (la supprimer si Wikidata est corrigé)`,
    );
  return {
    kind: "label",
    sourceId: override.sourceId,
    queryUrl: override.queryUrl,
    humanUrl: override.humanUrl,
    refYear: override.refYear,
    retrievedAt: override.retrievedAt,
    confidence: "moyenne",
    value: override.value,
    note: override.note,
  };
}

const FIELD_NAMES: Record<OverridableField, string> = {
  constitutionalForm: "forme constitutionnelle",
  headOfState: "chef de l'État",
  headOfGovernment: "chef du gouvernement",
};

/**
 * Regime, constitutional form and leaders. Nothing reconciles the regime and the form: a gap
 * between them stays visible.
 */
export function buildPolitics(raw: RawCountry, year: number): Politics {
  return {
    regime: buildRegime(raw, year),
    constitutionalForm: buildOverridable(raw, "constitutionalForm"),
    headOfState: buildOverridable(raw, "headOfState"),
    headOfGovernment: buildOverridable(raw, "headOfGovernment"),
  };
}
