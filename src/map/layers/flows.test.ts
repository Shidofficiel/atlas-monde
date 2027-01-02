import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildFlowModel, type FlowModel } from "../../flows/model.ts";
import { parseCountries } from "../../geo/countries.ts";
import { countryProfile } from "../../schema/profile.ts";
import { createFlowTooltip } from "../flow-tooltip.ts";
import { labelSite } from "../labels/site.ts";
import { createProjection, MAP_HEIGHT, MAP_WIDTH } from "../projection.ts";
import { createFlowsLayer, type FlowsLayer } from "./flows.ts";

const countries = parseCountries(
  JSON.parse(readFileSync("public/geo/world-50m.topo.json", "utf8")),
);
const projection = createProjection(countries);
const anchors = new Map(
  countries.flatMap((c) => {
    const site = labelSite(c, projection);
    return site ? [[c.iso3, site.anchor] as const] : [];
  }),
);
const profile = (iso3: string) =>
  countryProfile.parse(
    JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
  );
const model = (iso3: string, flow: "sells" | "buys" = "sells"): FlowModel =>
  buildFlowModel(profile(iso3), flow, (code) => anchors.has(code));

const plain = (text: string | null) => (text ?? "").replace(/\u00a0/g, " ");

let layer: FlowsLayer;
let group: SVGGElement;
let tooltip: ReturnType<typeof createFlowTooltip>;
const onHighlight = vi.fn();

beforeEach(() => {
  document.body.innerHTML = '<div id="host"></div>';
  group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  document.body.append(group);
  tooltip = createFlowTooltip();
  document.body.append(tooltip.element);
  onHighlight.mockClear();
  layer = createFlowsLayer(anchors, { tooltip, onHighlight });
  layer.mount(group);
});

const hits = () => [...group.querySelectorAll<SVGPathElement>(".flow-hit")];

describe("couche des flèches", () => {
  it("ne dessine rien sans modèle", () => {
    layer.update({ model: null, highlight: null });
    expect(hits()).toHaveLength(0);
  });

  it("FRA en ventes : 5 flèches vers les partenaires d'exportation, dans l'ordre", () => {
    layer.update({ model: model("FRA"), highlight: null });
    expect(hits().map((h) => h.getAttribute("data-partner"))).toEqual([
      "DEU",
      "USA",
      "ITA",
      "ESP",
      "BEL",
    ]);
  });

  it("chaque flèche se focalise au clavier, se lit comme une image et dit tout dans son aria-label", () => {
    layer.update({ model: model("FRA"), highlight: null });
    const [first] = hits();
    expect(first?.getAttribute("tabindex")).toBe("0");
    expect(first?.getAttribute("role")).toBe("img");
    const label = plain(first?.getAttribute("aria-label") ?? null);
    expect(label).toContain("France");
    expect(label).toContain("Allemagne");
    expect(label).toContain("13,4 %");
    expect(label).toContain("milliards de dollars US");
    expect(label).toContain("UN Comtrade");
    expect(label).toContain("2025");
    expect(label).toContain("Fiabilité : moyenne");
  });

  it("l'épaisseur croît avec la part", () => {
    layer.update({ model: model("FRA"), highlight: null });
    const widths = [...group.querySelectorAll(".flow-line")].map((line) =>
      Number(line.getAttribute("stroke-width")),
    );
    // 13,37 % > 8,13 % > 7,94 % > 7,49 % > 7,45 %
    expect(widths).toHaveLength(5);
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]).toBeLessThanOrEqual(widths[i - 1] ?? 0);
    }
    expect(widths[0]).toBeGreaterThan(widths[4] ?? 0);
  });

  it("ventes : trait plein ambre ; achats : trait pointillé, autre sens", () => {
    layer.update({ model: model("FRA", "sells"), highlight: null });
    expect(group.querySelector(".flow")?.getAttribute("data-flow")).toBe(
      "sells",
    );
    const sells = group.querySelector(".flow-line")?.getAttribute("d");
    layer.update({ model: model("FRA", "buys"), highlight: null });
    expect(group.querySelector(".flow")?.getAttribute("data-flow")).toBe(
      "buys",
    );
    expect(hits().map((h) => h.getAttribute("data-partner"))).toContain("CHN");
    expect(group.querySelector(".flow-line")?.getAttribute("d")).not.toBe(
      sells,
    );
  });

  it("SAU : « Other Asia, nes » n'a aucune flèche", () => {
    layer.update({ model: model("SAU"), highlight: null });
    expect(hits()).toHaveLength(5);
    expect(group.textContent).not.toMatch(/nes/);
    for (const hit of hits()) {
      expect(hit.getAttribute("aria-label")).not.toContain("Other Asia");
    }
  });

  it("un partenaire sans forme sur la carte n'a pas de flèche", () => {
    const without = buildFlowModel(
      profile("FRA"),
      "sells",
      (c) => c !== "ITA" && anchors.has(c),
    );
    layer.update({ model: without, highlight: null });
    expect(hits().map((h) => h.getAttribute("data-partner"))).not.toContain(
      "ITA",
    );
    expect(hits()).toHaveLength(4);
  });

  it("le passage à null efface les flèches (fiche absente ou en erreur)", () => {
    layer.update({ model: model("FRA"), highlight: null });
    layer.update({ model: null, highlight: null });
    expect(hits()).toHaveLength(0);
  });

  it("garde les mêmes éléments quand seul le survol change", () => {
    const fra = model("FRA");
    layer.update({ model: fra, highlight: null });
    const before = hits();
    layer.update({ model: fra, highlight: "USA" });
    hits().forEach((hit, i) => {
      expect(hit).toBe(before[i]);
    });
    expect(group.querySelector(".flows")?.hasAttribute("data-highlight")).toBe(
      true,
    );
    const active = [...group.querySelectorAll(".flow")].filter((f) =>
      f.hasAttribute("data-active"),
    );
    expect(active.map((f) => f.getAttribute("data-partner"))).toEqual(["USA"]);
    layer.update({ model: fra, highlight: null });
    expect(group.querySelector(".flows")?.hasAttribute("data-highlight")).toBe(
      false,
    );
  });

  it("ignore un survol qui ne correspond à aucune flèche", () => {
    layer.update({ model: model("FRA"), highlight: "JPN" });
    expect(group.querySelector(".flows")?.hasAttribute("data-highlight")).toBe(
      false,
    );
  });

  it("dessine la pointe à l'arrivée et redessine les tracés quand la taille d'un pixel change", () => {
    layer.update({ model: model("FRA"), highlight: null });
    const headBefore = group.querySelector(".flow-head")?.getAttribute("d");
    expect(headBefore).toMatch(/^M/);
    layer.setPixelSize(0.25);
    expect(group.querySelector(".flow-head")?.getAttribute("d")).not.toBe(
      headBefore,
    );
  });
});

describe("survol, focus et toucher", () => {
  const tooltipText = () => plain(tooltip.element.textContent);

  beforeEach(() => {
    layer.update({ model: model("FRA"), highlight: null });
  });

  it("le focus affiche l'infobulle complète et prévient l'application", () => {
    hits()[0]?.dispatchEvent(new FocusEvent("focus"));
    expect(tooltip.element.hidden).toBe(false);
    const text = tooltipText();
    expect(text).toContain("Client : Allemagne");
    expect(text).toContain("13,4 %");
    expect(text).toContain("UN Comtrade, 2025");
    expect(text).toContain("Fiabilité : moyenne (1 source)");
    expect(onHighlight).toHaveBeenLastCalledWith("DEU");
    hits()[0]?.dispatchEvent(new FocusEvent("blur"));
    expect(tooltip.element.hidden).toBe(true);
    expect(onHighlight).toHaveBeenLastCalledWith(null);
  });

  it("le survol à la souris affiche l'infobulle et la retire en sortant", () => {
    const hit = hits()[1];
    hit?.dispatchEvent(
      new PointerEvent("pointerenter", { pointerType: "mouse" }),
    );
    expect(tooltipText()).toContain("États-Unis");
    hit?.dispatchEvent(
      new PointerEvent("pointerleave", { pointerType: "mouse" }),
    );
    expect(tooltip.element.hidden).toBe(true);
  });

  it("un appui au doigt affiche l'infobulle, qui reste jusqu'à un appui ailleurs", () => {
    hits()[2]?.dispatchEvent(
      new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true }),
    );
    expect(tooltipText()).toContain("Italie");
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true }),
    );
    expect(tooltip.element.hidden).toBe(true);
  });

  it("Échap ferme l'infobulle sans quitter la flèche", () => {
    hits()[0]?.dispatchEvent(new FocusEvent("focus"));
    hits()[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(tooltip.element.hidden).toBe(true);
  });

  it("Échap reste respecté quand un zoom se termine : l'infobulle ne revient pas seule", () => {
    hits()[0]?.focus();
    expect(tooltip.element.hidden).toBe(false);
    hits()[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    layer.showFocusedTooltip();
    expect(tooltip.element.hidden).toBe(true);
    hits()[0]?.blur();
    hits()[0]?.focus();
    expect(tooltip.element.hidden).toBe(false);
  });

  it("après un zoom, l'infobulle de la flèche qui a le focus revient", () => {
    hits()[0]?.focus();
    layer.setPixelSize(2);
    expect(tooltip.element.hidden).toBe(true);
    layer.showFocusedTooltip();
    expect(tooltip.element.hidden).toBe(false);
  });

  it("l'infobulle disparaît quand les flèches changent", () => {
    hits()[0]?.dispatchEvent(new FocusEvent("focus"));
    layer.update({ model: null, highlight: null });
    expect(tooltip.element.hidden).toBe(true);
  });
});

describe("les 10 vraies fiches", () => {
  it.each([
    "BRA",
    "CHE",
    "CHN",
    "FRA",
    "IND",
    "JPN",
    "MAR",
    "SAU",
    "USA",
    "ZAF",
  ])(
    "%s : chaque partenaire déclaré a une forme sur la carte, donc 5 flèches dans les deux sens",
    (iso3) => {
      for (const flow of ["sells", "buys"] as const) {
        const m = model(iso3, flow);
        expect(m.offMap.filter((o) => o.reason === "no-shape")).toEqual([]);
        layer.update({ model: m, highlight: null });
        expect(hits()).toHaveLength(5);
      }
    },
  );
});

describe("infobulle pendant un zoom", () => {
  it("la flèche qui a le focus retrouve son infobulle quand le zoom s'arrête", () => {
    layer.update({ model: model("FRA"), highlight: null });
    const [first] = hits();
    first?.focus();
    expect(tooltip.element.hidden).toBe(false);
    layer.setPixelSize(0.9); // le zoom bouge : l'infobulle se masque
    expect(tooltip.element.hidden).toBe(true);
    layer.showFocusedTooltip();
    expect(tooltip.element.hidden).toBe(false);
  });

  it("ne montre rien quand aucune flèche n'a le focus", () => {
    layer.update({ model: model("FRA"), highlight: null });
    layer.setPixelSize(0.9);
    layer.showFocusedTooltip();
    expect(tooltip.element.hidden).toBe(true);
  });
});

describe("apparition des flèches", () => {
  const allowDrawing = (): void => {
    document.documentElement.style.setProperty("--dur-draw", "600ms");
  };
  afterEach(() => document.documentElement.removeAttribute("style"));

  const bodies = () => [...group.querySelectorAll<SVGGElement>(".flow-body")];

  it("sans mouvement, les flèches sont là d'un coup : ni masque ni tracé", () => {
    layer.update({ model: model("FRA"), highlight: null });
    expect(group.querySelectorAll("mask")).toHaveLength(0);
    expect(bodies().every((body) => !body.hasAttribute("mask"))).toBe(true);
  });

  it("avec mouvement, chaque flèche est masquée et se dévoile à son tour", () => {
    allowDrawing();
    layer.update({ model: model("FRA"), highlight: null });
    expect(group.querySelectorAll("mask")).toHaveLength(5);
    const orders = [...group.querySelectorAll<SVGGElement>(".flow")].map((f) =>
      f.style.getPropertyValue("--order"),
    );
    expect(orders).toEqual(["0", "1", "2", "3", "4"]);
    for (const body of bodies()) {
      const id = body.getAttribute("mask")?.replace(/^url\(#|\)$/g, "");
      expect(group.querySelector(`mask#${id}`)).not.toBeNull();
    }
  });

  it("le masque dessine le même tracé que la flèche, pour la dévoiler de bout en bout", () => {
    allowDrawing();
    layer.update({ model: model("FRA"), highlight: null });
    const reveal = group.querySelector(".flow-reveal");
    expect(reveal?.getAttribute("pathLength")).toBe("1");
    expect(reveal?.getAttribute("d")).toBe(
      group.querySelector(".flow-line")?.getAttribute("d"),
    );
  });

  it("le masque n'entoure que la flèche : pas une image de la carte entière par flèche", () => {
    allowDrawing();
    layer.update({ model: model("FRA"), highlight: null });
    layer.setPixelSize(1);
    for (const mask of group.querySelectorAll("mask")) {
      const [x, y, width, height] = ["x", "y", "width", "height"].map((name) =>
        Number(mask.getAttribute(name)),
      );
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      expect(width).toBeLessThan(MAP_WIDTH / 2);
      expect(height).toBeLessThan(MAP_HEIGHT / 2);
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    }
  });

  it("le masque recouvre tout le trait qu'il dévoile", () => {
    allowDrawing();
    layer.update({ model: model("FRA"), highlight: null });
    layer.setPixelSize(1);
    const flow = group.querySelector(".flow");
    const mask = flow?.querySelector("mask");
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) =>
      Number(mask?.getAttribute(name)),
    );
    const points = (
      flow?.querySelector(".flow-line")?.getAttribute("d") ?? ""
    ).match(/-?\d+(\.\d+)?/g);
    const [x0, y0, cx, cy, x1, y1] = (points ?? []).map(Number);
    for (const [px, py] of [
      [x0, y0],
      [cx, cy],
      [x1, y1],
    ] as const) {
      expect(px).toBeGreaterThanOrEqual(x ?? 0);
      expect(px).toBeLessThanOrEqual((x ?? 0) + (width ?? 0));
      expect(py).toBeGreaterThanOrEqual(y ?? 0);
      expect(py).toBeLessThanOrEqual((y ?? 0) + (height ?? 0));
    }
  });

  it("une fois dessinée, la flèche n'a plus de masque", () => {
    allowDrawing();
    layer.update({ model: model("FRA"), highlight: null });
    const [first] = group.querySelectorAll(".flow-reveal");
    first?.dispatchEvent(new Event("animationend"));
    expect(bodies()[0]?.hasAttribute("mask")).toBe(false);
    expect(group.querySelectorAll("mask")).toHaveLength(4);
  });

  it("le masque suit le zoom : son trait garde la même épaisseur à l'écran", () => {
    allowDrawing();
    layer.update({ model: model("FRA"), highlight: null });
    const width = () =>
      Number(group.querySelector(".flow-reveal")?.getAttribute("stroke-width"));
    layer.setPixelSize(1);
    const wide = width();
    layer.setPixelSize(0.25);
    expect(width()).toBeCloseTo(wide / 4, 6);
  });
});
