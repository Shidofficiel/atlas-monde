// Test support: the recorded responses of the public APIs (scripts/eligibility/fixtures/).
import { readFileSync } from "node:fs";
import type { FetchFn } from "../fetch/common.ts";

const read = (name: string): unknown =>
  JSON.parse(readFileSync(`scripts/eligibility/fixtures/${name}.json`, "utf8"));

const totals = read("comtrade-totals") as {
  years: Record<string, { response: unknown }>;
};

/** Every call asked, in order. */
export type Replay = { fetch: FetchFn; calls: string[] };

/**
 * Answers like the real APIs did on 2027-01-02, for the few countries recorded: Comtrade totals
 * by year, and the World Bank GDP, population and sector shares from 2019 to 2027.
 */
export function replayPublicApis(): Replay {
  const calls: string[] = [];
  const sectors: Record<string, string> = {
    "NV.AGR.TOTL.ZS": "agri",
    "NV.IND.TOTL.ZS": "industry",
    "NV.SRV.TOTL.ZS": "services",
  };
  const answer = (url: string): unknown => {
    const { searchParams: q, pathname } = new URL(url);
    if (pathname.includes("comtradeapi") || url.includes("comtradeapi"))
      return totals.years[q.get("period") ?? ""]?.response;
    const indicator = pathname.split("/").at(-1) ?? "";
    if (indicator === "NY.GDP.MKTP.CD") return read("worldbank-gdp-2019-2027");
    if (indicator === "SP.POP.TOTL")
      return read("worldbank-population-2019-2027");
    const sector = sectors[indicator];
    return sector === undefined
      ? undefined
      : read(`worldbank-${sector}-2019-2027`);
  };
  return {
    calls,
    fetch: async (url) => {
      calls.push(url);
      const body = answer(url);
      return body === undefined
        ? new Response("", { status: 404 })
        : Response.json(body);
    },
  };
}
