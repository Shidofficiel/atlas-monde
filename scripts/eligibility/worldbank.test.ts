import { describe, expect, it } from "vitest";
import { replayPublicApis } from "./fixtures.ts";
import { commonSectorYears, latestValueYears } from "./worldbank.ts";

const RANGE = { from: 2019, to: 2027 };

describe("latestValueYears", () => {
  it("lit l'année de la dernière valeur de chaque pays, en un appel", async () => {
    const { fetch, calls } = replayPublicApis();
    const years = await latestValueYears(fetch, "NY.GDP.MKTP.CD", RANGE);
    expect(years.get("FRA")).toBe(2025);
    expect(years.get("CUB")).toBe(2020);
    expect(years.has("TWN")).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("country/all/indicator/NY.GDP.MKTP.CD");
    expect(calls[0]).toContain("date=2019:2027");
  });

  it("refuse une réponse en plusieurs pages (des pays manqueraient)", async () => {
    const paged = async () =>
      Response.json([{ page: 1, pages: 2, total: 500 }, []]);
    await expect(latestValueYears(paged, "SP.POP.TOTL", RANGE)).rejects.toThrow(
      /plusieurs pages/,
    );
  });

  it("refuse une erreur de l'API (HTTP 200 avec un message)", async () => {
    const error = async () =>
      Response.json([
        { message: [{ id: "120", key: "Invalid format", value: "oups" }] },
      ]);
    await expect(latestValueYears(error, "SP.POP.TOTL", RANGE)).rejects.toThrow(
      /Banque mondiale/,
    );
  });
});

describe("commonSectorYears", () => {
  it("donne la dernière année où les trois parts existent : CAN 2022, FRA 2025", async () => {
    const { fetch, calls } = replayPublicApis();
    const years = await commonSectorYears(fetch, RANGE);
    expect(years.get("CAN")).toBe(2022);
    expect(years.get("FRA")).toBe(2025);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toContain("date=2019:2027");
  });
});
