import type { z } from "zod";

type Issue = z.core.$ZodIssue;

/**
 * The messages of one schema issue, each with its path. A union (« a share group, or an absent
 * fact ») fails with one list of issues per branch: the branch with the fewest issues is the
 * closest to what was written, so its issues are the ones worth reading.
 */
export function issueMessages(
  issue: Issue,
  parentPath: PropertyKey[] = [],
): string[] {
  const path = [...parentPath, ...issue.path];
  if (issue.code === "invalid_union") {
    const closest = [...issue.errors].sort((a, b) => a.length - b.length)[0];
    if (closest !== undefined && closest.length > 0)
      return closest.flatMap((nested) => issueMessages(nested, path));
  }
  return [`${path.join(".") || "(racine)"} : ${issue.message}`];
}
