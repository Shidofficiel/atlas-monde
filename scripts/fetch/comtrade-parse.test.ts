import { describe, expect, it } from "vitest";
import { refs, rowsOf } from "./comtrade-fixtures.ts";
import {
  type ComtradeRow,
  parsePartners,
  parseProducts,
  parseResponse,
  parseTotal,
  SELF_PARTNER_LABEL,
} from "./comtrade-parse.ts";

describe("parsers", () => {
  it("reads the total of a flow and returns null when the year has no data", async () => {
    const total = parseTotal(await rowsOf("fra-2025-x-total"), {
      reporterCode: 251,
      year: 2025,
      flow: "X",
    });
    expect(total).toBeGreaterThan(5e11);
    expect(
      parseTotal(await rowsOf("fra-2026-x-total"), {
        reporterCode: 251,
        year: 2026,
        flow: "X",
      }),
    ).toBeNull();
  });

  it("rejects a body without data (rate limit, server error)", () => {
    expect(() =>
      parseResponse(
        { statusCode: 429, message: "Rate limit is exceeded" },
        "u",
      ),
    ).toThrow(/Unexpected Comtrade response/);
  });

  it("returns the top 5 HS2 products with their French label and share", async () => {
    const { chapters } = await refs();
    const total = parseTotal(await rowsOf("fra-2025-x-total"), {
      reporterCode: 251,
      year: 2025,
      flow: "X",
    });
    expect(total).not.toBeNull();
    const top = parseProducts(
      await rowsOf("fra-2025-x-products"),
      total ?? 0,
      chapters,
      "X",
    );
    expect(top).toHaveLength(5);
    const values = top.map((p) => p.valueUsd);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    for (const p of top) {
      expect(p.labelFr).toBe(chapters[p.code]);
      expect(p.sharePct).toBeCloseTo((p.valueUsd / (total ?? 1)) * 100, 1);
    }
  });

  it("requires the HS2 chapters to add up to the total within 1 %", async () => {
    const { chapters } = await refs();
    const rows = await rowsOf("fra-2025-x-products");
    const sum = rows.reduce((a, r) => a + (r.primaryValue ?? 0), 0);
    expect(() => parseProducts(rows, sum * 1.005, chapters, "X")).not.toThrow();
    expect(() => parseProducts(rows, sum * 1.02, chapters, "X")).toThrow(
      /sum to/,
    );
  });

  it("returns the top 5 partner countries and lists the excluded areas", async () => {
    const r = await refs();
    const total = parseTotal(await rowsOf("fra-2025-x-total"), {
      reporterCode: 251,
      year: 2025,
      flow: "X",
    });
    const { items, excluded } = parsePartners(
      await rowsOf("fra-2025-x-partners"),
      total ?? 0,
      r,
      "X",
      "FRA",
    );
    expect(items).toHaveLength(5);
    for (const p of items) expect(p.code).toMatch(/^[A-Z]{3}$/);
    expect(items.map((p) => p.valueUsd)).toEqual(
      items.map((p) => p.valueUsd).sort((a, b) => b - a),
    );
    // Aggregates never reach the ranking; the fixture keeps the non-zero ones.
    expect(excluded.map((e) => e.code)).toEqual([490, 899, 577]);
    for (const e of excluded)
      expect(r.aggregates[String(e.code)]).toBe(e.label);
  });

  const row = (partnerCode: number, primaryValue: number): ComtradeRow => ({
    period: "2025",
    reporterCode: 156,
    flowCode: "M",
    partnerCode,
    cmdCode: "TOTAL",
    primaryValue,
  });

  it("excludes World, Areas nes, bunkers and free zones", async () => {
    const { items, excluded } = parsePartners(
      [
        row(0, 100),
        row(899, 10),
        row(837, 5),
        row(838, 4),
        row(276, 30),
        row(842, 20),
      ],
      100,
      await refs(),
      "M",
      "CHN",
    );
    expect(items.map((p) => p.code)).toEqual(["DEU", "USA"]);
    expect(excluded.map((e) => e.code)).toEqual([899, 837, 838]);
  });

  it("never ranks the reporter as its own partner", async () => {
    const { items, excluded } = parsePartners(
      [row(156, 25), row(410, 30), row(392, 20)],
      100,
      await refs(),
      "M",
      "CHN",
    );
    expect(items.map((p) => p.code)).toEqual(["KOR", "JPN"]);
    expect(excluded).toEqual([
      { code: 156, label: SELF_PARTNER_LABEL, valueUsd: 25 },
    ]);
  });

  it("rejects partners adding up to more than the total", async () => {
    const r = await refs();
    expect(() =>
      parsePartners([row(276, 80), row(842, 40)], 100, r, "M", "CHN"),
    ).toThrow(/above the total/);
  });

  it("rejects a partner counted twice and an unknown partner code", async () => {
    const r = await refs();
    // 250 and 251 are both France in Comtrade.
    expect(() =>
      parsePartners([row(250, 5), row(251, 5)], 100, r, "M", "CHN"),
    ).toThrow(/appears twice/);
    expect(() => parsePartners([row(99999, 5)], 100, r, "M", "CHN")).toThrow(
      /Unknown Comtrade partner code/,
    );
  });

  it("treats a null or zero total as no data", () => {
    const totalRow = (primaryValue: number | null): ComtradeRow => ({
      ...row(0, 0),
      primaryValue,
    });
    const t = { reporterCode: 156, year: 2025, flow: "M" } as const;
    expect(parseTotal([totalRow(null)], t)).toBeNull();
    expect(parseTotal([totalRow(0)], t)).toBeNull();
  });
});
