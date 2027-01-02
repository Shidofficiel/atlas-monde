import { z } from "zod";
import {
  confidence,
  httpsUrl,
  iso3,
  isoDate,
  refYear,
  sourceId,
} from "./primitives.ts";

const provenanceShape = {
  sourceId,
  queryUrl: httpsUrl,
  humanUrl: httpsUrl,
  refYear,
  retrievedAt: isoDate,
  confidence,
};

const crossCheck = z
  .strictObject({
    sourceId,
    queryUrl: httpsUrl,
    value: z.number().finite(),
    refYear,
    deltaPct: z.number().finite().nonnegative(),
    tolerancePct: z.number().finite().positive(),
    status: z.enum(["ok", "divergent"]),
    note: z.string().trim().min(1).optional(),
  })
  .superRefine((c, ctx) => {
    if (c.status === "divergent" && c.note === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "une note est obligatoire quand le recoupement est divergent",
      });
    }
  });
export type CrossCheck = z.infer<typeof crossCheck>;

/**
 * A fact the fiche cannot give, and why. It carries the source and the query that were checked
 * (so a reader can verify the absence) and, when known, the last year the source did publish.
 */
const absent = z.strictObject({
  kind: z.literal("absent"),
  sourceId,
  queryUrl: httpsUrl,
  humanUrl: httpsUrl,
  retrievedAt: isoDate,
  /** Short plain French, lower case and without final full stop: « les deux sources se contredisent trop ». */
  reason: z
    .string()
    .trim()
    .min(1)
    .refine((reason) => !reason.endsWith("."), {
      message: "la raison s'écrit sans point final",
    }),
  lastYear: refYear.optional(),
});
export type Absent = z.infer<typeof absent>;

export const isAbsent = (fact: object): fact is Absent =>
  "kind" in fact && fact.kind === "absent";

const units = z.enum(["USD", "personnes", "%"]);

const measure = z.strictObject({
  ...provenanceShape,
  kind: z.literal("measure"),
  value: z.number().finite().nonnegative(),
  unit: units,
  crossCheck: crossCheck.optional(),
  /**
   * What the reporting country's total also covers (UN Comtrade's `reporterNote`, « France,
   * Monaco »). Kept as the source writes it.
   */
  reporterNote: z.string().trim().min(1).optional(),
});
export type Measure = z.infer<typeof measure>;

const share = measure.refine((m) => m.unit === "%" && m.value <= 100, {
  message: "une part doit être en % entre 0 et 100",
});

/** Poste écarté du classement (agrégat de la source) mais déclaré pour que l'omission reste visible. */
const excludedArea = z.strictObject({
  code: z.number().int(),
  /** Libellé de la source, en anglais : jamais traduit ni reformulé. */
  label: z.string().min(1),
  valueUsd: z.number().finite().nonnegative(),
  sharePct: z.number().finite().min(0).max(100),
  note: z.string().trim().min(1).optional(),
});
export type ExcludedArea = z.infer<typeof excludedArea>;

const rankedList = z.strictObject({
  ...provenanceShape,
  kind: z.literal("ranked"),
  items: z
    .array(
      z.strictObject({
        code: z.string().min(1),
        labelFr: z.string().min(1),
        valueUsd: z.number().finite().nonnegative(),
        sharePct: z.number().finite().min(0).max(100),
      }),
    )
    .min(1)
    .max(5),
  excluded: z.array(excludedArea).optional(),
});
export type RankedList = z.infer<typeof rankedList>;

const label = z.strictObject({
  ...provenanceShape,
  kind: z.literal("label"),
  value: z.string().trim().min(1),
  /** Présente quand la valeur corrige ou précise la source (ex. surcharge éditoriale de Wikidata). */
  note: z.string().trim().min(1).optional(),
});
export type Label = z.infer<typeof label>;

const classification = z.strictObject({
  ...provenanceShape,
  kind: z.literal("classification"),
  scheme: z.literal("V-Dem RoW"),
  code: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  labelFr: z.string().trim().min(1),
  definitionUrl: httpsUrl,
  /** Recoupement avec la valeur publiée par V-Dem lui-même. */
  note: z.string().trim().min(1).optional(),
});
export type Classification = z.infer<typeof classification>;

const sectorShares = z.strictObject({
  agri: share,
  industry: share,
  services: share,
});
export type SectorShares = z.infer<typeof sectorShares>;

/**
 * Version of the public fiche format. 2 is the first explicit version: it adds absent facts
 * (`kind: "absent"`) where a fiche cannot give a figure. The front refuses any other version.
 */
export const PROFILE_SCHEMA_VERSION = 2;

export const countryProfile = z.strictObject({
  schemaVersion: z.literal(PROFILE_SCHEMA_VERSION),
  iso3,
  nameFr: z.string().trim().min(1),
  generatedAt: isoDate,
  economy: z.strictObject({
    gdp: measure,
    population: measure,
    // Only these can be absent: a fiche is not worth publishing without GDP, population or regime.
    exportsGoods: z.discriminatedUnion("kind", [measure, absent]),
    importsGoods: z.discriminatedUnion("kind", [measure, absent]),
    topExports: z.discriminatedUnion("kind", [rankedList, absent]),
    topImports: z.discriminatedUnion("kind", [rankedList, absent]),
    exportPartners: z.discriminatedUnion("kind", [rankedList, absent]),
    importPartners: z.discriminatedUnion("kind", [rankedList, absent]),
    sectorShares: z.union([sectorShares, absent]),
  }),
  politics: z.strictObject({
    regime: classification,
    constitutionalForm: label,
    headOfState: label,
    headOfGovernment: label,
  }),
});
export type CountryProfile = z.infer<typeof countryProfile>;
