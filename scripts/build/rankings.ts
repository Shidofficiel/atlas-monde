// The four Comtrade rankings of one profile: top products and top partners, for exports and
// imports. A ranking is never more reliable than its source alone.
import {
  type Absent,
  type ExcludedArea,
  isAbsent,
  type Measure,
  type RankedList,
} from "../../src/schema/profile.ts";
import type { ComtradeSnapshot } from "../fetch/comtrade-snapshot.ts";
import { comtradePageUrl, type RawCountry, round2 } from "./shared.ts";

type FlowCode = "X" | "M";
type FlowSnapshot = ComtradeSnapshot["exports"];

/** "moyenne" (one source), or "faible" when the total of the same flow diverges. */
const confidenceOf = (total: Measure): RankedList["confidence"] =>
  total.confidence === "faible" ? "faible" : "moyenne";

/** Fields every ranking shares. */
const commonFields = (ct: ComtradeSnapshot) =>
  ({
    kind: "ranked",
    sourceId: "comtrade",
    refYear: ct.refYear,
    retrievedAt: ct.retrievedAt,
  }) as const;

function topProducts(
  ct: ComtradeSnapshot,
  flow: FlowCode,
  snapshot: FlowSnapshot,
  total: Measure,
): RankedList {
  return {
    ...commonFields(ct),
    queryUrl: snapshot.topProducts.queryUrl,
    humanUrl: comtradePageUrl(ct.reporterCode, ct.refYear, flow, "AG2", "0"),
    confidence: confidenceOf(total),
    items: snapshot.topProducts.items.map((item) => ({ ...item })),
  };
}

/** Areas that are not countries (World nes, bunkers...), with the share they represent. */
function excludedAreas(
  raw: RawCountry,
  snapshot: FlowSnapshot,
): ExcludedArea[] {
  return snapshot.topPartners.excluded.map((area) => {
    const note = raw.notes.excludedAreas[String(area.code)];
    return {
      code: area.code,
      label: area.label,
      valueUsd: area.valueUsd,
      sharePct: round2((area.valueUsd * 100) / snapshot.totalUsd),
      ...(note === undefined ? {} : { note }),
    };
  });
}

function topPartners(
  raw: RawCountry,
  flow: FlowCode,
  snapshot: FlowSnapshot,
  total: Measure,
): RankedList {
  const ct = raw.comtrade;
  const excluded = excludedAreas(raw, snapshot);
  return {
    ...commonFields(ct),
    queryUrl: snapshot.topPartners.queryUrl,
    humanUrl: comtradePageUrl(
      ct.reporterCode,
      ct.refYear,
      flow,
      "TOTAL",
      "all",
    ),
    confidence: confidenceOf(total),
    // Partners carry ISO3 only: the French name comes from Natural Earth; without one the
    // ISO3 code is shown as is rather than an invented name.
    items: snapshot.topPartners.items.map((item) => ({
      code: item.code,
      labelFr: raw.names[item.code] ?? item.code,
      valueUsd: item.valueUsd,
      sharePct: item.sharePct,
    })),
    ...(excluded.length > 0 ? { excluded } : {}),
  };
}

/** The products and the partners of one flow: both wait for the same total to be published. */
function flowRankings(
  raw: RawCountry,
  flow: FlowCode,
  total: Measure | Absent,
): { products: RankedList | Absent; partners: RankedList | Absent } {
  if (isAbsent(total)) return { products: total, partners: total };
  const snapshot = flow === "X" ? raw.comtrade.exports : raw.comtrade.imports;
  return {
    products: topProducts(raw.comtrade, flow, snapshot, total),
    partners: topPartners(raw, flow, snapshot, total),
  };
}

/**
 * Rankings are read from the same Comtrade answer as the total of their flow: when that total
 * is withheld, the rankings are too (their shares are shares of it).
 */
export function buildRankings(
  raw: RawCountry,
  measures: {
    exportsGoods: Measure | Absent;
    importsGoods: Measure | Absent;
  },
) {
  const exports = flowRankings(raw, "X", measures.exportsGoods);
  const imports = flowRankings(raw, "M", measures.importsGoods);
  return {
    topExports: exports.products,
    topImports: imports.products,
    exportPartners: exports.partners,
    importPartners: imports.partners,
  };
}
