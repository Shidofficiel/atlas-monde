/**
 * Nom simple de chaque chapitre du Système harmonisé (SH, deux chiffres) apparu dans les fiches.
 * Écrit à la main, au plus près de l'intitulé officiel (`data/ref/hs2-fr.json`), sans rien ajouter.
 * Quand le nom est plus court que l'intitulé, il garde le premier terme (ex. chapitre 12).
 * Un chapitre absent de cette liste garde le début de son intitulé officiel (voir `productName`).
 */
export const PRODUCT_NAMES: Readonly<Record<string, string>> = {
  "02": "viandes",
  "06": "plantes vivantes et fleurs",
  "08": "fruits comestibles",
  "09": "café, thé, maté et épices",
  "12": "graines et fruits oléagineux",
  "15": "graisses et huiles animales ou végétales",
  "26": "minerais",
  "27": "combustibles (pétrole, gaz, charbon)",
  "29": "produits chimiques organiques",
  "30": "produits pharmaceutiques",
  "31": "engrais",
  "39": "matières plastiques",
  "62": "vêtements (hors tricots)",
  "71": "perles, pierres et métaux précieux",
  "84": "machines et appareils mécaniques",
  "85": "machines et appareils électriques",
  "87": "véhicules terrestres et pièces",
  "88": "avions et engins spatiaux",
  "89": "bateaux",
  "90": "instruments d'optique et de mesure",
  "91": "montres et horloges",
  "94": "meubles et luminaires",
};
