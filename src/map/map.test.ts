import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Country, parseCountries } from "../geo/countries.ts";
import { createMap, type MapController } from "./map.ts";

const countries: Country[] = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);

function setup(): {
  host: HTMLElement;
  onSelect: ReturnType<typeof vi.fn>;
  map: MapController;
} {
  document.body.innerHTML = '<div id="host"></div>';
  const host = document.querySelector<HTMLElement>("#host");
  if (!host) throw new Error("#host manquant");
  const onSelect = vi.fn();
  const map = createMap(host, countries, { onSelect });
  return { host, onSelect, map };
}

function pathOf(host: HTMLElement, iso3: string): SVGPathElement {
  const el = host.querySelector<SVGPathElement>(`path[data-iso3="${iso3}"]`);
  if (!el) throw new Error(`path ${iso3} manquant`);
  return el;
}

describe("createMap", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it("dessine un path focusable par pays", () => {
    const paths = ctx.host.querySelectorAll("path[data-iso3]");
    expect(paths.length).toBe(countries.length);
    for (const p of paths) {
      expect(p.getAttribute("tabindex")).toBe("0");
      expect(p.getAttribute("aria-label")?.trim()).not.toBe("");
    }
  });

  it("donne à la France l'aria-label « France »", () => {
    expect(pathOf(ctx.host, "FRA").getAttribute("aria-label")).toBe("France");
  });

  it("un clic sur FRA émet select('FRA') et met le pays en surbrillance", () => {
    const fra = pathOf(ctx.host, "FRA");
    fra.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(ctx.onSelect).toHaveBeenCalledWith("FRA");
    expect(fra.classList.contains("selected")).toBe(true);
    expect(fra.getAttribute("aria-pressed")).toBe("true");
  });

  it("Entrée sur un path focusé sélectionne le pays", () => {
    const fra = pathOf(ctx.host, "FRA");
    fra.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(ctx.onSelect).toHaveBeenCalledWith("FRA");
  });

  it("Échap désélectionne", () => {
    const fra = pathOf(ctx.host, "FRA");
    fra.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    fra.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(ctx.onSelect).toHaveBeenLastCalledWith(null);
    expect(fra.classList.contains("selected")).toBe(false);
    expect(ctx.map.selected()).toBeNull();
  });

  it("sélectionner un autre pays retire la surbrillance du premier", () => {
    const fra = pathOf(ctx.host, "FRA");
    const che = pathOf(ctx.host, "CHE");
    fra.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    che.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(fra.classList.contains("selected")).toBe(false);
    expect(che.classList.contains("selected")).toBe(true);
  });

  it("select() programmatique met à jour l'état", () => {
    ctx.map.select("BRA");
    expect(ctx.map.selected()).toBe("BRA");
    expect(pathOf(ctx.host, "BRA").classList.contains("selected")).toBe(true);
  });

  it("focusCountry donne le focus au path du pays", () => {
    ctx.map.focusCountry("FRA");
    expect(document.activeElement).toBe(pathOf(ctx.host, "FRA"));
  });

  it("le zoom applique une transformation au calque et se réinitialise", () => {
    const layer = ctx.host.querySelector("svg > g");
    expect(layer?.getAttribute("transform")).toBeNull();
    ctx.map.zoomBy(2);
    expect(layer?.getAttribute("transform")).toContain("scale(2)");
    ctx.map.resetZoom();
    expect(layer?.getAttribute("transform")).toBe("translate(0,0) scale(1)");
  });

  it("les boutons de zoom clavier zooment et dézooment", () => {
    const layer = ctx.host.querySelector("svg > g");
    const button = (label: string): HTMLButtonElement => {
      const el = ctx.host.querySelector<HTMLButtonElement>(
        `button[aria-label="${label}"]`,
      );
      if (!el) throw new Error(`bouton ${label} manquant`);
      return el;
    };
    button("Zoom avant").click();
    expect(layer?.getAttribute("transform")).toContain("scale(2)");
    button("Zoom arrière").click();
    expect(layer?.getAttribute("transform")).toContain("scale(1)");
  });
});
