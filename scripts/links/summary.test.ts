// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { LinkResult } from "./check-url.ts";
import { summarize } from "./summary.ts";

const r = (status: LinkResult["status"]): LinkResult => ({
  url: "https://a/",
  status,
  detail: "",
  files: [],
});

describe("summarize", () => {
  it("compte les liens testés, les avertissements et les erreurs", () => {
    expect(
      summarize([r("ok"), r("ok"), r("warn"), r("fail")], { scope: "complet" }),
    ).toBe(
      "check-links (complet) : 4 lien(s), 2 ok, 1 avertissement(s), 1 erreur(s)",
    );
  });

  it("dit combien de liens inchangés ont été laissés de côté", () => {
    expect(
      summarize([r("ok")], { scope: "depuis origin/main", unchanged: 86 }),
    ).toBe(
      "check-links (depuis origin/main) : 1 lien(s), 1 ok, 0 avertissement(s), 0 erreur(s) ; 86 lien(s) inchangé(s) non testé(s)",
    );
  });
});
