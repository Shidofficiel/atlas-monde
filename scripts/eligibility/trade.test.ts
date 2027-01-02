import { describe, expect, it } from "vitest";
import { comtradeApi } from "../fetch/comtrade-query.ts";
import { replayPublicApis } from "./fixtures.ts";
import { latestTradeYears } from "./trade.ts";

const reporters = {
  FRA: { code: 251, name: "France" },
  RUS: { code: 643, name: "Russian Federation" },
  VNM: { code: 704, name: "Viet Nam" },
  CAN: { code: 124, name: "Canada" },
  CUB: { code: 192, name: "Cuba" },
};

describe("latestTradeYears", () => {
  it("trouve la dernière année avec exports et imports de chaque déclarant", async () => {
    const { fetch, calls } = replayPublicApis();
    const years = await latestTradeYears(comtradeApi({ fetch }), reporters, {
      from: 2019,
      to: 2026,
    });
    expect(Object.fromEntries(years)).toEqual({
      FRA: 2025,
      CAN: 2025,
      VNM: 2023,
      RUS: 2021,
      CUB: 2022,
    });
    // One call per year, for every reporter at once.
    expect(calls).toHaveLength(8);
    expect(calls[0]).toContain("period=2026");
    expect(calls[0]).not.toContain("reporterCode");
  });

  it("ignore un déclarant qui n'a qu'un seul des deux sens", async () => {
    const { fetch } = replayPublicApis();
    const oneWay: typeof fetch = async (url) => {
      const res = await fetch(url);
      const body = (await res.json()) as {
        count: number;
        data: { reporterCode: number; flowCode: string }[];
      };
      const data = body.data.filter(
        (r) => !(r.reporterCode === 251 && r.flowCode === "M"),
      );
      return Response.json({ count: data.length, data });
    };
    const years = await latestTradeYears(
      comtradeApi({ fetch: oneWay }),
      { FRA: reporters.FRA },
      { from: 2019, to: 2026 },
    );
    expect(years.has("FRA")).toBe(false);
  });
});
