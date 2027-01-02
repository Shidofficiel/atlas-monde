import { z } from "zod";

export const httpsUrl = z
  .string()
  .refine((v) => URL.canParse(v) && new URL(v).protocol === "https:", {
    message: "URL https requise",
  });

export const isDate = (v: string): boolean => {
  const d = new Date(`${v}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(d.getTime()) &&
    d.toISOString().startsWith(v)
  );
};

export const isoDate = z.string().refine(isDate, {
  message: "date ISO AAAA-MM-JJ existante requise",
});

export const confidence = z.enum(["élevée", "moyenne", "faible"]);
export type Confidence = z.infer<typeof confidence>;

export const sourceId = z.string().min(1);
export const iso3 = z
  .string()
  .regex(/^[A-Z]{3}$/, "code ISO3 en majuscules requis");
export const refYear = z.number().int().min(1900).max(2200);
