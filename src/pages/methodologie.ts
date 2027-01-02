import config from "../../data/crosscheck.config.json" with { type: "json" };
import { el } from "../dom.ts";
import type { SourcesRegistry } from "../schema/registry.ts";
import { createTerm } from "../ui/term.ts";
import {
  addContents,
  link,
  list,
  para,
  section,
  shell,
  sourceList,
} from "./layout.ts";
import { addLexicon } from "./lexicon.ts";
import {
  addBorders,
  addMissingFigures,
  addPolitics,
  addTradeArrows,
  addTradeExclusions,
} from "./methodologie-topics.ts";

const INTRO =
  "Comment nous trouvons, vérifions et affichons chaque chiffre, et ce que nous ne savons pas.";

const INDICATORS: readonly (readonly [
  keyof typeof config.indicators,
  string,
])[] = [
  ["gdp", "PIB"],
  ["population", "population"],
  ["exportsGoods", "ventes de produits à l'étranger"],
  ["importsGoods", "achats de produits à l'étranger"],
];

function publisher(registry: SourcesRegistry, id: string): string {
  return registry.sources.find((s) => s.id === id)?.publisher ?? id;
}

function addPrinciple(main: HTMLElement): void {
  section(
    main,
    "principe",
    "Notre règle",
    para(
      "Atlas Monde est une carte pour apprendre. Notre règle numéro un : ne jamais montrer un chiffre sans dire d'où il vient.",
    ),
    para(
      "Les chiffres sont repris tels que les sources les publient. Seul l'arrondi change, à l'affichage. Nous n'écrivons aucun texte libre sur les pays.",
    ),
  );
}

function addCardExplanation(main: HTMLElement): void {
  section(
    main,
    "fiche",
    "Lire la fiche d'un pays",
    para(
      "La fiche montre d'abord une vue courte : quelques chiffres clés et quelques phrases. Ces phrases sont des modèles fixes, remplis avec les données. Par exemple : « Ses trois premiers produits vendus : … ». Rien n'est deviné, et aucun mot ne juge le pays (pas de « riche » ni de « pauvre »).",
    ),
    para(
      "Sous la vue courte, « Voir les détails et les sources » est replié, mais il est bien dans la page. Il donne la valeur exacte, la source, l'année de référence, la date de récupération, la fiabilité, la comparaison entre sources, les notes et les codes ",
      createTerm("sh"),
      ". Chaque chiffre de la vue courte se retrouve là-bas.",
    ),
  );
}

function addSources(main: HTMLElement, registry: SourcesRegistry): void {
  section(
    main,
    "sources",
    "Les sources",
    para(
      "Toutes les valeurs viennent de ces sources. Les licences et les mentions exigées sont sur la page des ",
      link("crédits", "credits.html"),
      ".",
    ),
    sourceList(registry, false),
  );
}

function tolerancesList(registry: SourcesRegistry): HTMLUListElement {
  return list(
    INDICATORS.map(([key, label]) => {
      const i = config.indicators[key];
      return [
        el("strong", `${label} : `),
        `${publisher(registry, i.primary)} comparée à ${publisher(registry, i.secondary)}, écart permis : ${i.tolerancePct} %.`,
      ];
    }),
  );
}

function addVerificationRules(
  main: HTMLElement,
  registry: SourcesRegistry,
): void {
  section(
    main,
    "verification",
    "Comment nous vérifions",
    list([
      [
        el("strong", "Provenance. "),
        "Chaque fait porte sa source (avec la requête exacte et la page lisible), son année de référence, sa date de récupération et sa fiabilité. Un fait sans source, sans année ou avec une source inconnue est refusé. Ce contrôle bloque la mise en ligne.",
      ],
      [
        el("strong", "Fraîcheur. "),
        "L'année de référence a au plus 3 ans pour l'économie et le commerce, et 2 ans pour la politique. La récupération date de 30 jours au plus. Un fait récupéré il y a plus de 180 jours est marqué « donnée ancienne ». Un bandeau prévient quand toute la fiche a plus de 180 jours. Un audit chaque semaine repère les fiches à rafraîchir et les liens morts.",
      ],
      [
        el("strong", "Recoupement de 2 sources. "),
        "Le ",
        createTerm("pib"),
        ", la population et le commerce de produits sont comparés à une deuxième source, pour la même année de référence (jamais une prévision ni une autre année). L'écart est calculé par rapport à la source principale, et doit rester sous un seuil :",
        tolerancesList(registry),
      ],
    ]),
    para(
      el("strong", "Niveaux de fiabilité. "),
      "Fiabilité bonne (niveau « élevée » dans les données) : les deux sources sont d'accord, dans l'écart permis. Fiabilité moyenne : une seule source, donc pas de recoupement possible (régime politique, classements par produit ou par partenaire). Fiabilité faible : les sources sont divergentes, c'est-à-dire que l'écart dépasse le seuil. Un classement prend « faible » quand le total de son flux est divergent.",
    ),
    para(
      el("strong", "Écart « divergent ». "),
      "Un écart trop grand est affiché avec les deux valeurs, un badge « faible » et une note. Jusqu'à 50 %, c'est une phrase fixe qui donne l'écart mesuré. Une note écrite par une personne passe avant. La note dit « la cause n'est pas établie » quand elle ne l'est pas. Au-delà de 50 %, le chiffre n'est pas affiché tant qu'une personne n'a pas relu l'écart (voir « Quand un chiffre manque »).",
    ),
  );
}

function addLimits(main: HTMLElement): void {
  section(
    main,
    "limites",
    "Ce que nous ne pouvons pas garantir",
    para(
      "Le recoupement compare deux compilations indépendantes, pas des origines indépendantes. La Banque mondiale, le FMI et UN Comtrade reprennent en grande partie les statistiques officielles des mêmes offices nationaux. Une erreur à la source peut donc se retrouver dans les deux séries.",
    ),
    para(
      "Nos contrôles automatiques vérifient la provenance, la fraîcheur et l'accord entre sources. Ils ne prouvent pas la vérité absolue. Une relecture humaine des changements de données reste nécessaire.",
    ),
  );
}

function addLicences(main: HTMLElement): void {
  section(
    main,
    "licences",
    "Licences",
    para(
      "Le code est sous licence MIT. Les données des fiches (dossier public/data) sont sous licence ",
      link(
        "CC BY-SA 4.0",
        "https://creativecommons.org/licenses/by-sa/4.0/deed.fr",
      ),
      ", car elles dérivent de V-Dem. Les détails et les mentions exigées sont sur la page des ",
      link("crédits", "credits.html"),
      ".",
    ),
    para(link("Retour à la carte", "./")),
  );
}

export function renderMethodologie(
  root: HTMLElement,
  registry: SourcesRegistry,
): void {
  const main = shell(root, "methodologie", "Méthodologie", INTRO);
  addPrinciple(main);
  addCardExplanation(main);
  addSources(main, registry);
  addVerificationRules(main, registry);
  addLimits(main);
  addTradeArrows(main);
  addBorders(main);
  addTradeExclusions(main);
  addMissingFigures(main);
  addPolitics(main);
  addLexicon(main);
  addLicences(main);
  addContents(main);
}
