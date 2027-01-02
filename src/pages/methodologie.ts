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

const INTRO =
  "Comment nous trouvons, vérifions et affichons chaque chiffre, et ce que nous ne savons pas.";

const INDICATORS: readonly (readonly [
  keyof typeof config.indicators,
  string,
])[] = [
  ["gdp", "PIB"],
  ["population", "population"],
  ["exportsGoods", "ventes de biens à l'étranger"],
  ["importsGoods", "achats de biens à l'étranger"],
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
        ", la population et le commerce de biens sont comparés à une deuxième source, pour la même année de référence (jamais une prévision ni une autre année). L'écart est calculé par rapport à la source principale, et doit rester sous un seuil :",
        tolerancesList(registry),
      ],
    ]),
    para(
      el("strong", "Niveaux de fiabilité. "),
      "Fiabilité bonne (niveau « élevée » dans les données) : les deux sources sont d'accord, dans l'écart permis. Fiabilité moyenne : une seule source, donc pas de recoupement possible (régime politique, classements par produit ou par partenaire). Fiabilité faible : les sources sont divergentes, c'est-à-dire que l'écart dépasse le seuil. Un classement prend « faible » quand le total de son flux est divergent.",
    ),
    para(
      el("strong", "Écart « divergent ». "),
      "Un écart trop grand est toujours affiché, avec les deux valeurs, un badge « faible » et une note écrite par une personne. La note ne cite que des faits vérifiés. Elle dit « la cause n'est pas établie » quand elle ne l'est pas. Si les données changent, la note doit être relue.",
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

function addTradeArrows(main: HTMLElement): void {
  section(
    main,
    "fleches",
    "Les flèches du commerce",
    para(
      "Quand on choisit un pays, des flèches partent de lui (bouton « Ventes ») ou arrivent chez lui (bouton « Achats »). Un seul sens s'affiche à la fois.",
    ),
    list([
      [
        el("strong", "Ce qu'elles montrent. "),
        "Les 5 premiers partenaires que ce pays déclare lui-même à UN Comtrade, pour l'année indiquée dans la fiche. Plus la flèche est épaisse, plus la part du partenaire est grande.",
      ],
      [
        el("strong", "Ce qu'elles ne montrent pas. "),
        "Elles ne montrent pas ce que le partenaire déclare de son côté, car les deux chiffres ne concordent pas toujours. Elles ne montrent pas non plus les services, ni les partenaires après le 5e. La légende donne la part couverte par les 5 flèches : le reste n'est pas dessiné.",
      ],
      [
        el("strong", "Zones sans lieu. "),
        "Certains échanges sont rangés dans des zones qui ne sont pas des pays, comme « Other Asia, nes ». Ils n'ont aucune flèche. Ils sont dans une pastille « Hors carte », avec leur part. Aucune flèche ne va vers Taïwan, car Taïwan n'est pas publiée à part.",
      ],
      [
        el("strong", "Pays sans fiche. "),
        "Aucune flèche ne part d'un pays sans fiche.",
      ],
    ]),
  );
}

function addBorders(main: HTMLElement): void {
  section(
    main,
    "frontieres",
    "Les frontières contestées",
    para(
      "La carte suit la vue par défaut de Natural Earth. Plusieurs frontières sont contestées (Cachemire, Crimée, Sahara occidental, Taïwan, etc.). Leur tracé ne reflète aucune position officielle, et aucune vue nationale n'est appliquée.",
    ),
  );
}

function addTradeExclusions(main: HTMLElement): void {
  section(
    main,
    "commerce",
    "Commerce : ce qui n'est pas un pays",
    para(
      "Les classements de partenaires laissent de côté les regroupements d'UN Comtrade : « World », les zones « nes » (",
      createTerm("nes"),
      "), les soutes et les zones franches. Ce ne sont pas des pays. Ils sont listés à part, avec leur part du total, sous « Hors classement ».",
    ),
    para(
      "Taïwan n'est pas publiée à part par Comtrade : ses échanges sont rangés dans « Other Asia, nes ». Elle n'apparaît donc jamais comme partenaire. Cette zone peut peser lourd dans les flux de certains pays.",
    ),
  );
}

function addPolitics(main: HTMLElement): void {
  section(
    main,
    "politique",
    "Régime politique et dirigeants",
    para(
      "Le régime est la classification « Regimes of the World » de ",
      createTerm("vdem"),
      ", telle que publiée par Our World in Data (OWID). Elle s'affiche « Selon V-Dem (année) », jamais comme un fait brut. Ses 4 catégories gardent leur nom officiel : ",
      createTerm("autocratieFermee"),
      ", ",
      createTerm("autocratieElectorale"),
      ", ",
      createTerm("democratieElectorale"),
      " et ",
      createTerm("democratieLiberale"),
      ".",
    ),
    para(
      "Attention : la série d'OWID peut différer du codage de V-Dem lui-même. OWID classe en « autocratie fermée » les années sans élection législative prévue. V-Dem code parfois « autocratie électorale » dans ce cas.",
    ),
    para(
      "Pour cette raison, la classe de chaque pays est recoupée avec le tableau 1 du Democracy Report 2026 de V-Dem (page 15, classes de 2025). Si une classe diffère, la publication est bloquée. La zone grise signalée par V-Dem (« + » ou « - ») est indiquée dans la note.",
    ),
    para(
      "La ",
      createTerm("formeConstitutionnelle"),
      " et les dirigeants viennent de Wikidata, une base collaborative. Les dirigeants sont affichés avec la date où nous les avons lus. Les deux informations sont côte à côte, sans rapprochement : aucun écart n'est expliqué pays par pays.",
    ),
    para(
      "Quand Wikidata est incomplet ou périmé, et qu'une source officielle le prouve, une correction éditoriale citée le remplace, avec une note. Il n'y en a qu'une aujourd'hui. Pour l'Arabie saoudite, Wikidata ne liste que le roi comme chef du gouvernement. L'Agence de presse saoudienne (SPA) désigne le prince héritier Mohammed ben Salmane comme Premier ministre : c'est lui qui s'affiche, avec cette source.",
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
  addPolitics(main);
  addLexicon(main);
  addLicences(main);
  addContents(main);
}
