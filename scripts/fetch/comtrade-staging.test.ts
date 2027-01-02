import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fetchTrade } from "./comtrade-fetch.ts";
import { refs, replayAnyReporter } from "./comtrade-fixtures.ts";
import type { ComtradeSnapshot } from "./comtrade-snapshot.ts";
import {
  loadStaged,
  publishStaged,
  stageSnapshot,
} from "./comtrade-staging.ts";

const NOW = new Date("2027-01-02T10:00:00Z");

async function frenchSnapshot(): Promise<ComtradeSnapshot> {
  const { fetch } = await replayAnyReporter();
  let snapshot: ComtradeSnapshot | undefined;
  await fetchTrade(
    ["FRA"],
    { fetch, refs: await refs(), now: NOW },
    async (s) => {
      snapshot = s;
    },
  );
  if (snapshot === undefined) throw new Error("no snapshot");
  return snapshot;
}

describe("staging", () => {
  it("reuses a recent snapshot that still matches the reporter list", async () => {
    const dir = await mkdtemp(join(tmpdir(), "staging-"));
    await stageSnapshot(dir, await frenchSnapshot());
    const { reporters } = await refs();
    expect((await loadStaged(dir, "FRA", reporters, NOW))?.iso3).toBe("FRA");
    expect(
      await loadStaged(dir, "FRA", reporters, new Date("2027-01-09T00:00:00Z")),
    ).toBeDefined();
    expect(
      await loadStaged(dir, "FRA", reporters, new Date("2027-01-10T00:00:00Z")),
    ).toBeUndefined();
    expect(await loadStaged(dir, "CHE", reporters, NOW)).toBeUndefined();
  });

  it("does not reuse it when the reporter or its note changed since, nor a damaged file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "staging-"));
    await stageSnapshot(dir, await frenchSnapshot());
    const { reporters } = await refs();
    const renoted = {
      ...reporters,
      FRA: { code: 251, name: "France", note: "France, Monaco, autre" },
    };
    expect(await loadStaged(dir, "FRA", renoted, NOW)).toBeUndefined();
    const recoded = {
      ...reporters,
      FRA: { code: 250, name: "France", note: "France, Monaco" },
    };
    expect(await loadStaged(dir, "FRA", recoded, NOW)).toBeUndefined();
    await writeFile(join(dir, "FRA.json"), '{"sourceId":"comtrade"}\n');
    expect(await loadStaged(dir, "FRA", reporters, NOW)).toBeUndefined();
    await writeFile(join(dir, "FRA.json"), '{"sourceId":"comtra');
    expect(await loadStaged(dir, "FRA", reporters, NOW)).toBeUndefined();
  });

  it("publishes the staged files and empties the staging, or publishes nothing", async () => {
    const root = await mkdtemp(join(tmpdir(), "staging-"));
    const [staging, published] = [
      join(root, "staging"),
      join(root, "published"),
    ];
    const snapshot = await frenchSnapshot();
    await stageSnapshot(staging, snapshot);
    await mkdir(published);
    await writeFile(join(published, "FRA.json"), "previous\n");

    await expect(
      publishStaged(staging, published, ["FRA", "CHE"]),
    ).rejects.toThrow(/ENOENT/);
    expect(await readFile(join(published, "FRA.json"), "utf8")).toBe(
      "previous\n",
    );

    await publishStaged(staging, published, ["FRA"]);
    expect(
      JSON.parse(await readFile(join(published, "FRA.json"), "utf8")),
    ).toEqual(snapshot);
    expect(await readdir(staging)).toEqual([]);
    expect(await readdir(published)).toEqual(["FRA.json"]);
  });
});
