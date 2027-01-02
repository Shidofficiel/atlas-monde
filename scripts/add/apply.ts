// Makes a change to the registry and the snapshots all-or-nothing. The change is first applied
// to a throwaway copy of the build inputs and built there; only when the copy builds and
// validates is it applied for real. A country whose figures cannot be published (GDP sources
// 3 times apart, a note that no longer fits...) therefore never leaves the repo half-changed.
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { buildAll } from "../build-profiles.ts";
import { validateAll } from "../validate.ts";

/** Everything the build reads: the data (without the staging of an unfinished fetch) and the map. */
function copyInputs(root: string): string {
  const copy = mkdtempSync(join(tmpdir(), "atlas-add-"));
  cpSync(join(root, "data"), join(copy, "data"), {
    recursive: true,
    filter: (path) => !path.includes(`${sep}.staging`),
  });
  cpSync(join(root, "public/geo"), join(copy, "public/geo"), {
    recursive: true,
  });
  return copy;
}

const buildAndValidate = (root: string): string[] => {
  const errors = buildAll(root);
  return errors.length > 0 ? errors : validateAll(root);
};

/**
 * Runs `change` on a copy of `root` and builds it; on success runs it on `root` and rebuilds.
 * Returns the errors of the copy (then `root` is untouched) or of the final build (none expected).
 */
export function applyChange(
  root: string,
  change: (root: string) => void,
): string[] {
  const copy = copyInputs(root);
  try {
    change(copy);
    const errors = buildAndValidate(copy);
    if (errors.length > 0) return errors;
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
  change(root);
  return buildAndValidate(root);
}
