import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { type FetchOptions, fetchTrade } from "./comtrade-fetch.ts";
import {
  refs,
  replayAnyReporter,
  replayBatches,
  rowsOf,
} from "./comtrade-fixtures.ts";
import {
  type ComtradeSnapshot,
  comtradeSnapshot,
} from "./comtrade-snapshot.ts";

const NOW = new Date("2027-01-02T10:00:00Z");

async function collect(countries: string[], o: FetchOptions) {
  const snapshots: ComtradeSnapshot[] = [];
  const { apiCalls } = await fetchTrade(countries, o, async (s) => {
    snapshots.push(s);
  });
  return { snapshots, apiCalls };
}

const committed = async (iso3: string): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(`data/raw/comtrade/${iso3}.json`, "utf8"));

describe("fetchTrade", () => {
  it("asks for the totals of every country at once, then falls back to the latest year with data", async () => {
    const { fetch, calls } = await replayBatches();
    const { snapshots, apiCalls } = await collect(["FRA", "USA"], {
      fetch,
      refs: await refs(),
      now: NOW,
    });
    const [totals2026, totals2025, products, ...partners] = calls.map(
      (u) => new URL(u).searchParams,
    );
    expect(totals2026?.get("period")).toBe("2026");
    expect(totals2026?.get("reporterCode")).toBe("251,842");
    expect(totals2025?.get("period")).toBe("2025");
    expect(products?.get("cmdCode")).toBe("AG2");
    expect(partners.map((p) => p.get("reporterCode"))).toEqual(["251", "842"]);
    expect(apiCalls).toBe(5);
    expect(snapshots.map((s) => s.iso3)).toEqual(["FRA", "USA"]);
    for (const s of snapshots) {
      expect(s.refYear).toBe(2025);
      expect(s.retrievedAt).toBe("2027-01-02");
      expect(comtradeSnapshot.parse(s)).toEqual(s);
    }
  });

  it("gives the same figures, and the same per-country query URLs, as the committed snapshots", async () => {
    const { fetch } = await replayBatches();
    const { snapshots } = await collect(["FRA", "USA"], {
      fetch,
      refs: await refs(),
      now: NOW,
    });
    for (const s of snapshots) {
      const { reporterNote, ...rest } = s;
      expect(rest).toEqual(await committed(s.iso3));
      expect(reporterNote).toBeTypeOf("string");
    }
  });

  it("keeps the reporter note, and leaves the key out when Comtrade has none", async () => {
    const { fetch } = await replayBatches();
    const real = await refs();
    const noNote = {
      ...real,
      reporters: { ...real.reporters, USA: { code: 842, name: "USA" } },
    };
    const { snapshots } = await collect(["FRA", "USA"], {
      fetch,
      refs: noNote,
      now: NOW,
    });
    const [fra, usa] = snapshots;
    expect(fra?.reporterNote).toBe("France, Monaco");
    expect(usa).not.toHaveProperty("reporterNote");
  });

  it("fetches 10 countries in at most 20 calls", async () => {
    const { fetch, calls } = await replayAnyReporter();
    const countries = [
      "FRA",
      "CHE",
      "USA",
      "BRA",
      "CHN",
      "IND",
      "JPN",
      "SAU",
      "ZAF",
      "MAR",
    ];
    const { snapshots, apiCalls } = await collect(countries, {
      fetch,
      refs: await refs(),
      now: NOW,
    });
    expect(snapshots.map((s) => s.iso3).sort()).toEqual([...countries].sort());
    expect(apiCalls).toBeLessThanOrEqual(20);
    expect(calls).toHaveLength(apiCalls);
  });

  it("hands each snapshot over as soon as it is complete", async () => {
    const { fetch, calls } = await replayAnyReporter();
    const seenAt: number[] = [];
    await fetchTrade(
      ["FRA", "CHE", "USA"],
      { fetch, refs: await refs(), now: NOW },
      async () => {
        seenAt.push(calls.length);
      },
    );
    // 2 totals calls, products of FRA+CHE, partners of FRA: first snapshot after 4 calls.
    expect(seenAt).toEqual([4, 5, 7]);
  });

  it("tries one totals call per year, for all the countries, down to the year with data", async () => {
    const { fetch, calls } = await replayAnyReporter();
    await collect(["FRA", "USA"], {
      fetch,
      refs: await refs(),
      now: new Date("2028-06-01T00:00:00Z"),
    });
    const totals = calls.slice(0, 3).map((u) => new URL(u).searchParams);
    expect(totals.map((q) => q.get("period"))).toEqual([
      "2027",
      "2026",
      "2025",
    ]);
    expect(totals.map((q) => q.get("reporterCode"))).toEqual([
      "251,842",
      "251,842",
      "251,842",
    ]);
  });

  it("fails, naming every country, when the latest data is older than year - 3", async () => {
    const { fetch, calls } = await replayAnyReporter();
    await expect(
      collect(["FRA", "USA"], {
        fetch,
        refs: await refs(),
        now: new Date("2029-06-01T00:00:00Z"),
      }),
    ).rejects.toThrow(/No Comtrade data for FRA, USA between 2026 and 2028/);
    expect(calls.some((u) => u.includes("period=2025"))).toBe(false);
  });

  it("says which country to move to withheld when its figures do not add up", async () => {
    const { fetch } = await replayBatches();
    const inflated: typeof fetch = async (url) => {
      const res = await fetch(url);
      const q = new URL(url).searchParams;
      if (q.get("reporterCode") !== "842" || q.has("partnerCode")) return res;
      const body = (await res.json()) as {
        data: { partnerCode: number; primaryValue: number }[];
      };
      for (const r of body.data) if (r.partnerCode !== 0) r.primaryValue *= 10;
      return Response.json(body);
    };
    await expect(
      collect(["FRA", "USA"], {
        fetch: inflated,
        refs: await refs(),
        now: NOW,
      }),
    ).rejects.toThrow(
      /USA : .*above the total.*withheld.*data\/countries\.json/s,
    );
  });

  it("refuses a country without reporter code before any call", async () => {
    const { fetch, calls } = await replayAnyReporter();
    await expect(
      collect(["FRA", "XXX"], { fetch, refs: await refs(), now: NOW }),
    ).rejects.toThrow(/XXX : pas de déclarant Comtrade/);
    expect(calls).toHaveLength(0);
  });

  it("splits a cut products answer, country by country", async () => {
    const { fetch, calls } = await replayAnyReporter();
    const oneCountry = (await rowsOf("batch-2025-fra-usa-products")).filter(
      (r) => r.reporterCode === 251,
    ).length;
    const { snapshots } = await collect(["FRA", "USA"], {
      fetch,
      refs: await refs(),
      now: NOW,
      rowLimit: 2 * oneCountry, // two countries fill an answer, one does not
    });
    expect(snapshots).toHaveLength(2);
    const products = calls.filter((u) => u.includes("cmdCode=AG2"));
    expect(
      products.map((u) => new URL(u).searchParams.get("reporterCode")),
    ).toEqual(["251,842", "251", "842"]);
  });
});
