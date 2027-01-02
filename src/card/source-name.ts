import sources from "../../data/sources.json" with { type: "json" };

/** Le nom de l'éditeur d'une source (« Banque mondiale »), ou son identifiant s'il est inconnu. */
export function sourceName(id: string): string {
  return sources.sources.find((s) => s.id === id)?.publisher ?? id;
}
