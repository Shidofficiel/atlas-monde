/**
 * Lexique : une définition courte, en mots simples, pour chaque terme difficile.
 * Règles : pas de chiffre (aucun nombre inventé), 200 caractères au plus, et les noms officiels
 * (V-Dem, « autocratie électorale »…) gardés tels quels, expliqués à côté.
 */

export type GlossaryEntry = {
  /** Le mot tel qu'il s'affiche dans le texte. */
  readonly label: string;
  readonly definition: string;
  /** Page pour aller plus loin (https), quand une source la justifie. */
  readonly moreUrl?: string;
};

const VDEM_EXPLAINER = "https://ourworldindata.org/democracy";

export const GLOSSARY = {
  pib: {
    label: "PIB",
    definition:
      "Produit intérieur brut : la valeur de tout ce qu'un pays produit en un an, biens et services. C'est la mesure habituelle de la taille de son économie.",
  },
  exportation: {
    label: "exportation",
    definition:
      "Un produit qu'un pays vend à d'autres pays. On dit aussi « vente à l'étranger ».",
  },
  importation: {
    label: "importation",
    definition:
      "Un produit qu'un pays achète à d'autres pays. On dit aussi « achat à l'étranger ».",
  },
  biens: {
    label: "biens",
    definition:
      "Des objets que l'on peut toucher et transporter : voitures, blé, téléphones. Les services (tourisme, banque) ne sont pas comptés. On écrit « produits » dans la fiche ; en économie, on dit « biens ».",
  },
  sh: {
    label: "SH",
    definition:
      "Système harmonisé (« HS » en anglais) : une liste mondiale qui range chaque produit échangé dans un chapitre, repéré par un code à deux chiffres.",
  },
  partenaire: {
    label: "partenaire",
    definition:
      "Un pays avec lequel le pays étudié fait du commerce : il lui vend des produits ou lui en achète.",
  },
  recoupement: {
    label: "recoupement",
    definition:
      "On compare un chiffre avec celui d'une deuxième source. S'ils sont proches, on peut s'y fier davantage.",
  },
  fiabilite: {
    label: "fiabilité",
    definition:
      "Notre confiance dans un chiffre. Élevée : deux sources sont d'accord. Moyenne : une seule source. Faible : les sources se contredisent.",
  },
  vdem: {
    label: "V-Dem",
    definition:
      "Un institut de recherche universitaire (en Suède) qui classe chaque pays selon la qualité de ses élections et de ses libertés.",
    moreUrl: "https://v-dem.net/about/v-dem-project/",
  },
  autocratieFermee: {
    label: "autocratie fermée",
    definition:
      "Catégorie V-Dem. Les citoyens ne choisissent ni le chef de l'État ni le parlement lors d'élections ouvertes à plusieurs partis.",
    moreUrl: VDEM_EXPLAINER,
  },
  autocratieElectorale: {
    label: "autocratie électorale",
    definition:
      "Catégorie V-Dem. Il y a des élections avec plusieurs partis, mais elles ne sont pas assez libres ni équitables pour être vraiment démocratiques.",
    moreUrl: VDEM_EXPLAINER,
  },
  democratieElectorale: {
    label: "démocratie électorale",
    definition:
      "Catégorie V-Dem. Les élections avec plusieurs partis sont libres et équitables, et les libertés de base (parler, s'associer) sont respectées.",
    moreUrl: VDEM_EXPLAINER,
  },
  democratieLiberale: {
    label: "démocratie libérale",
    definition:
      "Catégorie V-Dem. En plus d'élections libres : la justice est indépendante, la loi vaut pour tous et le pouvoir est contrôlé par le parlement et les tribunaux.",
    moreUrl: VDEM_EXPLAINER,
  },
  formeConstitutionnelle: {
    label: "forme constitutionnelle",
    definition:
      "Comment la constitution organise le pouvoir : monarchie ou république, présidentielle ou parlementaire. Ce n'est pas le régime V-Dem, qui juge la pratique.",
  },
  nes: {
    label: "nes",
    definition:
      "« Not elsewhere specified » : un regroupement de partenaires que les statistiques ne détaillent pas pays par pays. Ce n'est pas un pays.",
  },
  frontieresContestees: {
    label: "frontières contestées",
    definition:
      "Certaines frontières font débat (Cachemire, Crimée, Sahara occidental, Taïwan…). La carte suit la vue par défaut de Natural Earth, sans prendre parti.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export type TermId = keyof typeof GLOSSARY;

/** L'entrée d'un terme, avec ses champs facultatifs. */
export function entryOf(id: TermId): GlossaryEntry {
  return GLOSSARY[id];
}

export const TERM_IDS = Object.keys(GLOSSARY) as TermId[];

/** Les 4 catégories de la classification V-Dem, avec leurs noms officiels. */
export const VDEM_CATEGORY_IDS = [
  "autocratieFermee",
  "autocratieElectorale",
  "democratieElectorale",
  "democratieLiberale",
] as const satisfies readonly TermId[];
