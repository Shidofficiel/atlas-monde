import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildFlowModel, type Flow } from "../flows/model.ts";
import { type Country, parseCountries } from "../geo/countries.ts";
import { countryProfile } from "../schema/profile.ts";
import {
  fitTransform,
  flowFramePoints,
  type Insets,
  insetsFromObstacles,
} from "./frame.ts";
import { labelSite } from "./labels/site.ts";
import type { Point } from "./layers/arc.ts";
import { createProjection, MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";
import { unitsPerPixel, type Viewport } from "./view.ts";

const DESKTOP: Viewport = { width: 1280, height: 800 };
const PHONE: Viewport = { width: 390, height: 844 };
const rect = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});
const TOPBAR = (viewport: Viewport) => rect(16, 16, viewport.width - 16, 64);
const CONTROLS = rect(16, 80, 60, 280);
const DESKTOP_CARD = rect(904, 80, 1264, 700);
const PHONE_CARD = rect(0, 464, 390, 844);

const desktopInsets = (): Insets =>
  insetsFromObstacles(DESKTOP, [TOPBAR(DESKTOP), DESKTOP_CARD, CONTROLS]);
const phoneInsets = (): Insets =>
  insetsFromObstacles(PHONE, [TOPBAR(PHONE), PHONE_CARD, CONTROLS]);

/** Où tombe un point de la carte à l'écran une fois le zoom appliqué (la carte est centrée). */
function onScreen(
  point: Point,
  viewport: Viewport,
  transform: { apply: (p: [number, number]) => [number, number] },
): [number, number] {
  const [x, y] = transform.apply([point[0], point[1]]);
  const unit = unitsPerPixel(viewport);
  return [
    viewport.width / 2 + (x - MAP_WIDTH / 2) / unit,
    viewport.height / 2 + (y - MAP_HEIGHT / 2) / unit,
  ];
}

describe("insetsFromObstacles", () => {
  it("range la barre du haut en haut, la fiche de bureau à droite et les boutons de zoom à gauche", () => {
    expect(desktopInsets()).toEqual({
      top: 64,
      right: 376,
      bottom: 0,
      left: 60,
    });
  });

  it("range le panneau du téléphone en bas, même s'il touche aussi les côtés", () => {
    expect(phoneInsets()).toEqual({ top: 64, right: 0, bottom: 380, left: 60 });
  });

  it("range la légende du coin bas gauche de bureau en bas : les bandes sur les côtés pèsent double", () => {
    const legend = rect(16, 560, 300, 784);
    const insets = insetsFromObstacles(DESKTOP, [legend]);
    expect(insets.bottom).toBe(240);
    expect(insets.left).toBe(0);
  });

  it("range la légende du coin haut droit du téléphone en haut : une bande à droite lui prendrait la moitié de la largeur", () => {
    const legend = rect(190, 72, 374, 190);
    const insets = insetsFromObstacles(PHONE, [TOPBAR(PHONE), legend]);
    expect(insets.top).toBe(190);
    expect(insets.right).toBe(0);
  });

  it("garde le plus grand recouvrement quand plusieurs objets sont du même côté", () => {
    const bordersLine = rect(400, 760, 880, 784);
    const insets = insetsFromObstacles(DESKTOP, [DESKTOP_CARD, bordersLine]);
    expect(insets.right).toBe(376);
    expect(insets.bottom).toBe(40);
  });
});

describe("fitTransform", () => {
  const points: Point[] = [
    [300, 200],
    [700, 260],
  ];

  it("place tous les points dans la zone que la fiche ne cache pas", () => {
    const transform = fitTransform(points, DESKTOP, desktopInsets());
    for (const point of points) {
      const [x, y] = onScreen(point, DESKTOP, transform);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(DESKTOP_CARD.left);
      expect(y).toBeGreaterThanOrEqual(64);
    }
  });

  it("place tous les points au-dessus du panneau du téléphone", () => {
    const transform = fitTransform(points, PHONE, phoneInsets());
    for (const point of points) {
      const [x, y] = onScreen(point, PHONE, transform);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(PHONE.width);
      expect(y).toBeGreaterThanOrEqual(64);
      expect(y).toBeLessThanOrEqual(PHONE_CARD.top);
    }
  });

  it("centre la zone dans la part visible", () => {
    const transform = fitTransform(points, DESKTOP, desktopInsets());
    const [x] = onScreen([500, 230], DESKTOP, transform);
    expect(x).toBeCloseTo((CONTROLS.right + DESKTOP_CARD.left) / 2, -1);
  });

  it("ne zoome jamais au-delà du plafond, même pour un seul point", () => {
    const { k } = fitTransform([[500, 230]], DESKTOP, desktopInsets());
    expect(k).toBe(4);
  });

  it("ne dézoome jamais sous la carte entière", () => {
    const { k } = fitTransform(
      [
        [0, 0],
        [960, 500],
      ],
      DESKTOP,
      desktopInsets(),
    );
    expect(k).toBe(1);
  });

  it("ne fait rien sans points ou sans taille d'écran", () => {
    expect(fitTransform([], DESKTOP, desktopInsets()).k).toBe(1);
    expect(
      fitTransform(points, { width: 0, height: 0 }, desktopInsets()).k,
    ).toBe(1);
  });
});

describe("les vrais pays", () => {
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
  const iso3List = [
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

  for (const iso3 of iso3List) {
    for (const flow of ["sells", "buys"] as Flow[]) {
      it(`${iso3} (${flow}) : ses flèches ne passent ni sous la fiche ni sous la barre`, () => {
        const profile = countryProfile.parse(
          JSON.parse(
            readFileSync(`public/data/countries/${iso3}.json`, "utf8"),
          ),
        );
        const model = buildFlowModel(profile, flow, (code) =>
          anchors.has(code),
        );
        const points = flowFramePoints(model, anchors);
        expect(points.length).toBeGreaterThan(1);
        for (const [viewport, insets, card] of [
          [DESKTOP, desktopInsets(), DESKTOP_CARD],
          [PHONE, phoneInsets(), PHONE_CARD],
        ] as const) {
          const transform = fitTransform(points, viewport, insets);
          const bottomLimit = viewport === PHONE ? card.top : viewport.height;
          const rightLimit = viewport === PHONE ? viewport.width : card.left;
          for (const point of points) {
            const [x, y] = onScreen(point, viewport, transform);
            expect(x).toBeGreaterThanOrEqual(CONTROLS.right);
            expect(x).toBeLessThanOrEqual(rightLimit);
            expect(y).toBeGreaterThanOrEqual(64);
            expect(y).toBeLessThanOrEqual(bottomLimit);
          }
        }
      });
    }
  }
});
