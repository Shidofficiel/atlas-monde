// Gathers what the decision needs from the public APIs: 13 calls for the whole world
// (8 Comtrade years, then GDP, population and 3 sector shares at the World Bank), spaced out.
import type { FetchFn } from "../fetch/common.ts";
import { comtradeApi } from "../fetch/comtrade-query.ts";
import type { Reporters } from "../fetch/comtrade-reporters.ts";
import type { VdemRowReference } from "../reference.ts";
import type { Evidence } from "./decide.ts";
import { GDP_INDICATOR, POPULATION_INDICATOR } from "./reasons.ts";
import { latestTradeYears } from "./trade.ts";
import { commonSectorYears, latestValueYears } from "./worldbank.ts";

/** Economy and trade facts may be at most this many years old (the validator's window). */
const MAX_AGE_YEARS = 3;
/** How far back we look to say "last figures in 2021" for a country that stopped reporting. */
const LOOKBACK_YEARS = 8;
const COMTRADE_DELAY_MS = 5000;
const COMTRADE_RETRY_MS = 60000;
const WORLD_BANK_DELAY_MS = 1000;

export type GatherOptions = {
  fetch: FetchFn;
  sleep?: (ms: number) => Promise<void>;
  now: Date;
  reporters: Reporters;
  vdem: VdemRowReference;
};

const pause = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));

/** A fetch that waits between two calls, and counts them. */
function paced(o: GatherOptions, delayMs: number) {
  const sleep = o.sleep ?? pause;
  let calls = 0;
  const fetch: FetchFn = async (url) => {
    if (calls++ > 0) await sleep(delayMs);
    return o.fetch(url);
  };
  return {
    fetch,
    get calls() {
      return calls;
    },
  };
}

export async function gatherEvidence(
  o: GatherOptions,
): Promise<{ evidence: Evidence; apiCalls: number }> {
  const year = o.now.getUTCFullYear();
  const tradeSearch = { from: year - LOOKBACK_YEARS, to: year - 1 };
  const trade = comtradeApi({
    fetch: o.fetch,
    ...(o.sleep ? { sleep: o.sleep } : {}),
    delayMs: COMTRADE_DELAY_MS,
    retryDelayMs: COMTRADE_RETRY_MS,
  });
  const tradeLastYear = await latestTradeYears(trade, o.reporters, tradeSearch);

  const worldBank = paced(o, WORLD_BANK_DELAY_MS);
  const range = { from: year - LOOKBACK_YEARS, to: year };
  const gdpYear = await latestValueYears(worldBank.fetch, GDP_INDICATOR, range);
  const populationYear = await latestValueYears(
    worldBank.fetch,
    POPULATION_INDICATOR,
    range,
  );
  const sectorsYear = await commonSectorYears(worldBank.fetch, range);

  const { source, countries } = o.vdem;
  return {
    apiCalls: trade.calls + worldBank.calls,
    evidence: {
      checkedAt: o.now.toISOString().slice(0, 10),
      oldestYear: year - MAX_AGE_YEARS,
      tradeSearch,
      reporters: o.reporters,
      tradeLastYear,
      gdpYear,
      populationYear,
      sectorsYear,
      vdem: {
        iso3s: new Set(Object.keys(countries)),
        year: source.year,
        url: source.url,
      },
    },
  };
}
