import sources from "../../data/sources.json" with { type: "json" };
import type { Confidence } from "../schema/primitives.ts";
import {
  type CountryProfile,
  isAbsent,
  type RankedList,
} from "../schema/profile.ts";

/** Sens des échanges : ce que le pays vend (exportations) ou ce qu'il achète (importations). */
export type Flow = "sells" | "buys";

/** Un partenaire que la carte dessine : une flèche le relie au pays choisi. */
export type TradeArrow = {
  iso3: string;
  name: string;
  sharePct: number;
  valueUsd: number;
};

/**
 * Une part du commerce qu'on ne peut pas dessiner, et qu'on annonce donc à côté :
 * - `unlocated` : poste de la source sans lieu précis (« Other Asia, nes ») ;
 * - `small-areas` : plusieurs de ces postes, trop petits pour une pastille chacun ;
 * - `no-shape` : vrai pays, mais sans forme sur la carte ;
 * - `same-country` : le pays se déclare lui-même comme partenaire (rien à relier).
 */
export type OffMapShare = {
  label: string;
  sharePct: number;
  valueUsd: number;
  reason: "unlocated" | "small-areas" | "no-shape" | "same-country";
  note?: string;
};

/** D'où vient la liste des partenaires : c'est le pays choisi qui la déclare à cette source. */
type FlowSource = {
  id: string;
  name: string;
  refYear: number;
  confidence: Confidence;
  retrievedAt: string;
};

export type FlowModel = {
  country: { iso3: string; name: string };
  flow: Flow;
  /** `null` quand la fiche n'a pas de liste de partenaires pour ce sens : aucune flèche à dessiner. */
  source: FlowSource | null;
  /** Les flèches, dans l'ordre de la source (du plus gros partenaire au plus petit). */
  arrows: TradeArrow[];
  offMap: OffMapShare[];
  /** Somme des parts des flèches dessinées : le reste du commerce n'est pas sur la carte. */
  drawnSharePct: number;
};

/** Un poste écarté pèse moins que ça : il rejoint le regroupement « autres postes ». */
const OWN_CHIP_MIN_SHARE_PCT = 1;
/** Le regroupement n'est annoncé qu'à partir de là : en dessous, il s'afficherait « 0 % ». */
const GROUP_MIN_SHARE_PCT = 0.05;

/** Épaisseur d'une flèche, en pixels d'écran : 2 px pour une part nulle, 12 px à 30 % et au-delà. */
const MIN_WIDTH_PX = 2;
const MAX_WIDTH_PX = 12;
const FULL_WIDTH_SHARE_PCT = 30;

/**
 * Échelle racine carrée, la même pour tous les pays : une part de 10 % fait la même
 * épaisseur en France et en Chine, et la légende peut donner des repères fixes.
 */
export function arrowWidthPx(sharePct: number): number {
  const ratio = Math.min(Math.max(sharePct, 0) / FULL_WIDTH_SHARE_PCT, 1);
  return MIN_WIDTH_PX + (MAX_WIDTH_PX - MIN_WIDTH_PX) * Math.sqrt(ratio);
}

/** « UN Comtrade (API publique preview) » devient « UN Comtrade ». */
export function sourceShortName(id: string): string {
  const name = sources.sources.find((s) => s.id === id)?.name ?? id;
  return name.replace(/\s*\(.*\)$/, "");
}

const sum = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);

function excludedShares(list: RankedList): OffMapShare[] {
  const areas = list.excluded ?? [];
  const large = areas.filter((a) => a.sharePct >= OWN_CHIP_MIN_SHARE_PCT);
  const small = areas.filter((a) => a.sharePct < OWN_CHIP_MIN_SHARE_PCT);
  const shares: OffMapShare[] = large.map((area) => ({
    label: area.label,
    sharePct: area.sharePct,
    valueUsd: area.valueUsd,
    reason: "unlocated",
    ...(area.note === undefined ? {} : { note: area.note }),
  }));
  const smallShare = sum(small.map((a) => a.sharePct));
  if (smallShare >= GROUP_MIN_SHARE_PCT) {
    shares.push({
      label: "Autres postes sans pays précis",
      sharePct: smallShare,
      valueUsd: sum(small.map((a) => a.valueUsd)),
      reason: "small-areas",
    });
  }
  return shares;
}

/**
 * Ce que la carte montre pour un pays et un sens : uniquement ses 5 premiers
 * partenaires, tels que CE pays les déclare. Rien n'est déduit, rien n'est deviné :
 * ce qui n'a pas de lieu sur la carte part dans `offMap`, jamais dans `arrows`.
 */
export function buildFlowModel(
  profile: CountryProfile,
  flow: Flow,
  hasShape: (iso3: string) => boolean,
): FlowModel {
  const list =
    flow === "sells"
      ? profile.economy.exportPartners
      : profile.economy.importPartners;
  const country = { iso3: profile.iso3, name: profile.nameFr };
  if (isAbsent(list))
    return {
      country,
      flow,
      source: null,
      arrows: [],
      offMap: [],
      drawnSharePct: 0,
    };
  const arrows: TradeArrow[] = [];
  const offMap: OffMapShare[] = [];
  for (const item of list.items) {
    const isSelf = item.code === profile.iso3;
    if (!isSelf && hasShape(item.code)) {
      arrows.push({
        iso3: item.code,
        name: item.labelFr,
        sharePct: item.sharePct,
        valueUsd: item.valueUsd,
      });
    } else {
      offMap.push({
        label: item.labelFr,
        sharePct: item.sharePct,
        valueUsd: item.valueUsd,
        reason: isSelf ? "same-country" : "no-shape",
      });
    }
  }
  return {
    country,
    flow,
    source: {
      id: list.sourceId,
      name: sourceShortName(list.sourceId),
      refYear: list.refYear,
      confidence: list.confidence,
      retrievedAt: list.retrievedAt,
    },
    arrows,
    offMap: [...excludedShares(list), ...offMap],
    drawnSharePct: sum(arrows.map((a) => a.sharePct)),
  };
}

type FlowSelection = {
  selected: string | null;
  profile: CountryProfile | null;
  flow: Flow;
};

/**
 * Le modèle du pays choisi, recalculé seulement quand la fiche, le pays ou le sens changent :
 * les couches qui le reçoivent peuvent comparer l'objet sans redessiner à chaque survol.
 * Une fiche qui n'est pas celle du pays choisi (chargement en cours) ne donne rien.
 */
export function createFlowModelSelector(
  hasShape: (iso3: string) => boolean,
): (selection: FlowSelection) => FlowModel | null {
  let last: { selection: FlowSelection; model: FlowModel | null } | undefined;
  return (selection) => {
    const { selected, profile, flow } = selection;
    if (
      last !== undefined &&
      last.selection.selected === selected &&
      last.selection.profile === profile &&
      last.selection.flow === flow
    ) {
      return last.model;
    }
    const model =
      profile !== null && profile.iso3 === selected
        ? buildFlowModel(profile, flow, hasShape)
        : null;
    last = { selection, model };
    return model;
  };
}
