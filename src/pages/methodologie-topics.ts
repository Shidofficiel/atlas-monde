// Les sujets précis de la page Méthodologie : flèches, frontières, commerce et politique.
import { el } from "../dom.ts";
import { createTerm } from "../ui/term.ts";
import { list, para, section } from "./layout.ts";

export function addTradeArrows(main: HTMLElement): void {
  section(
    main,
    "fleches",
    "Les flèches du commerce",
    para(
      "Quand on choisit un pays, des flèches partent de lui (bouton « Ventes ») ou arrivent chez lui (bouton « Achats »). Un seul sens s'affiche à la fois.",
    ),
    list([
      [
        el("strong", "Le résumé en haut de la fiche. "),
        "Juste sous les boutons, 3 lignes disent combien le pays a vendu (ou acheté) à l'étranger cette année-là. Elles citent ses 3 premiers clients (ou fournisseurs) et la part que couvrent les flèches. C'est un modèle de phrase rempli avec les chiffres sourcés de la fiche, jamais un texte libre. « Produits » veut dire des objets que l'on peut toucher (voitures, blé, téléphones), pas les services (tourisme, banque).",
      ],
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

export function addBorders(main: HTMLElement): void {
  section(
    main,
    "frontieres",
    "Les frontières contestées",
    para(
      "La carte suit la vue par défaut de Natural Earth. Plusieurs frontières sont contestées (Cachemire, Crimée, Sahara occidental, Taïwan, etc.). Leur tracé ne reflète aucune position officielle, et aucune vue nationale n'est appliquée.",
    ),
  );
}

export function addTradeExclusions(main: HTMLElement): void {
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

export function addMissingFigures(main: HTMLElement): void {
  section(
    main,
    "manques",
    "Quand un chiffre manque",
    para(
      "Une fiche peut être partielle. À la place du chiffre, elle écrit « Donnée récente indisponible », la raison, puis « Dernière année connue » quand il y en a une. La source consultée et la date de vérification restent affichées. Aucun chiffre n'est deviné pour combler le vide.",
    ),
    para(
      "Il y a deux cas. Soit la source n'a rien publié de récent (par exemple, les parts des secteurs de l'économie). Soit deux sources se contredisent de plus de 50 % et personne n'a encore relu l'écart : le chiffre n'est pas affiché, pour ce pays seulement.",
    ),
    para(
      "Le total du commerce d'un pays peut couvrir plus que lui. L'ONU donne parfois un groupe, comme « France, Monaco ». Quand c'est le cas, la fiche le redit à côté du total.",
    ),
  );
}

export function addPolitics(main: HTMLElement): void {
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
