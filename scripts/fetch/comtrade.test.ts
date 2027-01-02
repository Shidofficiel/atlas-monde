import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { comtradeUrl, fetchCountryTrade, refreshComtrade } from "./comtrade.ts";
import { loadFixture, refs } from "./comtrade-fixtures.ts";
import { comtradeSnapshot } from "./comtrade-snapshot.ts";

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
    const f = await loadFixture(name);
    byUrl.set(f.queryUrl, f.response);
  }
  const empty = (await loadFixture("fra-2026-x-total")).response;
  const calls: string[] = [];
  return {
    calls,
    fetch: async (url) => {
      calls.push(url);
      return Response.json(byUrl.get(url) ?? empty);
    },
  };
}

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
      const f = await loadFixture(name);
      expect(f.queryUrl).toBe(
        comtradeUrl({ reporterCode: 251, year, flow, kind }),
      );
    }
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
    ).rejects.toThrow(/XXX : pas de déclarant Comtrade/);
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
    ).rejects.toThrow(/XXX : pas de déclarant Comtrade/);
    expect(await readFile(join(dir, "CHE.json"), "utf8")).toBe("previous\n");
  });
});
