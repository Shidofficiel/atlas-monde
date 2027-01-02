import { describe, expect, it } from "vitest";
import { createFlowTooltip } from "./flow-tooltip.ts";

const description = {
  title: "Client : Italie",
  facts: [
    "7,9 % de ses ventes de produits à l'étranger",
    "Source : UN Comtrade, 2025",
  ],
  label: "",
};

describe("createFlowTooltip", () => {
  it("est caché au départ et invisible pour les lecteurs d'écran", () => {
    const tooltip = createFlowTooltip();
    expect(tooltip.element.hidden).toBe(true);
    expect(tooltip.element.getAttribute("aria-hidden")).toBe("true");
  });

  it("montre le titre puis chaque info sur sa ligne, près du point donné", () => {
    const tooltip = createFlowTooltip();
    tooltip.show(description, { x: 100, y: 200 });
    expect(tooltip.element.hidden).toBe(false);
    expect([...tooltip.element.children].map((c) => c.textContent)).toEqual([
      "Client : Italie",
      "7,9 % de ses ventes de produits à l'étranger",
      "Source : UN Comtrade, 2025",
    ]);
    expect(tooltip.element.style.left).toBe("114px");
    expect(tooltip.element.style.top).toBe("214px");
  });

  it("reste dans la fenêtre près d'un bord", () => {
    const tooltip = createFlowTooltip();
    tooltip.show(description, { x: -50, y: -50 });
    expect(tooltip.element.style.left).toBe("8px");
    expect(tooltip.element.style.top).toBe("8px");
  });

  it("se cache à la demande", () => {
    const tooltip = createFlowTooltip();
    tooltip.show(description, { x: 0, y: 0 });
    tooltip.hide();
    expect(tooltip.element.hidden).toBe(true);
  });
});
