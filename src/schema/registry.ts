import { z } from "zod";
import { httpsUrl } from "./primitives.ts";

export const sourcesRegistry = z
  .strictObject({
    sources: z.array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]+$/),
        name: z.string().min(1),
        publisher: z.string().min(1),
        license: z.string().min(1),
        /** Lien vers le texte de la licence. */
        licenseUrl: httpsUrl.optional(),
        /** Mention d'attribution exigée par la licence (CC BY, CC BY-SA). */
        attribution: z.string().trim().min(1).optional(),
        methodologyUrl: httpsUrl,
      }),
    ),
  })
  .superRefine((r, ctx) => {
    const seen = new Set<string>();
    for (const [i, s] of r.sources.entries()) {
      if (/^CC BY/.test(s.license) && s.attribution === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["sources", i, "attribution"],
          message: `la licence ${s.license} exige une mention d'attribution`,
        });
      }
      if (seen.has(s.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["sources", i, "id"],
          message: `id en double : ${s.id}`,
        });
      }
      seen.add(s.id);
    }
  });
export type SourcesRegistry = z.infer<typeof sourcesRegistry>;

const indicator = z.strictObject({
  primary: z.string().min(1),
  secondary: z.string().min(1),
  tolerancePct: z.number().finite().positive(),
});

export const crosscheckConfig = z.strictObject({
  indicators: z.strictObject({
    gdp: indicator,
    population: indicator,
    exportsGoods: indicator,
    importsGoods: indicator,
  }),
});
export type CrosscheckConfig = z.infer<typeof crosscheckConfig>;
