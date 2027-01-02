import config from "../../data/crosscheck.config.json" with { type: "json" };
import { el } from "../dom.ts";
import type { SourcesRegistry } from "../schema/registry.ts";
import { link, list, para, section, shell, sourceList } from "./layout.ts";

const INDICATORS: readonly (readonly [
  keyof typeof config.indicators,
  string,
])[] = [
  ["gdp", "PIB"],
  ["population", "population"],
  ["exportsGoods", "exportations de biens"],
  ["importsGoods", "importations de biens"],
];

function publisher(registry: SourcesRegistry, id: string): string {
  return registry.sources.find((s) => s.id === id)?.publisher ?? id;
}

export function renderMethodologie(
  root: HTMLElement,
  registry: SourcesRegistry,
): void {
  const main = shell(root, "Méthodologie");

  section(
    main,
    "Principe",
    para(
      "Atlas Monde est une carte éducative. Priorité absolue : ne jamais afficher une valeur sans pouvoir dire d'où elle vient. Les valeurs sont reprises telles que publiées par les sources (arrondi d'affichage seul) ; aucun texte n'est généré librement : la phrase de spécialité économique est un gabarit rempli avec les données.",
    ),
  );

  section(
    main,
    "Sources",
    para(
      "Les licences et attributions détaillées sont sur la page des ",
      link("crédits", "credits.html"),
      ".",
    ),
    sourceList(registry, false),
  );

  const tolerances = INDICATORS.map(([key, label]) => {
    const i = config.indicators[key];
    return [
      el("strong", `${label} : `),
      `${publisher(registry, i.primary)} recoupé avec ${publisher(registry, i.secondary)}, tolérance de ${i.tolerancePct} %.`,
    ];
  });

  section(
    main,
    "Règles de vérification",
    list([
      [
        el("strong", "Provenance. "),
        "Chaque fait affiché porte sa source (avec la requête exacte et la page lisible), l'année de référence, la date de récupération et un niveau de confiance. Un fait sans source, sans année ou avec une source inconnue est refusé par la validation, qui bloque la fusion dans la branche principale.",
      ],
      [
        el("strong", "Fraîcheur. "),
        "L'année de référence doit être au plus 3 ans avant la génération de la fiche pour l'économie et le commerce, 2 ans pour la politique ; la récupération date de 30 jours au plus. Un fait récupéré il y a plus de 180 jours est signalé « donnée ancienne », et un bandeau prévient quand toute la fiche a plus de 180 jours. Un audit hebdomadaire signale les fiches à rafraîchir et les liens morts.",
      ],
      [
        el("strong", "Recoupement de 2 sources. "),
        "Le PIB, la population et le commerce de biens sont comparés à une seconde source, pour la même année de référence (jamais une projection ni une autre année). L'écart est relatif à la source principale :",
        list(tolerances),
      ],
    ]),
    para(
      el("strong", "Niveaux de confiance. "),
      "« élevée » : les deux sources concordent dans la tolérance. « moyenne » : une seule source (pas de recoupement possible, par exemple le régime politique ou les classements par produit ou partenaire). « faible » : les sources sont divergentes, c'est-à-dire que l'écart dépasse la tolérance. Un classement hérite de « faible » quand le total de son flux est divergent.",
    ),
    para(
      el("strong", "Écart « divergent ». "),
      "Un écart au-delà de la tolérance est toujours affiché, avec les deux valeurs, un badge « faible » et une note rédigée par un humain. La note ne cite que des faits vérifiés et dit « la cause n'est pas établie » quand elle ne l'est pas. Si les données changent, la note doit être relue.",
    ),
  );

  section(
    main,
    "Limites",
    para(
      "Le recoupement compare deux compilations indépendantes, pas des origines indépendantes : la Banque mondiale, le FMI et UN Comtrade reprennent en grande partie les statistiques officielles des mêmes offices nationaux, des erreurs à la source peuvent donc se retrouver dans les deux séries. Les contrôles automatiques vérifient la provenance, la fraîcheur et la cohérence entre sources ; ils ne prouvent pas la vérité absolue. Une relecture humaine des changements de données reste nécessaire.",
    ),
  );

  section(
    main,
    "Frontières contestées",
    para(
      "La carte suit la vue par défaut de Natural Earth. Plusieurs frontières sont contestées (Cachemire, Crimée, Sahara occidental, Taïwan, etc.) : leur tracé ne reflète aucune position officielle et aucune vue nationale n'est appliquée.",
    ),
  );

  section(
    main,
    "Commerce : exclusions",
    para(
      "Les classements de partenaires commerciaux excluent les agrégats d'UN Comtrade (« World », zones « nes » pour « not elsewhere specified », soutes, zones franches). Ils ne sont pas des pays : ils sont listés à part, avec leur part du total, sous « Hors classement ». Taïwan n'est pas publiée à part par Comtrade : ses échanges sont classés dans « Other Asia, nes ». Elle n'apparaît donc jamais comme partenaire, et cette zone peut représenter une part importante des flux de certains pays.",
    ),
  );

  section(
    main,
    "Régime politique : V-Dem via Our World in Data",
    para(
      "Le régime est la classification « Regimes of the World » de V-Dem, telle que publiée par Our World in Data (OWID) : elle est affichée « Selon V-Dem (année) », jamais comme un fait brut. Attention : la série d'OWID peut différer du codage de V-Dem lui-même. OWID classe en « autocratie fermée » les années sans élection législative prévue, là où V-Dem code parfois « autocratie électorale ». Pour cette raison, la classe affichée de chaque pays est recoupée avec le tableau 1 du Democracy Report 2026 de V-Dem lui-même (page 15, classes de 2025) : une classe qui différerait bloque la publication, et la zone grise signalée par V-Dem (« + » ou « - ») est indiquée dans la note. La forme constitutionnelle et les dirigeants viennent de Wikidata, une base collaborative ; les deux informations sont affichées côte à côte sans rapprochement, et aucun écart n'est expliqué pays par pays. Quand Wikidata est incomplet ou périmé et qu'une source officielle le prouve, une correction éditoriale citée le remplace avec une note explicite (aujourd'hui : le Premier ministre d'Arabie saoudite, source SPA).",
    ),
  );

  section(
    main,
    "Licences",
    para(
      "Code : MIT. Données des fiches (public/data) : ",
      link(
        "CC BY-SA 4.0",
        "https://creativecommons.org/licenses/by-sa/4.0/deed.fr",
      ),
      ", car elles dérivent de V-Dem. Détails et attributions sur la page des ",
      link("crédits", "credits.html"),
      ".",
    ),
    para(link("Retour à la carte", "./")),
  );
}
