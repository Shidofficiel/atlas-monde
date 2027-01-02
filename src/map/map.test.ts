import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Country, parseCountries } from "../geo/countries.ts";
import { withheldRussia } from "../testing.ts";
import { createMap, type MapController } from "./map.ts";

const countries: Country[] = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);

function setup(): {
  host: HTMLElement;
  onSelect: ReturnType<typeof vi.fn>;
  onUnavailable: ReturnType<typeof vi.fn>;
  map: MapController;
} {
  document.body.innerHTML = '<div id="host"></div>';
  const host = document.querySelector<HTMLElement>("#host");
  if (!host) throw new Error("#host manquant");
  const onSelect = vi.fn();
  const onUnavailable = vi.fn();
  const map = createMap(host, countries, { onSelect, onUnavailable });
  return { host, onSelect, onUnavailable, map };
}

function pathOf(host: HTMLElement, iso3: string): SVGPathElement {
  const el = host.querySelector<SVGPathElement>(`path[data-iso3="${iso3}"]`);
  if (!el) throw new Error(`path ${iso3} manquant`);
  return el;
}

/** Les pays dans l'ordre où ils sont dessinés (le dernier est au-dessus). */
const drawOrder = (host: HTMLElement): (string | null)[] =>
  [...host.querySelectorAll("path[data-iso3]")].map((shape) =>
    shape.getAttribute("data-iso3"),
  );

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

describe("couverture des fiches", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
    ctx.map.setCoverage(new Set(["FRA"]));
  });

  it("le pays avec fiche reste atteignable au clavier", () => {
    const fra = pathOf(ctx.host, "FRA");
    expect(fra.getAttribute("data-has-profile")).toBe("true");
    expect(fra.getAttribute("tabindex")).toBe("0");
    expect(fra.hasAttribute("aria-disabled")).toBe(false);
    expect(fra.getAttribute("aria-label")).toBe("France");
  });

  it("le pays sans fiche sort de l'ordre de tabulation et dit « pas de fiche »", () => {
    const deu = pathOf(ctx.host, "DEU");
    expect(deu.getAttribute("data-has-profile")).toBe("false");
    expect(deu.getAttribute("tabindex")).toBe("-1");
    expect(deu.getAttribute("aria-disabled")).toBe("true");
    expect(deu.getAttribute("aria-label")).toBe("Allemagne (pas de fiche)");
  });

  it("un pays vérifié et retenu dit pourquoi dans son nom accessible et son infobulle", () => {
    ctx.map.setCoverage(new Set(["FRA"]), new Map([["RUS", withheldRussia()]]));
    const rus = pathOf(ctx.host, "RUS");
    const label =
      "Russie (pas de fiche : pas de chiffres récents du commerce (ONU))";
    expect(rus.getAttribute("aria-label")).toBe(label);
    expect(rus.querySelector("title")?.textContent).toBe(label);
    expect(pathOf(ctx.host, "DEU").getAttribute("aria-label")).toBe(
      "Allemagne (pas de fiche)",
    );
  });

  it("un seul pays reste dans l'ordre de tabulation", () => {
    const tabbable = ctx.host.querySelectorAll('path[data-iso3][tabindex="0"]');
    expect([...tabbable].map((p) => p.getAttribute("data-iso3"))).toEqual([
      "FRA",
    ]);
  });

  it("un clic sur un pays sans fiche n'ouvre rien et prévient", () => {
    pathOf(ctx.host, "DEU").dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
    expect(ctx.onSelect).not.toHaveBeenCalled();
    expect(ctx.onUnavailable).toHaveBeenCalledWith("DEU");
    expect(pathOf(ctx.host, "DEU").classList.contains("selected")).toBe(false);
  });

  it("Entrée sur un pays sans fiche prévient aussi", () => {
    pathOf(ctx.host, "DEU").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(ctx.onUnavailable).toHaveBeenCalledWith("DEU");
    expect(ctx.onSelect).not.toHaveBeenCalled();
  });

  it("un clic sur un pays avec fiche la sélectionne", () => {
    pathOf(ctx.host, "FRA").dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
    expect(ctx.onSelect).toHaveBeenCalledWith("FRA");
    expect(ctx.onUnavailable).not.toHaveBeenCalled();
  });

  it("trace un halo sous chaque pays avec fiche, pas sous les autres", () => {
    const glows = ctx.host.querySelectorAll(".country-glow");
    expect(glows).toHaveLength(1);
    expect(glows[0]?.parentElement?.getAttribute("aria-hidden")).toBe("true");
    expect(glows[0]?.getAttribute("d")).toBe(
      pathOf(ctx.host, "FRA").getAttribute("d"),
    );
  });

  it("l'ordre de dessin ne dépend que de la couverture, pas des changements passés", () => {
    ctx.map.setCoverage(new Set(["FRA", "DEU"]));
    ctx.map.setCoverage(new Set(["FRA"]));
    const fresh = setup();
    fresh.map.setCoverage(new Set(["FRA"]));
    const order = drawOrder(ctx.host);
    expect(order).toEqual(drawOrder(fresh.host));
    expect(order.at(-1)).toBe("FRA");
  });

  it("une couverture inconnue (null) rend tous les pays cliquables", () => {
    ctx.map.setCoverage(null);
    const deu = pathOf(ctx.host, "DEU");
    expect(deu.hasAttribute("data-has-profile")).toBe(false);
    expect(deu.getAttribute("tabindex")).toBe("0");
    expect(deu.hasAttribute("aria-disabled")).toBe(false);
    expect(ctx.host.querySelectorAll(".country-glow")).toHaveLength(0);
  });

  it("définit le motif de hachures utilisé par les pays sans fiche", () => {
    expect(ctx.host.querySelector("pattern#hatch")).not.toBeNull();
  });
});

describe("dessin allégé pendant un geste", () => {
  it("marque la carte en mouvement pendant le zoom, puis la rend à son dessin complet", () => {
    const ctx = setup();
    const svg = ctx.host.querySelector("svg.map");
    if (!svg) throw new Error("svg manquant");
    const toggle = vi.spyOn(svg, "toggleAttribute");
    ctx.map.zoomBy(4);
    const moves = toggle.mock.calls
      .filter(([name]) => name === "data-moving")
      .map(([, force]) => force);
    expect(moves).toEqual([true, false]);
    expect(svg.hasAttribute("data-moving")).toBe(false);
  });

  it("remet les hachures à la taille de l'écran à la fin du zoom", () => {
    const ctx = setup();
    ctx.map.zoomBy(4);
    const pattern = ctx.host.querySelector("pattern#hatch");
    const layer = ctx.host.querySelector("svg.map > g");
    const k = /scale\(([\d.]+)\)/.exec(layer?.getAttribute("transform") ?? "");
    expect(Number(k?.[1])).toBeGreaterThan(1);
    expect(pattern?.getAttribute("patternTransform")).toBe(
      `rotate(45) scale(${1 / Number(k?.[1])})`,
    );
  });
});

describe("noms des pays", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
    ctx.map.setCoverage(new Set(["FRA", "BRA"]));
  });

  const labelOf = (name: string): SVGTextElement | undefined =>
    [...ctx.host.querySelectorAll<SVGTextElement>(".country-label")].find(
      (text) => text.textContent === name,
    );

  it("écrit le nom français des pays avec fiche, cachés aux lecteurs d'écran", () => {
    expect(labelOf("France")?.getAttribute("data-has-profile")).toBe("true");
    expect(labelOf("Brésil")).toBeDefined();
    expect(
      ctx.host.querySelector(".country-labels")?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("passent au-dessus des pays, de leurs halos et des flèches, même après la couverture", () => {
    const layers = [...(ctx.host.querySelector("svg.map > g")?.children ?? [])];
    expect(layers.map((layer) => layer.getAttribute("class"))).toEqual([
      "countries",
      "flows",
      "country-labels",
    ]);
  });

  it("ne prend aucun focus et n'ajoute aucun pays à l'ordre de tabulation", () => {
    expect(ctx.host.querySelectorAll(".country-label[tabindex]")).toHaveLength(
      0,
    );
  });

  it("replace les noms à la fin d'un zoom", () => {
    const labels = ctx.host.querySelector(".country-labels");
    const before = ctx.host.querySelectorAll(".country-label").length;
    ctx.map.zoomBy(4);
    expect(labels?.hasAttribute("data-moving")).toBe(false);
    expect(ctx.host.querySelectorAll(".country-label").length).not.toBe(before);
  });

  it("garde un seul nom par pays", () => {
    const names = [...ctx.host.querySelectorAll(".country-label")].map(
      (text) => text.textContent,
    );
    expect(new Set(names).size).toBe(names.length);
  });
});
