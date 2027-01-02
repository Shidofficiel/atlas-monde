import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MVP_ISO3 } from "./common.ts";
import {
  type ComtradeRow,
  comtradeSnapshot,
  comtradeUrl,
  fetchCountryTrade,
  loadReferences,
  parsePartners,
  parseProducts,
  parseResponse,
  parseTotal,
  REPORTER_CODES,
  type References,
  refreshComtrade,
  SELF_PARTNER_LABEL,
} from "./comtrade.ts";

type Fixture = { queryUrl: string; retrievedAt: string; response: unknown };

const load = async (name: string): Promise<Fixture> =>
  JSON.parse(
    await readFile(`scripts/fetch/fixtures/comtrade/${name}.json`, "utf8"),
  );
const rowsOf = async (name: string): Promise<ComtradeRow[]> => {
  const f = await load(name);
  return parseResponse(f.response, f.queryUrl);
};

const FIXTURES = [
  "fra-2025-x-total",
  "fra-2025-m-total",
  "fra-2025-x-products",
  "fra-2025-m-products",
  "fra-2025-x-partners",
  "fra-2025-m-partners",
];

/** Replays the recorded FRA 2025 responses. Any other year gets the recorded empty answer. */
async function replay(): Promise<{
  fetch: (url: string) => Promise<Response>;
  calls: string[];
}> {
  const byUrl = new Map<string, unknown>();
  for (const name of FIXTURES) {
    const f = await load(name);
    byUrl.set(f.queryUrl, f.response);
  }
  const empty = (await load("fra-2026-x-total")).response;
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url) => {
      calls.push(url);
      return Response.json(byUrl.get(url) ?? empty);
    },
  };
}

let refsCache: References | undefined;
const refs = async (): Promise<References> => {
  refsCache ??= await loadReferences();
  return refsCache;
};

describe("reference data", () => {
  it("labels the 97 HS2 chapters in French", async () => {
    const { chapters } = await refs();
    const expected = Array.from({ length: 97 }, (_, i) =>
      String(i + 1).padStart(2, "0"),
    );
    expect(Object.keys(chapters).sort()).toEqual(expected);
    for (const label of Object.values(chapters)) {
      expect(label.trim().length).toBeGreaterThan(3);
    }
    expect(chapters["84"]).toMatch(/^Réacteurs nucléaires, chaudières/);
  });

  it("cites its sources", async () => {
    for (const file of ["hs2-fr", "m49-iso3"]) {
      const json = JSON.parse(
        await readFile(`data/ref/${file}.json`, "utf8"),
      ) as { source: { url: string; retrievedAt: string } };
      expect(json.source.url).toMatch(/^https:\/\//);
      expect(json.source.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("maps the reporter codes of the 10 MVP countries to their ISO3", async () => {
    const { countries } = await refs();
    expect(Object.keys(REPORTER_CODES).sort()).toEqual([...MVP_ISO3].sort());
    for (const [iso3, code] of Object.entries(REPORTER_CODES)) {
      expect(countries[String(code)]).toBe(iso3);
    }
  });

  it("keeps World, nes areas, bunkers and free zones out of the countries", async () => {
    const { countries, aggregates } = await refs();
    for (const code of ["0", "899", "837", "838", "839", "490", "568"]) {
      expect(aggregates[code]).toBeDefined();
      expect(countries[code]).toBeUndefined();
    }
    for (const iso3 of Object.values(countries)) {
      expect(iso3).toMatch(/^[A-Z]{3}$/);
    }
  });
});

describe("comtradeUrl", () => {
  it("builds the exact preview query", () => {
    expect(
      comtradeUrl({ reporterCode: 251, year: 2025, flow: "X", kind: "total" }),
    ).toBe(
      "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=251&period=2025&cmdCode=TOTAL&flowCode=X&partnerCode=0&partner2Code=0&customsCode=C00&motCode=0",
    );
    expect(
      comtradeUrl({
        reporterCode: 251,
        year: 2025,
        flow: "M",
        kind: "products",
      }),
    ).toContain("cmdCode=AG2&flowCode=M&partnerCode=0");
    expect(
      comtradeUrl({
        reporterCode: 251,
        year: 2025,
        flow: "M",
        kind: "partners",
      }),
    ).not.toContain("partnerCode=0&");
  });

  it("matches the URL recorded with each fixture", async () => {
    const expected: Record<
      string,
      [number, "X" | "M", "total" | "products" | "partners"]
    > = {
      "fra-2026-x-total": [2026, "X", "total"],
      "fra-2025-x-total": [2025, "X", "total"],
      "fra-2025-m-total": [2025, "M", "total"],
      "fra-2025-x-products": [2025, "X", "products"],
      "fra-2025-m-products": [2025, "M", "products"],
      "fra-2025-x-partners": [2025, "X", "partners"],
      "fra-2025-m-partners": [2025, "M", "partners"],
    };
    for (const [name, [year, flow, kind]] of Object.entries(expected)) {
      const f = await load(name);
      expect(f.queryUrl).toBe(
        comtradeUrl({ reporterCode: 251, year, flow, kind }),
      );
    }
  });
});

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

describe("fetchCountryTrade", () => {
  const NOW = new Date("2027-01-02T10:00:00Z");

  it("falls back to the latest year with data and records the exact queries", async () => {
    const { fetch, calls } = await replay();
    const snap = await fetchCountryTrade("FRA", {
      fetch,
      refs: await refs(),
      now: NOW,
    });
    expect(calls[0]).toBe(
      comtradeUrl({ reporterCode: 251, year: 2026, flow: "X", kind: "total" }),
    );
    expect(snap.refYear).toBe(2025);
    expect(snap.retrievedAt).toBe("2027-01-02");
    expect(snap.exports.totalQueryUrl).toBe(
      comtradeUrl({ reporterCode: 251, year: 2025, flow: "X", kind: "total" }),
    );
    expect(snap.imports.topPartners.queryUrl).toBe(
      comtradeUrl({
        reporterCode: 251,
        year: 2025,
        flow: "M",
        kind: "partners",
      }),
    );
    expect(snap.exports.topProducts.items).toHaveLength(5);
    expect(snap.imports.topPartners.items).toHaveLength(5);
    expect(comtradeSnapshot.parse(snap)).toEqual(snap);
  });

  it("accepts data from year - 3", async () => {
    const { fetch } = await replay();
    const snap = await fetchCountryTrade("FRA", {
      fetch,
      refs: await refs(),
      now: new Date("2028-06-01T00:00:00Z"), // tries 2027, 2026, 2025
    });
    expect(snap.refYear).toBe(2025);
  });

  it("fails when the latest data is older than year - 3", async () => {
    const { fetch, calls } = await replay();
    await expect(
      fetchCountryTrade("FRA", {
        fetch,
        refs: await refs(),
        now: new Date("2029-06-01T00:00:00Z"), // tries 2028, 2027, 2026 only
      }),
    ).rejects.toThrow(/No Comtrade data for FRA between 2026 and 2028/);
    expect(calls.some((u) => u.includes("period=2025"))).toBe(false);
  });

  it("throws on an HTTP error and on a rate-limit body", async () => {
    const opts = { refs: await refs(), now: NOW };
    await expect(
      fetchCountryTrade("FRA", {
        ...opts,
        fetch: async () => new Response("", { status: 500 }),
      }),
    ).rejects.toThrow(/HTTP 500/);
    await expect(
      fetchCountryTrade("FRA", {
        ...opts,
        fetch: async () =>
          Response.json({ statusCode: 429, message: "slow down" }),
      }),
    ).rejects.toThrow(/Unexpected Comtrade response/);
  });

  it("waits and retries after an HTTP 429, then gives up after 3 retries", async () => {
    const { fetch } = await replay();
    let limited = 2;
    const waits: number[] = [];
    const snap = await fetchCountryTrade("FRA", {
      fetch: async (url) =>
        limited-- > 0 ? new Response("", { status: 429 }) : fetch(url),
      refs: await refs(),
      now: NOW,
      retryDelayMs: 1234,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    expect(snap.refYear).toBe(2025);
    expect(waits).toEqual([1234, 1234]);
    await expect(
      fetchCountryTrade("FRA", {
        fetch: async () => new Response("", { status: 429 }),
        refs: await refs(),
        now: NOW,
        sleep: async () => {},
      }),
    ).rejects.toThrow(/HTTP 429/);
  });

  it("refuses a country without reporter code", async () => {
    const { fetch } = await replay();
    await expect(
      fetchCountryTrade("XXX", { fetch, refs: await refs(), now: NOW }),
    ).rejects.toThrow(/No Comtrade reporter code/);
  });
});

describe("refreshComtrade", () => {
  it("writes the snapshot, and keeps the previous one when a fetch fails", async () => {
    const dir = await mkdtemp(join(tmpdir(), "comtrade-"));
    const opts = { refs: await refs(), now: new Date("2027-01-02T00:00:00Z") };
    await refreshComtrade(
      ["FRA"],
      { ...opts, fetch: (await replay()).fetch },
      dir,
    );
    const written = await readFile(join(dir, "FRA.json"), "utf8");
    expect(comtradeSnapshot.parse(JSON.parse(written)).refYear).toBe(2025);

    await expect(
      refreshComtrade(
        ["FRA"],
        { ...opts, fetch: async () => new Response("", { status: 503 }) },
        dir,
      ),
    ).rejects.toThrow(/HTTP 503/);
    expect(await readFile(join(dir, "FRA.json"), "utf8")).toBe(written);
    expect(await readdir(dir)).toEqual(["FRA.json"]);

    // One failing country among several writes nothing at all.
    const { fetch } = await replay();
    await writeFile(join(dir, "CHE.json"), "previous\n");
    await expect(
      refreshComtrade(["FRA", "XXX"], { ...opts, fetch }, dir),
    ).rejects.toThrow(/No Comtrade reporter code/);
    expect(await readFile(join(dir, "CHE.json"), "utf8")).toBe("previous\n");
  });
});

describe("committed snapshots", () => {
  it("are valid and come from the recorded query URLs", async () => {
    const dir = "data/raw/comtrade";
    for (const file of (await readdir(dir)).filter((f) =>
      f.endsWith(".json"),
    )) {
      const snap = comtradeSnapshot.parse(
        JSON.parse(await readFile(join(dir, file), "utf8")),
      );
      expect(file).toBe(`${snap.iso3}.json`);
      expect(snap.exports.totalQueryUrl).toBe(
        comtradeUrl({
          reporterCode: snap.reporterCode,
          year: snap.refYear,
          flow: "X",
          kind: "total",
        }),
      );
    }
  });
});
