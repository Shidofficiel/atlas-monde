import { describe, expect, it } from "vitest";
import { replayPublicApis } from "./eligibility/fixtures.ts";
import { evaluate, serialize } from "./eligibility.ts";

const NOW = new Date("2027-01-02T10:00:00Z");

async function run() {
  const replay = replayPublicApis();
  const sleeps: number[] = [];
  const result = await evaluate(".", {
    fetch: replay.fetch,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    now: NOW,
  });
  return { ...result, replay, sleeps };
}

describe("evaluate (les vraies réponses enregistrées le 2027-01-02)", () => {
  it("classe chaque pays de la carte, avec les raisons attendues", async () => {
    const { file } = await run();
    const { eligible, withheld } = file;
    expect(eligible).toEqual(["CAN", "CHE", "DEU", "FRA", "USA"]);
    expect(withheld.RUS).toMatchObject({
      reason: "trade-not-reported",
      yearChecked: 2024,
      checkedAt: "2027-01-02",
    });
    expect(withheld.RUS?.sentence).toContain("après 2021");
    expect(withheld.VNM?.reason).toBe("trade-too-old");
    expect(withheld.TWN?.reason).toBe("no-worldbank");
    expect(withheld.CUB?.reason).toBe("no-worldbank");
    expect(file.oldestYear).toBe(2024);
    // Everything else of the map is not in the recorded answers: withheld, never silently eligible.
    expect(Object.keys(withheld).length + eligible.length).toBe(240);
  });

  it("marque le Canada partiel : parts des secteurs de 2022", async () => {
    const { file } = await run();
    expect(file.partial).toEqual({
      CAN: { reason: "sectors-too-old", lastYear: 2022 },
    });
  });

  it("13 appels pour le monde entier, espacés", async () => {
    const { apiCalls, replay, sleeps } = await run();
    expect(apiCalls).toBe(13);
    expect(replay.calls).toHaveLength(13);
    // 7 pauses of 5 s between 8 Comtrade calls, 4 of 1 s between 5 World Bank calls.
    expect(sleeps.filter((ms) => ms === 5000)).toHaveLength(7);
    expect(sleeps.filter((ms) => ms === 1000)).toHaveLength(4);
  });

  it("les mêmes réponses donnent les mêmes octets", async () => {
    const [first, second] = [await run(), await run()];
    expect(serialize(first.file)).toBe(serialize(second.file));
  });
});
