import { zoomIdentity } from "d3-zoom";
import { describe, expect, it } from "vitest";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection.ts";
import { homeTransform, visibleBounds } from "./view.ts";

const focus: [number, number] = [520, 230];
const center: [number, number] = [MAP_WIDTH / 2, MAP_HEIGHT / 2];

describe("homeTransform", () => {
  it("laisse la carte entière sur un écran large", () => {
    expect(homeTransform({ width: 1280, height: 800 }, focus)).toBe(
      zoomIdentity,
    );
  });

  it("ne fait rien tant que la taille de l'écran est inconnue", () => {
    expect(homeTransform({ width: 0, height: 0 }, focus)).toBe(zoomIdentity);
  });

  it("zoome sur un téléphone en portrait pour remplir la hauteur", () => {
    const { k } = homeTransform({ width: 390, height: 844 }, focus);
    expect(k).toBeGreaterThan(2);
  });

  it("place la zone choisie au centre de la vue", () => {
    const [x, y] = homeTransform({ width: 390, height: 844 }, focus).apply(
      focus,
    );
    expect(x).toBeCloseTo(center[0]);
    expect(y).toBeCloseTo(center[1]);
  });

  it("zoome moins sur une tablette que sur un téléphone", () => {
    const tablet = homeTransform({ width: 768, height: 1024 }, focus).k;
    const phone = homeTransform({ width: 390, height: 844 }, focus).k;
    expect(tablet).toBeGreaterThan(1);
    expect(tablet).toBeLessThan(phone);
  });
});

describe("visibleBounds", () => {
  it("vaut la carte quand la taille de l'écran est inconnue", () => {
    expect(visibleBounds({ width: 0, height: 0 })).toEqual({
      x0: 0,
      y0: 0,
      x1: MAP_WIDTH,
      y1: MAP_HEIGHT,
    });
  });

  it("déborde de la carte en hauteur sur un téléphone en portrait", () => {
    const { x0, x1, y0, y1 } = visibleBounds({ width: 390, height: 844 });
    expect(x1 - x0).toBeCloseTo(MAP_WIDTH);
    expect(y0).toBeLessThan(0);
    expect(y1).toBeGreaterThan(MAP_HEIGHT);
  });
});
