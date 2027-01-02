// Test support: the real snapshots of the 10 MVP countries, ready to be tampered with.
import { readFileSync } from "node:fs";
import { type Absent, isAbsent } from "../../src/schema/profile.ts";
import { loadNames, loadRaw } from "./io.ts";
import { editorialNotes, type RawCountry } from "./shared.ts";

/** Day the fiches are built "as of" in these tests. */
export const ASOF = "2027-01-02";
export const names = loadNames(".");
const notes = editorialNotes.parse(
  JSON.parse(readFileSync("data/editorial-notes.json", "utf8")),
);
export const raw = (iso3: string): RawCountry =>
  loadRaw(".", iso3, names, notes);
export const clone = <T>(v: T): T => structuredClone(v);

/** A fact that the test expects to be published: fails loudly when it is absent. */
export function present<T extends object>(fact: T | Absent): T {
  if (isAbsent(fact)) throw new Error(`fait absent : ${fact.reason}`);
  return fact;
}
