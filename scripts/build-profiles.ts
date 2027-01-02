// Builds public/data/countries/<iso3>.json and index.json from the committed snapshots in
// data/raw (never from the network, never from hand-typed numbers). Deterministic: the same
// inputs give the same bytes. `buildProfile` is pure.
// Usage: node scripts/build-profiles.ts   (run from the repo root; mise run data:build)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { crossCheck } from "../src/crosscheck.ts";
import {
  type CountryProfile,
  type CrossCheck,
  countryProfile,
  type ExcludedArea,
  type Measure,
  type RankedList,
} from "../src/schema/profile.ts";
import { latestNonNull, MVP_ISO3, type Observation } from "./fetch/common.ts";
import { type ComtradeSnapshot, comtradeSnapshot } from "./fetch/comtrade.ts";
import { alignImf, type ImfSnapshot, imfSnapshot } from "./fetch/imf.ts";
import { type OwidSnapshot, owidSnapshot, rowFromLabel } from "./fetch/owid.ts";
import { type WikidataSnapshot, wikidataSnapshot } from "./fetch/wikidata.ts";
import { type WbKey, type WbSnapshot, wbSnapshot } from "./fetch/worldbank.ts";
import { loadRegistry, validateProfile } from "./validate.ts";

/** Same window as the validator: economy and trade facts may be at most 3 years old. */
export const MAX_AGE_YEARS = 3;
/** Same window as the validator: the regime may be at most 2 years old. */
export const MAX_POLITICS_AGE_YEARS = 2;

/** Page of the chart that shows the definition of each class, and the chart of one country. */
export const VDEM_DEFINITION_URL =
  "https://ourworldindata.org/grapher/political-regime";

/** Human-written notes (data/editorial-notes.json). Numbers in them are checked, not trusted. */
export const editorialNotes = z.strictObject({
  crosscheck: z.record(
    z.string().regex(/^[A-Z]{3}\.(gdp|population|exportsGoods|importsGoods)$/),
    z.strictObject({
      refYear: z.number().int(),
      deltaPct: z.number().positive(),
      note: z.string().trim().min(1),
    }),
  ),
  excludedAreas: z.record(z.string().regex(/^\d+$/), z.string().trim().min(1)),
});
export type EditorialNotes = z.infer<typeof editorialNotes>;

export type RawCountry = {
  worldbank: WbSnapshot;
  imf: ImfSnapshot;
  comtrade: ComtradeSnapshot;
  owid: OwidSnapshot;
  wikidata: WikidataSnapshot;
  /** ISO3 -> French name (Natural Earth NAME_FR). */
  names: Record<string, string>;
  notes: EditorialNotes;
};

/** A profile cannot be built honestly: the caller must stop, not fake it. */
export class BuildError extends Error {}

const round2 = (n: number): number => Math.round(n * 100) / 100;

type CrossKey = "gdp" | "population" | "exportsGoods" | "importsGoods";

const wbHumanUrl = (indicatorId: string): string =>
  `https://data.worldbank.org/indicator/${indicatorId}`;

const comtradeHumanUrl = (
  reporterCode: number,
  year: number,
  flow: "X" | "M",
  commodity: "TOTAL" | "AG2",
  partners: "0" | "all",
): string =>
  `https://comtradeplus.un.org/TradeFlow?Frequency=A&Flows=${flow}&CommodityCodes=${commodity}&Partners=${partners}&Reporters=${reporterCode}&period=${year}&AggregateBy=none&BreakdownMode=plus`;

/** Compares two values, rounds the gap like the validator expects and applies the human note. */
function makeCrossCheck(
  iso3: string,
  key: CrossKey,
  primary: number,
  secondary: { sourceId: string; queryUrl: string; value: number },
  refYear: number,
  tolerancePct: number,
  notes: EditorialNotes,
): CrossCheck {
  const r = crossCheck(primary, secondary.value, tolerancePct);
  const deltaPct = round2(r.deltaPct);
  const status = deltaPct <= tolerancePct ? "ok" : "divergent";
  const noteKey = `${iso3}.${key}` as const;
  const editorial = notes.crosscheck[noteKey];
  const base = {
    sourceId: secondary.sourceId,
    queryUrl: secondary.queryUrl,
    value: secondary.value,
    refYear,
    deltaPct,
    tolerancePct,
    status,
  } as const;
  if (status === "ok") {
    if (editorial)
      throw new BuildError(
        `${noteKey} : écart ok (${deltaPct} %) mais une note existe dans data/editorial-notes.json : la supprimer`,
      );
    return base;
  }
  if (!editorial)
    throw new BuildError(
      `${noteKey} : écart divergent (${deltaPct} % > ${tolerancePct} %, ${refYear}) sans note dans data/editorial-notes.json`,
    );
  if (editorial.refYear !== refYear || editorial.deltaPct !== deltaPct)
    throw new BuildError(
      `${noteKey} : la note décrit ${editorial.deltaPct} % en ${editorial.refYear}, les données donnent ${deltaPct} % en ${refYear} : relire la note`,
    );
  return { ...base, note: editorial.note };
}

function wbLatest(
  wb: WbSnapshot,
  key: WbKey,
  minYear: number,
  maxYear: number,
): { year: number; value: number; queryUrl: string; indicatorId: string } {
  const ind = wb.indicators[key];
  const latest = ind && latestNonNull(ind.observations);
  if (!ind || !latest || latest.year < minYear || latest.year > maxYear) {
    throw new BuildError(
      `${wb.iso3} ${key} : aucune donnée Banque mondiale entre ${minYear} et ${maxYear}`,
    );
  }
  return { ...latest, queryUrl: ind.queryUrl, indicatorId: ind.indicatorId };
}

const wbAtYear = (
  wb: WbSnapshot,
  key: WbKey,
  year: number,
): { value: number; queryUrl: string } | undefined => {
  const ind = wb.indicators[key];
  const o = ind?.observations.find((x: Observation) => x.year === year);
  return ind && o && o.value !== null
    ? { value: o.value, queryUrl: ind.queryUrl }
    : undefined;
};

function buildMeasures(raw: RawCountry, minYear: number, maxYear: number) {
  const { worldbank: wb, imf, comtrade: ct, notes } = raw;
  const iso3 = wb.iso3;
  const cfg = {
    gdp: { tol: 5, unit: "USD" },
    population: { tol: 3, unit: "personnes" },
  } as const;

  const wbMeasure = (key: "gdp" | "population"): Measure => {
    const l = wbLatest(wb, key, minYear, maxYear);
    const other = alignImf(imf, key, l.year);
    const imfInd = imf.indicators[key];
    const base = {
      kind: "measure",
      sourceId: "worldbank",
      queryUrl: l.queryUrl,
      humanUrl: wbHumanUrl(l.indicatorId),
      refYear: l.year,
      retrievedAt: wb.retrievedAt,
      value: l.value,
      unit: cfg[key].unit,
    } as const;
    if (!other || !imfInd) return { ...base, confidence: "moyenne" };
    const cc = makeCrossCheck(
      iso3,
      key,
      l.value,
      { sourceId: "imf", queryUrl: imfInd.queryUrl, value: other.value },
      l.year,
      cfg[key].tol,
      notes,
    );
    return {
      ...base,
      confidence: cc.status === "ok" ? "élevée" : "faible",
      crossCheck: cc,
    };
  };

  const tradeMeasure = (
    flow: "X" | "M",
    key: "exportsGoods" | "importsGoods",
  ): Measure => {
    const f = flow === "X" ? ct.exports : ct.imports;
    if (ct.refYear < minYear || ct.refYear > maxYear)
      throw new BuildError(
        `${iso3} ${key} : aucune donnée Comtrade entre ${minYear} et ${maxYear} (année ${ct.refYear})`,
      );
    const base = {
      kind: "measure",
      sourceId: "comtrade",
      queryUrl: f.totalQueryUrl,
      humanUrl: comtradeHumanUrl(
        ct.reporterCode,
        ct.refYear,
        flow,
        "TOTAL",
        "0",
      ),
      refYear: ct.refYear,
      retrievedAt: ct.retrievedAt,
      value: f.totalUsd,
      unit: "USD",
    } as const;
    const other = wbAtYear(wb, key, ct.refYear);
    if (!other) return { ...base, confidence: "moyenne" };
    const cc = makeCrossCheck(
      iso3,
      key,
      f.totalUsd,
      { sourceId: "worldbank", queryUrl: other.queryUrl, value: other.value },
      ct.refYear,
      10,
      notes,
    );
    return {
      ...base,
      confidence: cc.status === "ok" ? "élevée" : "faible",
      crossCheck: cc,
    };
  };

  return {
    gdp: wbMeasure("gdp"),
    population: wbMeasure("population"),
    exportsGoods: tradeMeasure("X", "exportsGoods"),
    importsGoods: tradeMeasure("M", "importsGoods"),
  };
}

/** Newest year for which the three sector shares are all known, so they describe one year. */
function buildSectorShares(raw: RawCountry, minYear: number, maxYear: number) {
  const wb = raw.worldbank;
  const keys = ["agriShare", "industryShare", "servicesShare"] as const;
  const years = keys.map((k) => {
    const ind = wb.indicators[k];
    if (!ind) throw new BuildError(`${wb.iso3} ${k} : indicateur absent`);
    return new Set(
      ind.observations.filter((o) => o.value !== null).map((o) => o.year),
    );
  });
  const common = [...(years[0] ?? [])]
    .filter((y) => years.every((s) => s.has(y)) && y >= minYear && y <= maxYear)
    .sort((a, b) => b - a)[0];
  if (common === undefined)
    throw new BuildError(
      `${wb.iso3} : aucune année commune des parts sectorielles entre ${minYear} et ${maxYear}`,
    );
  const share = (k: (typeof keys)[number]): Measure => {
    const ind = wb.indicators[k];
    const at = wbAtYear(wb, k, common);
    if (!ind || !at) throw new BuildError(`${wb.iso3} ${k} : donnée absente`);
    return {
      kind: "measure",
      sourceId: "worldbank",
      queryUrl: at.queryUrl,
      humanUrl: wbHumanUrl(ind.indicatorId),
      refYear: common,
      retrievedAt: wb.retrievedAt,
      confidence: "moyenne",
      value: at.value,
      unit: "%",
    };
  };
  return {
    agri: share("agriShare"),
    industry: share("industryShare"),
    services: share("servicesShare"),
  };
}

function buildRankings(
  raw: RawCountry,
  measures: ReturnType<typeof buildMeasures>,
) {
  const ct = raw.comtrade;
  const common = {
    kind: "ranked",
    sourceId: "comtrade",
    refYear: ct.refYear,
    retrievedAt: ct.retrievedAt,
  } as const;
  // A ranking cannot be more reliable than one source ("moyenne"); it inherits "faible"
  // when the total of the same flow diverges from the World Bank.
  const confidenceOf = (m: Measure): RankedList["confidence"] =>
    m.confidence === "faible" ? "faible" : "moyenne";

  const products = (
    flow: "X" | "M",
    f: ComtradeSnapshot["exports"],
    m: Measure,
  ): RankedList => ({
    ...common,
    queryUrl: f.topProducts.queryUrl,
    humanUrl: comtradeHumanUrl(ct.reporterCode, ct.refYear, flow, "AG2", "0"),
    confidence: confidenceOf(m),
    items: f.topProducts.items.map((i) => ({ ...i })),
  });

  const partners = (
    flow: "X" | "M",
    f: ComtradeSnapshot["exports"],
    m: Measure,
  ): RankedList => {
    const excluded: ExcludedArea[] = f.topPartners.excluded.map((e) => {
      const note = raw.notes.excludedAreas[String(e.code)];
      return {
        code: e.code,
        label: e.label,
        valueUsd: e.valueUsd,
        sharePct: round2((e.valueUsd * 100) / f.totalUsd),
        ...(note === undefined ? {} : { note }),
      };
    });
    return {
      ...common,
      queryUrl: f.topPartners.queryUrl,
      humanUrl: comtradeHumanUrl(
        ct.reporterCode,
        ct.refYear,
        flow,
        "TOTAL",
        "all",
      ),
      confidence: confidenceOf(m),
      // Partners carry ISO3 only: the French name comes from Natural Earth; without one the
      // ISO3 code is shown as is rather than an invented name.
      items: f.topPartners.items.map((i) => ({
        code: i.code,
        labelFr: raw.names[i.code] ?? i.code,
        valueUsd: i.valueUsd,
        sharePct: i.sharePct,
      })),
      ...(excluded.length > 0 ? { excluded } : {}),
    };
  };

  return {
    topExports: products("X", ct.exports, measures.exportsGoods),
    topImports: products("M", ct.imports, measures.importsGoods),
    exportPartners: partners("X", ct.exports, measures.exportsGoods),
    importPartners: partners("M", ct.imports, measures.importsGoods),
  };
}

/**
 * Regime = the V-Dem class of the most recent year of the snapshot (a classification, never a
 * bare fact). Constitutional form and leaders = the current Wikidata values, listed as they
 * are. Nothing reconciles the two: a gap between them stays visible.
 */
function buildPolitics(
  raw: RawCountry,
  year: number,
): CountryProfile["politics"] {
  const { owid, wikidata: wd } = raw;
  const iso3 = owid.iso3;
  const latest = owid.observations.reduce((a, b) => (b.year > a.year ? b : a));
  const minYear = year - MAX_POLITICS_AGE_YEARS;
  if (latest.year < minYear || latest.year > year)
    throw new BuildError(
      `${iso3} regime : aucune donnée V-Dem entre ${minYear} et ${year} (dernière année ${latest.year})`,
    );
  const row = rowFromLabel(latest.label);
  const wdFact = (statements: WikidataSnapshot["headOfState"]) => ({
    kind: "label" as const,
    sourceId: "wikidata",
    queryUrl: wd.queryUrl,
    humanUrl: `https://www.wikidata.org/wiki/${wd.countryQid}`,
    refYear: Number(wd.retrievedAt.slice(0, 4)),
    retrievedAt: wd.retrievedAt,
    confidence: "moyenne" as const,
    value: statements.map((s) => s.label).join(" ; "),
  });
  return {
    regime: {
      kind: "classification",
      scheme: "V-Dem RoW",
      sourceId: "owid-vdem",
      queryUrl: owid.queryUrl,
      humanUrl: `${VDEM_DEFINITION_URL}?tab=table&country=~${iso3}`,
      refYear: latest.year,
      retrievedAt: owid.retrievedAt,
      confidence: "moyenne",
      code: row.code,
      labelFr: row.labelFr,
      definitionUrl: VDEM_DEFINITION_URL,
    },
    constitutionalForm: wdFact(wd.constitutionalForm),
    headOfState: wdFact(wd.headOfState),
    headOfGovernment: wdFact(wd.headOfGovernment),
  };
}

/**
 * Builds one profile from the raw snapshots. `asOf` (ISO date) becomes `generatedAt`.
 * Throws BuildError when a fact has no data in the freshness window or a divergence has
 * no human note.
 */
export function buildProfile(raw: RawCountry, asOf: string): CountryProfile {
  const iso3 = raw.worldbank.iso3;
  if (
    raw.imf.iso3 !== iso3 ||
    raw.comtrade.iso3 !== iso3 ||
    raw.owid.iso3 !== iso3 ||
    raw.wikidata.iso3 !== iso3
  )
    throw new BuildError(`${iso3} : snapshots de pays différents`);
  const nameFr = raw.names[iso3];
  if (!nameFr) throw new BuildError(`${iso3} : nom français absent`);
  const year = Number(asOf.slice(0, 4));
  const minYear = year - MAX_AGE_YEARS;

  const measures = buildMeasures(raw, minYear, year);
  const profile = {
    iso3,
    nameFr,
    generatedAt: asOf,
    economy: {
      ...measures,
      ...buildRankings(raw, measures),
      sectorShares: buildSectorShares(raw, minYear, year),
    },
    politics: buildPolitics(raw, year),
  };
  return countryProfile.parse(profile);
}

type NaturalEarthTopology = {
  objects: Record<
    string,
    { geometries: { properties?: { ISO_A3_EH?: string; NAME_FR?: string } }[] }
  >;
};

/** ISO3 -> NAME_FR from public/geo/world-50m.topo.json (properties only, no geometry decoding). */
export function loadNames(root: string): Record<string, string> {
  const topo = JSON.parse(
    readFileSync(join(root, "public/geo/world-50m.topo.json"), "utf8"),
  ) as NaturalEarthTopology;
  const names: Record<string, string> = {};
  for (const layer of Object.values(topo.objects)) {
    for (const g of layer.geometries) {
      const { ISO_A3_EH: code, NAME_FR: name } = g.properties ?? {};
      if (code && name) names[code] = name;
    }
  }
  return names;
}

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, "utf8"));

export function loadRaw(
  root: string,
  iso3: string,
  names: Record<string, string>,
  notes: EditorialNotes,
): RawCountry {
  const at = (dir: string) =>
    readJson(join(root, "data/raw", dir, `${iso3}.json`));
  return {
    worldbank: wbSnapshot.parse(at("worldbank")),
    imf: imfSnapshot.parse(at("imf")),
    comtrade: comtradeSnapshot.parse(at("comtrade")),
    owid: owidSnapshot.parse(at("owid")),
    wikidata: wikidataSnapshot.parse(at("wikidata")),
    names,
    notes,
  };
}

/** Bytes written for a JSON file: 2 spaces, final newline. */
export const serialize = (data: unknown): string =>
  `${JSON.stringify(data, null, 2)}\n`;

/**
 * Builds all profiles and the index, then writes them. Nothing is written if any country
 * fails or any profile fails `validate`: the caller gets the list of errors.
 * `asOf` is the latest retrieval date of the snapshots.
 */
export function buildAll(
  root: string,
  iso3s: readonly string[] = MVP_ISO3,
): string[] {
  const names = loadNames(root);
  const notes = editorialNotes.parse(
    readJson(join(root, "data/editorial-notes.json")),
  );
  const registry = loadRegistry(root);
  const errors: string[] = [];
  const raws: RawCountry[] = [];
  for (const iso3 of iso3s) {
    try {
      raws.push(loadRaw(root, iso3, names, notes));
    } catch (e) {
      errors.push(`${iso3} : snapshot illisible (${(e as Error).message})`);
    }
  }
  const asOf = raws
    .flatMap((r) => [
      r.worldbank.retrievedAt,
      r.imf.retrievedAt,
      r.comtrade.retrievedAt,
      r.owid.retrievedAt,
      r.wikidata.retrievedAt,
    ])
    .sort()
    .at(-1);
  if (asOf === undefined) return [...errors, "aucun snapshot"];

  const profiles: CountryProfile[] = [];
  for (const raw of raws) {
    try {
      const p = buildProfile(raw, asOf);
      const problems = validateProfile(p, registry);
      if (problems.length > 0)
        errors.push(...problems.map((m) => `${p.iso3} : ${m}`));
      else profiles.push(p);
    } catch (e) {
      if (!(e instanceof BuildError)) throw e;
      errors.push(e.message);
    }
  }
  // A note must describe a divergence that exists: a typo or a removed country is an error.
  for (const key of Object.keys(notes.crosscheck)) {
    const [code, indicator] = key.split(".") as [string, CrossKey];
    const p = profiles.find((x) => x.iso3 === code);
    if (p?.economy[indicator].crossCheck?.status !== "divergent")
      errors.push(`${key} : note inutilisée dans data/editorial-notes.json`);
  }
  if (errors.length > 0) return errors;

  const dir = join(root, "public/data/countries");
  mkdirSync(dir, { recursive: true });
  for (const p of profiles)
    writeFileSync(join(dir, `${p.iso3}.json`), serialize(p));
  const index = {
    generatedAt: asOf,
    countries: profiles
      .map((p) => ({ iso3: p.iso3, nameFr: p.nameFr }))
      .sort((a, b) => a.iso3.localeCompare(b.iso3)),
  };
  writeFileSync(join(dir, "index.json"), serialize(index));
  console.log(`build-profiles : ${profiles.length} fiche(s), asOf ${asOf}`);
  return [];
}

if (import.meta.main) {
  const errors = buildAll(".");
  if (errors.length > 0) {
    for (const e of errors) console.error(`  - ${e}`);
    console.error(
      `build-profiles : ${errors.length} erreur(s), rien n'a été écrit`,
    );
    process.exit(1);
  }
}
