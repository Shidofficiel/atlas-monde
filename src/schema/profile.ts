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

export const crossCheck = z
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

const units = z.enum(["USD", "personnes", "%"]);

export const measure = z.strictObject({
  ...provenanceShape,
  kind: z.literal("measure"),
  value: z.number().finite().nonnegative(),
  unit: units,
  crossCheck: crossCheck.optional(),
});
export type Measure = z.infer<typeof measure>;

const share = measure.refine((m) => m.unit === "%" && m.value <= 100, {
  message: "une part doit être en % entre 0 et 100",
});

/** Poste écarté du classement (agrégat de la source) mais déclaré pour que l'omission reste visible. */
export const excludedArea = z.strictObject({
  code: z.number().int(),
  /** Libellé de la source, en anglais : jamais traduit ni reformulé. */
  label: z.string().min(1),
  valueUsd: z.number().finite().nonnegative(),
  sharePct: z.number().finite().min(0).max(100),
  note: z.string().trim().min(1).optional(),
});
export type ExcludedArea = z.infer<typeof excludedArea>;

export const rankedList = z.strictObject({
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

export const label = z.strictObject({
  ...provenanceShape,
  kind: z.literal("label"),
  value: z.string().trim().min(1),
  /** Présente quand la valeur corrige ou précise la source (ex. surcharge éditoriale de Wikidata). */
  note: z.string().trim().min(1).optional(),
});
export type Label = z.infer<typeof label>;

export const classification = z.strictObject({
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

export const countryProfile = z.strictObject({
  iso3,
  nameFr: z.string().trim().min(1),
  generatedAt: isoDate,
  economy: z.strictObject({
    gdp: measure,
    population: measure,
    exportsGoods: measure,
    importsGoods: measure,
    topExports: rankedList,
    topImports: rankedList,
    exportPartners: rankedList,
    importPartners: rankedList,
    sectorShares: z.strictObject({
      agri: share,
      industry: share,
      services: share,
    }),
  }),
  politics: z.strictObject({
    regime: classification,
    constitutionalForm: label,
    headOfState: label,
    headOfGovernment: label,
  }),
});
export type CountryProfile = z.infer<typeof countryProfile>;
