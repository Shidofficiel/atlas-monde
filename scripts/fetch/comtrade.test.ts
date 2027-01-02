import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseComtradeArgs,
  type RefreshPaths,
  refreshComtrade,
} from "./comtrade.ts";
import { refs, replayAnyReporter } from "./comtrade-fixtures.ts";

const NOW = new Date("2027-01-02T10:00:00Z");
const TEN = [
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

async function workspace(): Promise<RefreshPaths> {
  const root = await mkdtemp(join(tmpdir(), "comtrade-"));
  return {
    publishedDir: join(root, "comtrade"),
    stagingDir: join(root, ".staging", "comtrade"),
  };
}

const files = async (dir: string): Promise<string[]> =>
  readdir(dir).catch(() => []);

/** A fetch that answers like `inner` until `limit` partners calls were made, then fails like a dropped network. */
function crashAfter(
  inner: (u: string) => Promise<Response>,
  partnersCalls: number,
) {
  let seen = 0;
  return async (url: string): Promise<Response> => {
    if (
      !url.includes("cmdCode=AG2") &&
      !url.includes("partnerCode=0") &&
      ++seen > partnersCalls
    )
      throw new Error("connection reset");
    return inner(url);
  };
}

describe("refreshComtrade", () => {
  it("publishes every snapshot once all countries are done, and empties the staging", async () => {
    const paths = await workspace();
    const { fetch } = await replayAnyReporter();
    const summary = await refreshComtrade(
      TEN,
      { fetch, refs: await refs(), now: NOW },
      paths,
    );
    expect((await files(paths.publishedDir)).sort()).toEqual(
      TEN.map((c) => `${c}.json`).sort(),
    );
    expect(await files(paths.stagingDir)).toEqual([]);
    expect(summary).toMatchObject({ reused: 0, fetched: 10 });
    expect(summary.apiCalls).toBeLessThanOrEqual(20);
  });

  it("publishes nothing before the end, and after a crash --resume asks nothing for the finished countries", async () => {
    const paths = await workspace();
    const o = { refs: await refs(), now: NOW };
    const first = await replayAnyReporter();
    await expect(
      refreshComtrade(TEN, { ...o, fetch: crashAfter(first.fetch, 5) }, paths),
    ).rejects.toThrow(/connection reset/);
    expect(await files(paths.publishedDir)).toEqual([]);
    expect(await files(paths.stagingDir)).toHaveLength(5);

    const second = await replayAnyReporter();
    const summary = await refreshComtrade(
      TEN,
      { ...o, fetch: second.fetch },
      paths,
      { resume: true },
    );
    expect(summary).toMatchObject({ reused: 5, fetched: 5 });
    const staged = new Set(["FRA", "CHE", "USA", "BRA", "CHN"]); // first 5 in processing order
    const reporters = (await refs()).reporters;
    const again = new Set(
      second.calls.flatMap(
        (u) => new URL(u).searchParams.get("reporterCode")?.split(",") ?? [],
      ),
    );
    for (const iso3 of staged)
      expect(again.has(String(reporters[iso3]?.code))).toBe(false);
    expect((await files(paths.publishedDir)).sort()).toEqual(
      TEN.map((c) => `${c}.json`).sort(),
    );
  });

  it("without --resume, fetches everything again even when staged files exist", async () => {
    const paths = await workspace();
    const o = { refs: await refs(), now: NOW };
    const crashing = await replayAnyReporter();
    await expect(
      refreshComtrade(
        TEN,
        { ...o, fetch: crashAfter(crashing.fetch, 5) },
        paths,
      ),
    ).rejects.toThrow();
    const { fetch } = await replayAnyReporter();
    const summary = await refreshComtrade(TEN, { ...o, fetch }, paths);
    expect(summary).toMatchObject({ reused: 0, fetched: 10 });
  });

  it("fetches again a staged snapshot older than 7 days", async () => {
    const paths = await workspace();
    const o = { refs: await refs(), now: NOW };
    const { fetch } = await replayAnyReporter();
    await expect(
      refreshComtrade(
        ["FRA", "CHE"],
        { ...o, fetch: crashAfter(fetch, 1) },
        paths,
      ),
    ).rejects.toThrow();
    expect(await files(paths.stagingDir)).toEqual(["FRA.json"]);
    const later = new Date("2027-01-10T10:00:00Z"); // 8 days after the snapshot
    const summary = await refreshComtrade(
      ["FRA", "CHE"],
      { ...o, now: later, fetch },
      paths,
      { resume: true },
    );
    expect(summary).toMatchObject({ reused: 0, fetched: 2 });
  });

  it("keeps the published snapshots when the refresh fails", async () => {
    const paths = await workspace();
    await mkdir(paths.publishedDir, { recursive: true });
    await writeFile(join(paths.publishedDir, "FRA.json"), "previous\n");
    const { fetch } = await replayAnyReporter();
    await expect(
      refreshComtrade(
        ["FRA", "CHE"],
        { refs: await refs(), now: NOW, fetch: crashAfter(fetch, 1) },
        paths,
      ),
    ).rejects.toThrow(/connection reset/);
    expect(await readFile(join(paths.publishedDir, "FRA.json"), "utf8")).toBe(
      "previous\n",
    );
    await expect(
      refreshComtrade(
        ["FRA"],
        {
          refs: await refs(),
          now: NOW,
          fetch: async () => new Response("", { status: 503 }),
        },
        paths,
      ),
    ).rejects.toThrow(/HTTP 503/);
    expect(await readFile(join(paths.publishedDir, "FRA.json"), "utf8")).toBe(
      "previous\n",
    );
  });

  it("refreshes only the countries asked for", async () => {
    const paths = await workspace();
    const { fetch } = await replayAnyReporter();
    await mkdir(paths.publishedDir, { recursive: true });
    await writeFile(join(paths.publishedDir, "CHE.json"), "untouched\n");
    await refreshComtrade(
      ["FRA"],
      { fetch, refs: await refs(), now: NOW },
      paths,
    );
    expect((await files(paths.publishedDir)).sort()).toEqual([
      "CHE.json",
      "FRA.json",
    ]);
    expect(await readFile(join(paths.publishedDir, "CHE.json"), "utf8")).toBe(
      "untouched\n",
    );
  });
});

describe("parseComtradeArgs", () => {
  const published = ["FRA", "CHE", "USA"];

  it("takes every published country by default", () => {
    expect(parseComtradeArgs([], published)).toEqual({
      countries: published,
      resume: false,
    });
  });

  it("reads --only (both spellings) and --resume", () => {
    expect(
      parseComtradeArgs(["--only", "FRA,CHE", "--resume"], published),
    ).toEqual({
      countries: ["FRA", "CHE"],
      resume: true,
    });
    expect(parseComtradeArgs(["--only=USA,USA"], published).countries).toEqual([
      "USA",
    ]);
  });

  it("refuses an unknown option and a country without a fiche", () => {
    expect(() => parseComtradeArgs(["--force"], published)).toThrow(
      /Option inconnue : --force/,
    );
    expect(() => parseComtradeArgs(["--only", "DEU"], published)).toThrow(
      /DEU n'a pas de fiche/,
    );
    expect(() => parseComtradeArgs(["--only"], published)).toThrow(
      /n'a pas de fiche/,
    );
  });
});
