import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { buildFlowModel } from "../flows/model.ts";
import { countryProfile } from "../schema/profile.ts";
import { createFlowsLegend, type FlowsLegend } from "./flows-legend.ts";

const model = (iso3: string, flow: "sells" | "buys" = "sells") =>
  buildFlowModel(
    countryProfile.parse(
      JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
    ),
    flow,
    () => true,
  );
const text = (node: Element) =>
  (node.textContent ?? "").replace(/\s+/g, " ").replace(/\u00a0/g, " ");

let legend: FlowsLegend;
beforeEach(() => {
  legend = createFlowsLegend();
  document.body.replaceChildren(legend.element);
});

describe("légende des flèches", () => {
  it("est masquée sans flèches", () => {
    legend.update(null);
    expect(legend.element.hidden).toBe(true);
  });

  it("dit que c'est le pays qui déclare, avec la source et l'année", () => {
    legend.update(model("FRA"));
    expect(legend.element.hidden).toBe(false);
    expect(text(legend.element)).toContain(
      "Chiffres déclarés par le pays choisi (France) à UN Comtrade, année 2025",
    );
  });

  it("donne la part couverte par les flèches, somme des parts affichées", () => {
    legend.update(model("FRA"));
    expect(text(legend.element)).toContain(
      "Ces 5 flèches couvrent 44,4 % de ses ventes de produits à l'étranger. Le reste n'est pas dessiné.",
    );
    legend.update(model("SAU"));
    expect(text(legend.element)).toContain(
      "16,3 % de ses ventes de produits à l'étranger",
    );
  });

  it("explique l'épaisseur avec deux repères à la bonne taille", () => {
    legend.update(model("FRA"));
    expect(text(legend.element)).toContain(
      "Plus le trait est épais, plus la part est grande",
    );
    const samples = [
      ...legend.element.querySelectorAll<HTMLElement>("[data-sample]"),
    ];
    expect(samples.map((s) => s.getAttribute("data-sample"))).toEqual([
      "5",
      "25",
    ]);
    const heights = samples.map((s) => Number.parseFloat(s.style.height));
    expect(heights[0]).toBeLessThan(heights[1] ?? 0);
  });

  it("distingue ventes (trait plein) et achats (trait pointillé) par le libellé et le motif", () => {
    legend.update(model("FRA"));
    expect(legend.element.getAttribute("data-flow")).toBe("sells");
    expect(text(legend.element)).toContain("Ventes");
    legend.update(model("FRA", "buys"));
    expect(legend.element.getAttribute("data-flow")).toBe("buys");
    expect(text(legend.element)).toContain("Achats");
  });
});
