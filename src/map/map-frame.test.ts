import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildFlowModel } from "../flows/model.ts";
import { type Country, parseCountries } from "../geo/countries.ts";
import { countryProfile } from "../schema/profile.ts";
import { labelSite } from "./labels/site.ts";
import { createMap, type MapController } from "./map.ts";
import { createProjection, MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";

const countries: Country[] = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);
const projection = createProjection(countries);
const anchors = new Map(
  countries.flatMap((c) => {
    const site = labelSite(c, projection);
    return site ? [[site.iso3, site.anchor] as const] : [];
  }),
);
const model = (iso3: string, flow: "sells" | "buys" = "sells") =>
  buildFlowModel(
    countryProfile.parse(
      JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
    ),
    flow,
    (code) => anchors.has(code),
  );

const WIDTH = 1280;
const HEIGHT = 800;
/** La fiche de bureau : 360 px collés à droite. */
let CARD = { left: 904, top: 80, right: 1264, bottom: 700 };
const HOME = "translate(0,0) scale(1)";

let host: HTMLElement;
let map: MapController;
let layer: Element;

function showWorldAt(width: number, height: number): void {
  for (const [name, value] of [
    ["clientWidth", width],
    ["clientHeight", height],
  ] as const) {
    Object.defineProperty(Element.prototype, name, {
      configurable: true,
      get: () => value,
    });
  }
}

/** Le zoom du calque : [déplacement x, déplacement y, échelle]. */
function layerView(): number[] {
  const numbers = layer
    .getAttribute("transform")
    ?.match(/-?[\d.]+(?:e-?\d+)?/g);
  return (numbers ?? []).map(Number);
}

/** Où un point de la carte tombe à l'écran, d'après la transformation du calque. */
function screenPosition([x, y]: readonly [number, number]): [number, number] {
  const match = /translate\(([-\d.e]+),([-\d.e]+)\) scale\(([\d.e]+)\)/.exec(
    layer.getAttribute("transform") ?? "",
  );
  if (!match) throw new Error("pas de transformation");
  const [tx, ty, k] = match.slice(1).map(Number) as [number, number, number];
  const unit = MAP_WIDTH / WIDTH; // 1280 x 800 : la carte remplit la largeur
  return [
    WIDTH / 2 + (k * x + tx - MAP_WIDTH / 2) / unit,
    HEIGHT / 2 + (k * y + ty - MAP_HEIGHT / 2) / unit,
  ];
}

beforeEach(() => {
  CARD = { left: 904, top: 80, right: 1264, bottom: 700 };
  showWorldAt(WIDTH, HEIGHT);
  document.body.innerHTML = '<div id="host"></div>';
  host = document.querySelector<HTMLElement>("#host") ?? document.body;
  map = createMap(host, countries, {
    obstacles: () => [
      { left: 16, top: 16, right: WIDTH - 16, bottom: 64 },
      CARD,
    ],
  });
  layer = host.querySelector("svg > g") ?? host;
});
afterEach(() => {
  map.destroy();
  for (const name of ["clientWidth", "clientHeight"]) {
    Reflect.deleteProperty(Element.prototype, name);
  }
});

describe("cadrage de la vue sur les flèches", () => {
  it("la carte commence entière", () => {
    expect(layer.getAttribute("transform")).toBeNull();
  });

  it("montre le pays et ses 5 destinations à gauche de la fiche", () => {
    const fra = model("FRA");
    map.select("FRA");
    map.setFlows(fra, null);
    expect(layer.getAttribute("transform")).not.toBe(HOME);
    for (const iso3 of ["FRA", ...fra.arrows.map((a) => a.iso3)]) {
      const [x, y] = screenPosition(anchors.get(iso3) ?? [0, 0]);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(CARD.left);
      expect(y).toBeGreaterThan(64);
    }
  });

  it("revient à la carte entière quand on ferme la fiche", () => {
    map.select("CHN");
    map.setFlows(model("CHN"), null);
    expect(layer.getAttribute("transform")).not.toBe(HOME);
    map.select(null);
    map.setFlows(null, null);
    expect(layer.getAttribute("transform")).toBe(HOME);
  });

  it("recadre quand on passe des ventes aux achats", () => {
    map.select("FRA");
    map.setFlows(model("FRA", "sells"), null);
    const sells = layer.getAttribute("transform");
    map.setFlows(model("FRA", "buys"), null);
    expect(layer.getAttribute("transform")).not.toBe(sells);
  });

  it("ne bouge pas quand on survole une flèche (même modèle)", () => {
    const fra = model("FRA");
    map.select("FRA");
    map.setFlows(fra, null);
    map.zoomBy(1.5);
    const moved = layer.getAttribute("transform");
    map.setFlows(fra, "DEU");
    expect(layer.getAttribute("transform")).toBe(moved);
  });

  it("ne touche pas au zoom de l'utilisateur quand rien n'était cadré", () => {
    map.zoomBy(2);
    const zoomed = layer.getAttribute("transform");
    map.select(null);
    expect(layer.getAttribute("transform")).toBe(zoomed);
  });

  it("garde la vue tant que la fiche du nouveau pays n'est pas arrivée", () => {
    map.select("FRA");
    map.setFlows(model("FRA"), null);
    const framed = layer.getAttribute("transform");
    map.select("CHN");
    map.setFlows(null, null);
    expect(layer.getAttribute("transform")).toBe(framed);
  });
});

describe("cadrage et limites du zoom", () => {
  const WITH_PROFILE = [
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
  ];

  it.each(WITH_PROFILE)(
    "%s : la vue cadrée est déjà dans les limites, le geste suivant ne la fait pas sauter",
    (iso3) => {
      map.select(iso3);
      map.setFlows(model(iso3), null);
      const framed = layerView();
      map.zoomBy(1);
      expect(layerView()).toEqual(framed.map((value) => expect.closeTo(value)));
    },
  );
});

describe("changement de taille de la fenêtre", () => {
  const resize = (): void => {
    vi.useFakeTimers();
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
  };

  it("recadre quand l'utilisateur n'a pas touché à la vue", () => {
    map.select("FRA");
    map.setFlows(model("FRA"), null);
    const before = layer.getAttribute("transform");
    CARD = { left: 1000, top: 80, right: 1264, bottom: 700 };
    resize();
    expect(layer.getAttribute("transform")).not.toBe(before);
  });

  it("laisse la vue de l'utilisateur quand il l'a déplacée", () => {
    map.select("FRA");
    map.setFlows(model("FRA"), null);
    map.zoomBy(1.5);
    const moved = layer.getAttribute("transform");
    CARD = { left: 1000, top: 80, right: 1264, bottom: 700 };
    resize();
    expect(layer.getAttribute("transform")).toBe(moved);
  });
});
