// Fiche valide pour les tests (jamais importée par le front).
/** Fiche valide générée le 15 décembre de `year` (par défaut 2026). */
export function validProfile(year = 2026): Record<string, unknown> {
  const prov = (sourceId: string, refYear: number, confidence = "moyenne") => ({
    sourceId,
    queryUrl: `https://example.org/api/${sourceId}?y=${refYear}`,
    humanUrl: `https://example.org/${sourceId}`,
    refYear,
    retrievedAt: `${year}-12-10`,
    confidence,
  });

  const measure = (
    sourceId: string,
    refYear: number,
    value: number,
    unit: string,
    cross?: { sourceId: string; value: number; tolerancePct: number },
  ) => {
    if (!cross)
      return { ...prov(sourceId, refYear), kind: "measure", value, unit };
    const deltaPct = (Math.abs(cross.value - value) / value) * 100;
    return {
      ...prov(sourceId, refYear, "élevée"),
      kind: "measure",
      value,
      unit,
      crossCheck: {
        sourceId: cross.sourceId,
        queryUrl: `https://example.org/api/${cross.sourceId}?y=${refYear}`,
        value: cross.value,
        refYear,
        deltaPct,
        tolerancePct: cross.tolerancePct,
        status: "ok",
      },
    };
  };

  const ranked = (refYear: number) => ({
    ...prov("comtrade", refYear),
    kind: "ranked",
    items: [
      { code: "84", labelFr: "Machines", valueUsd: 100, sharePct: 50 },
      { code: "87", labelFr: "Véhicules", valueUsd: 60, sharePct: 30 },
    ],
  });

  const label = (value: string) => ({
    ...prov("wikidata", year),
    kind: "label",
    value,
  });
  return {
    schemaVersion: 2,
    iso3: "FRA",
    nameFr: "France",
    generatedAt: `${year}-12-15`,
    economy: {
      gdp: measure("worldbank", year - 2, 3_000_000_000_000, "USD", {
        sourceId: "imf",
        value: 3_030_000_000_000,
        tolerancePct: 5,
      }),
      population: measure("worldbank", year - 2, 68_000_000, "personnes", {
        sourceId: "imf",
        value: 68_500_000,
        tolerancePct: 3,
      }),
      exportsGoods: measure("comtrade", year - 2, 600_000_000_000, "USD", {
        sourceId: "worldbank",
        value: 610_000_000_000,
        tolerancePct: 10,
      }),
      importsGoods: measure("comtrade", year - 2, 700_000_000_000, "USD"),
      topExports: ranked(year - 2),
      topImports: ranked(year - 2),
      exportPartners: ranked(year - 2),
      importPartners: ranked(year - 2),
      sectorShares: {
        agri: measure("worldbank", year - 3, 2, "%"),
        industry: measure("worldbank", year - 3, 19, "%"),
        services: measure("worldbank", year - 3, 79, "%"),
      },
    },
    politics: {
      regime: {
        ...prov("owid-vdem", year - 1),
        kind: "classification",
        scheme: "V-Dem RoW",
        code: 3,
        labelFr: "démocratie libérale",
        definitionUrl: "https://example.org/vdem/row",
      },
      constitutionalForm: label("république semi-présidentielle"),
      headOfState: label("Président de la République"),
      headOfGovernment: label("Premier ministre"),
    },
  };
}

/** Un fait absent valide (secteurs de l'économie jamais publiés depuis 2022), prêt à être modifié. */
export function absentFact(
  changes: Record<string, unknown> = {},
  year = 2026,
): Record<string, unknown> {
  return {
    kind: "absent",
    sourceId: "worldbank",
    queryUrl: "https://example.org/api/worldbank?sectors",
    humanUrl: "https://example.org/worldbank",
    retrievedAt: `${year}-12-10`,
    reason:
      "la Banque mondiale n'a pas publié de parts récentes pour les trois secteurs",
    lastYear: 2022,
    ...changes,
  };
}

/** Copie profonde de `value` avec `path` (ex. "economy.gdp.refYear") remplacé ; `undefined` supprime la clé. */
export function withPath(
  value: unknown,
  path: string,
  replacement: unknown,
): unknown {
  const copy: unknown = structuredClone(value);
  const keys = path.split(".");
  const last = keys.pop();
  let node = copy as Record<string, unknown>;
  for (const k of keys) node = node[k] as Record<string, unknown>;
  if (last === undefined) throw new Error("chemin vide");
  if (replacement === undefined) delete node[last];
  else node[last] = replacement;
  return copy;
}
