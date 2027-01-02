// Test support: the real snapshots of the 10 MVP countries, ready to be tampered with.
import { readFileSync } from "node:fs";
import { loadNames, loadRaw } from "./io.ts";
import { editorialNotes, type RawCountry } from "./shared.ts";

/** Day the fiches are built "as of" in these tests. */
export const ASOF = "2027-01-02";
export const names = loadNames(".");
export const notes = editorialNotes.parse(
  JSON.parse(readFileSync("data/editorial-notes.json", "utf8")),
);
export const raw = (iso3: string): RawCountry =>
  loadRaw(".", iso3, names, notes);
export const clone = <T>(v: T): T => structuredClone(v);
