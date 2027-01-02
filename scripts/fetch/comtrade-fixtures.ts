// Test support: the recorded Comtrade responses and the committed reference tables.
import { readFile } from "node:fs/promises";
import { loadReferences } from "./comtrade.ts";
import {
  type ComtradeRow,
  parseResponse,
  type References,
} from "./comtrade-parse.ts";

export type Fixture = {
  queryUrl: string;
  retrievedAt: string;
  response: unknown;
};

export const loadFixture = async (name: string): Promise<Fixture> =>
  JSON.parse(
    await readFile(`scripts/fetch/fixtures/comtrade/${name}.json`, "utf8"),
  );

export const rowsOf = async (name: string): Promise<ComtradeRow[]> => {
  const f = await loadFixture(name);
  return parseResponse(f.response, f.queryUrl);
};

let refsCache: References | undefined;
export const refs = async (): Promise<References> => {
  refsCache ??= await loadReferences();
  return refsCache;
};
