// What the build measured but did not publish: a figure whose two sources contradict each other
// by more than 50 % and that no human has reviewed. The report is the reviewer's worklist.
import type { Withheld } from "./cross-check.ts";

/** One withheld figure, with both measured values and the sign-off that would publish it. */
type ReportEntry = {
  key: string;
  refYear: number;
  deltaPct: number;
  tolerancePct: number;
  primary: Withheld["primary"];
  secondary: Withheld["secondary"];
  /** The `acknowledged` entry to add to data/editorial-notes.json after reviewing the gap. */
  toAcknowledge: { refYear: number; deltaPct: number };
};

export type BuildReport = { withheld: ReportEntry[] };

/** Entries sorted by key, so the same inputs give the same bytes. */
export function buildReport(withheld: readonly Withheld[]): BuildReport {
  const entries = withheld.map(
    (w): ReportEntry => ({
      key: w.noteKey,
      refYear: w.refYear,
      deltaPct: w.deltaPct,
      tolerancePct: w.tolerancePct,
      primary: w.primary,
      secondary: w.secondary,
      toAcknowledge: { refYear: w.refYear, deltaPct: w.deltaPct },
    }),
  );
  return { withheld: entries.sort((a, b) => a.key.localeCompare(b.key)) };
}
