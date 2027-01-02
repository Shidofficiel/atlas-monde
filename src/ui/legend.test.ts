import { describe, expect, it } from "vitest";
import { createLegend } from "./legend.ts";

describe("createLegend", () => {
  it("montre les deux états, avec un texte et un motif chacun", () => {
    const legend = createLegend();
    expect(legend.getAttribute("aria-label")).toBe("Légende");
    const items = [...legend.querySelectorAll(".legend-item")];
    expect(items.map((item) => item.textContent)).toEqual([
      "Fiche disponible",
      "Pas de fiche",
    ]);
    const swatches = legend.querySelectorAll(".legend-swatch");
    expect(
      [...swatches].map((s) => s.getAttribute("data-has-profile")),
    ).toEqual(["true", "false"]);
    for (const swatch of swatches) {
      expect(swatch.getAttribute("aria-hidden")).toBe("true");
    }
  });
});
