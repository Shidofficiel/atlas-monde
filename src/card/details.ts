import { el } from "../dom.ts";
import {
  type Absent,
  type CountryProfile,
  isAbsent,
} from "../schema/profile.ts";
import { formatDateFr } from "../text/format.ts";
import { PRODUCTS } from "../text/trade-words.ts";
import { createTerm } from "../ui/term.ts";
import { type Fact, renderFact } from "./fact.ts";

const DETAILS_SUMMARY = "Voir les détails et les sources";

const POLITICS_NOTE =
  "La classification V-Dem et la forme constitutionnelle viennent de sources différentes. Elles sont affichées telles quelles, sans rapprochement.";

type Label = readonly (string | Node)[];

/** Une part de l'économie, avec « PIB » expliqué. */
const shareOfGdp = (sector: string): Label => [
  `${sector} (part du `,
  createTerm("pib"),
  ")",
];

/** Les trois parts, ou l'unique fait absent qui les remplace. */
function sectorFacts(
  shares: CountryProfile["economy"]["sectorShares"],
  fact: (id: string, label: Label, value: Fact | Absent) => HTMLElement,
): HTMLElement[] {
  if (isAbsent(shares))
    return [
      fact(
        "economy.sectorShares",
        shareOfGdp("Agriculture, industrie et services"),
        shares,
      ),
    ];
  return [
    fact("economy.sectorShares.agri", shareOfGdp("Agriculture"), shares.agri),
    fact(
      "economy.sectorShares.industry",
      shareOfGdp("Industrie"),
      shares.industry,
    ),
    fact(
      "economy.sectorShares.services",
      shareOfGdp("Services"),
      shares.services,
    ),
  ];
}

function economySection(
  economy: CountryProfile["economy"],
  today: Date,
): HTMLElement[] {
  const fact = (
    id: string,
    label: Label,
    value: Fact | Absent,
    showProductCodes = false,
  ) => renderFact(value, { id, label, today, showProductCodes });

  return [
    el("h3", "Économie"),
    fact("economy.gdp", [createTerm("pib")], economy.gdp),
    fact("economy.population", ["Population"], economy.population),
    fact(
      "economy.exportsGoods",
      [
        createTerm("exportation", { label: "Exportations" }),
        " de ",
        createTerm("biens", { label: PRODUCTS }),
      ],
      economy.exportsGoods,
    ),
    fact(
      "economy.importsGoods",
      [
        createTerm("importation", { label: "Importations" }),
        " de ",
        createTerm("biens", { label: PRODUCTS }),
      ],
      economy.importsGoods,
    ),
    fact(
      "economy.topExports",
      ["Principaux produits exportés"],
      economy.topExports,
      true,
    ),
    fact(
      "economy.topImports",
      ["Principaux produits importés"],
      economy.topImports,
      true,
    ),
    fact(
      "economy.exportPartners",
      ["Principaux clients"],
      economy.exportPartners,
    ),
    fact(
      "economy.importPartners",
      ["Principaux fournisseurs"],
      economy.importPartners,
    ),
    ...sectorFacts(economy.sectorShares, fact),
  ];
}

/**
 * Section « Politique ». Le régime est une classification de V-Dem (jamais un fait brut) ;
 * les dirigeants sont datés de leur récupération. Aucun rapprochement n'est fait entre le
 * régime et la forme constitutionnelle : un écart éventuel reste visible, sans explication.
 */
function politicsSection(
  politics: CountryProfile["politics"],
  today: Date,
): HTMLElement[] {
  const fact = (id: string, label: Label, value: Fact) =>
    renderFact(value, { id, label, today });
  const leaderLabel = (
    role: string,
    leader: { retrievedAt: string },
  ): Label => [`${role} au ${formatDateFr(leader.retrievedAt)}`];

  return [
    el("h3", "Politique"),
    fact(
      "politics.regime",
      ["Régime politique (classification)"],
      politics.regime,
    ),
    fact(
      "politics.constitutionalForm",
      [
        createTerm("formeConstitutionnelle", {
          label: "Forme constitutionnelle",
        }),
      ],
      politics.constitutionalForm,
    ),
    el("p", POLITICS_NOTE, {
      class: "politics-note",
      "data-politics-note": "",
    }),
    fact(
      "politics.headOfState",
      leaderLabel("Chef de l'État", politics.headOfState),
      politics.headOfState,
    ),
    fact(
      "politics.headOfGovernment",
      leaderLabel("Chef du gouvernement", politics.headOfGovernment),
      politics.headOfGovernment,
    ),
  ];
}

/**
 * Tout le détail sourcé, replié par défaut mais toujours dans la page : chaque valeur de la
 * fiche y garde sa source, son année, sa date de récupération et sa fiabilité.
 */
export function renderDetails(
  profile: CountryProfile,
  today: Date,
): HTMLElement {
  const details = el("details", undefined, {
    class: "card-details",
    "data-details": "",
  });
  details.append(
    el("summary", DETAILS_SUMMARY),
    ...economySection(profile.economy, today),
    ...politicsSection(profile.politics, today),
  );
  return details;
}
