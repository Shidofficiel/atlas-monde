import { describe, expect, it } from "vitest";
import { loadFixture, rowsOf } from "./comtrade-fixtures.ts";
import {
  comtradeApi,
  comtradeUrl,
  type Query,
  singleQueryUrl,
} from "./comtrade-query.ts";

const FRA_X_TOTAL: Query = {
  reporterCodes: [251],
  year: 2025,
  flows: ["X"],
  kind: "total",
};

describe("comtradeUrl", () => {
  it("builds the exact preview query", () => {
    expect(comtradeUrl(FRA_X_TOTAL)).toBe(
      "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=251&period=2025&cmdCode=TOTAL&flowCode=X&partnerCode=0&partner2Code=0&customsCode=C00&motCode=0",
    );
    expect(
      comtradeUrl({ ...FRA_X_TOTAL, flows: ["M"], kind: "products" }),
    ).toContain("cmdCode=AG2&flowCode=M&partnerCode=0");
    expect(comtradeUrl({ ...FRA_X_TOTAL, kind: "partners" })).not.toContain(
      "partnerCode=0&",
    );
  });

  it("lists several reporters and flows with plain commas", () => {
    const url = comtradeUrl({
      ...FRA_X_TOTAL,
      reporterCodes: [251, 842],
      flows: ["X", "M"],
    });
    expect(url).toContain(
      "reporterCode=251,842&period=2025&cmdCode=TOTAL&flowCode=X,M&",
    );
  });

  it("matches the URL recorded with every fixture", async () => {
    const recorded: [string, Query][] = [
      ["fra-2026-x-total", { ...FRA_X_TOTAL, year: 2026 }],
      ["fra-2025-x-total", FRA_X_TOTAL],
      ["fra-2025-m-total", { ...FRA_X_TOTAL, flows: ["M"] }],
      ["fra-2025-x-products", { ...FRA_X_TOTAL, kind: "products" }],
      [
        "fra-2025-m-products",
        { ...FRA_X_TOTAL, flows: ["M"], kind: "products" },
      ],
      ["fra-2025-x-partners", { ...FRA_X_TOTAL, kind: "partners" }],
      [
        "fra-2025-m-partners",
        { ...FRA_X_TOTAL, flows: ["M"], kind: "partners" },
      ],
      [
        "batch-2025-fra-usa-totals",
        { ...FRA_X_TOTAL, reporterCodes: [251, 842], flows: ["X", "M"] },
      ],
      [
        "batch-2026-fra-usa-totals",
        {
          ...FRA_X_TOTAL,
          year: 2026,
          reporterCodes: [251, 842],
          flows: ["X", "M"],
        },
      ],
      [
        "batch-2025-fra-usa-products",
        {
          ...FRA_X_TOTAL,
          reporterCodes: [251, 842],
          flows: ["X", "M"],
          kind: "products",
        },
      ],
      [
        "batch-2025-fra-partners",
        { ...FRA_X_TOTAL, flows: ["X", "M"], kind: "partners" },
      ],
      [
        "batch-2025-usa-partners",
        {
          ...FRA_X_TOTAL,
          reporterCodes: [842],
          flows: ["X", "M"],
          kind: "partners",
        },
      ],
    ];
    for (const [name, query] of recorded) {
      expect((await loadFixture(name)).queryUrl, name).toBe(comtradeUrl(query));
    }
  });

  it("names the one-reporter, one-flow form of a query", () => {
    expect(
      singleQueryUrl({
        reporterCode: 251,
        year: 2025,
        flow: "X",
        kind: "total",
      }),
    ).toBe(comtradeUrl(FRA_X_TOTAL));
  });
});

describe("comtradeApi", () => {
  it("spaces out the calls, not the first one", async () => {
    const waits: number[] = [];
    const api = comtradeApi({
      fetch: async () => Response.json({ count: 0, data: [] }),
      delayMs: 5000,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    await api.rows(FRA_X_TOTAL);
    await api.rows({ ...FRA_X_TOTAL, year: 2024 });
    await api.rows({ ...FRA_X_TOTAL, year: 2023 });
    expect(waits).toEqual([5000, 5000]);
    expect(api.calls).toBe(3);
  });

  it("waits and retries after an HTTP 429, then gives up after 3 retries", async () => {
    const recorded = (await loadFixture("fra-2026-x-total")).response;
    let limited = 2;
    const waits: number[] = [];
    const api = comtradeApi({
      fetch: async () =>
        limited-- > 0
          ? new Response("", { status: 429 })
          : Response.json(recorded),
      retryDelayMs: 1234,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    await api.rows(FRA_X_TOTAL);
    expect(waits).toEqual([1234, 1234]);
    expect(api.calls).toBe(3);

    const stuck = comtradeApi({
      fetch: async () => new Response("", { status: 429 }),
      sleep: async () => {},
    });
    await expect(stuck.rows(FRA_X_TOTAL)).rejects.toThrow(/HTTP 429/);
    expect(stuck.calls).toBe(4);
  });

  it("throws on an HTTP error and on a rate-limit body", async () => {
    const down = comtradeApi({
      fetch: async () => new Response("", { status: 500 }),
    });
    await expect(down.rows(FRA_X_TOTAL)).rejects.toThrow(/HTTP 500/);
    const body = comtradeApi({
      fetch: async () =>
        Response.json({ statusCode: 429, message: "slow down" }),
    });
    await expect(body.rows(FRA_X_TOTAL)).rejects.toThrow(
      /Unexpected Comtrade response/,
    );
  });

  it("splits an answer cut at the row limit: by reporter, then by flow", async () => {
    // The recorded X+M answer for FRA and USA has 388 rows: with a limit of 388 it counts as cut.
    const both = await loadFixture("batch-2025-fra-usa-products");
    const asked: string[] = [];
    const api = comtradeApi({
      rowLimit: 388,
      fetch: async (url) => {
        asked.push(url);
        const q = new URL(url).searchParams;
        const flows = (q.get("flowCode") ?? "").split(",");
        const codes = (q.get("reporterCode") ?? "").split(",").map(Number);
        const data = (await rowsOf("batch-2025-fra-usa-products")).filter(
          (r) => flows.includes(r.flowCode) && codes.includes(r.reporterCode),
        );
        return Response.json({ count: data.length, data });
      },
    });
    const query: Query = {
      reporterCodes: [251, 842],
      year: 2025,
      flows: ["X", "M"],
      kind: "products",
    };
    const rows = await api.rows(query);
    expect(asked[0]).toBe(both.queryUrl);
    expect(
      asked.slice(1).map((u) => new URL(u).searchParams.get("reporterCode")),
    ).toEqual(["251", "842"]);
    expect(rows).toHaveLength(388);
  });

  it("splits down to one flow, and refuses a single-flow answer that is still cut", async () => {
    const fx = await rowsOf("fra-2025-x-partners");
    const asked: string[] = [];
    const api = comtradeApi({
      rowLimit: fx.length,
      fetch: async (url) => {
        asked.push(url);
        const flows = new URL(url).searchParams.get("flowCode") ?? "";
        const data = flows.includes(",") ? fx : fx.slice(0, fx.length - 1);
        return Response.json({ count: data.length, data });
      },
    });
    const rows = await api.rows({
      ...FRA_X_TOTAL,
      flows: ["X", "M"],
      kind: "partners",
    });
    expect(asked.map((u) => new URL(u).searchParams.get("flowCode"))).toEqual([
      "X,M",
      "X",
      "M",
    ]);
    expect(rows).toHaveLength(2 * (fx.length - 1));

    const cut = comtradeApi({
      rowLimit: fx.length,
      fetch: async () => Response.json({ count: fx.length, data: fx }),
    });
    await expect(
      cut.rows({ ...FRA_X_TOTAL, kind: "partners" }),
    ).rejects.toThrow(/cannot be split further/);
  });
});
