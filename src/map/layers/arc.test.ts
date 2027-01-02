import { describe, expect, it } from "vitest";
import { arcControl, arrowShape, curveBounds, type Point } from "./arc.ts";

const SIZE = { headLength: 10, headHalfWidth: 5 };

/** Les nombres d'un tracé « M x y Q x y x y » ou d'un polygone « M x y L x y L x y Z ». */
const numbers = (d: string): number[] =>
  (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe("arcControl", () => {
  it("courbe toujours vers le nord (y plus petit), quel que soit le sens de la flèche", () => {
    const a: Point = [100, 200];
    const b: Point = [300, 220];
    const [, ay] = arcControl(a, b);
    const [, by] = arcControl(b, a);
    expect(ay).toBeLessThan(210);
    expect(ay).toBeCloseTo(by, 6);
  });

  it("donne la même courbe dans les deux sens", () => {
    const a: Point = [50, 50];
    const b: Point = [250, 150];
    expect(arcControl(a, b)).toEqual(arcControl(b, a));
  });

  it("s'écarte d'autant plus que la distance est grande", () => {
    const near = arcControl([0, 100], [50, 100]);
    const far = arcControl([0, 100], [400, 100]);
    expect(100 - far[1]).toBeGreaterThan(100 - near[1]);
  });

  it("pour deux points l'un au-dessus de l'autre, choisit un côté fixe plutôt que de se replier", () => {
    const [x] = arcControl([100, 100], [100, 300]);
    expect(x).toBeGreaterThan(100);
  });
});

describe("curveBounds", () => {
  it("contient les deux extrémités et le point de contrôle, donc toute la courbe", () => {
    const a: Point = [100, 200];
    const b: Point = [300, 220];
    const [, controlY] = arcControl(a, b);
    expect(curveBounds(a, b)).toEqual({
      x0: 100,
      y0: controlY,
      x1: 300,
      y1: 220,
    });
  });

  it("est le même dans les deux sens", () => {
    const a: Point = [50, 50];
    const b: Point = [250, 150];
    expect(curveBounds(a, b)).toEqual(curveBounds(b, a));
  });
});

describe("arrowShape", () => {
  const from: Point = [100, 200];
  const to: Point = [300, 200];

  it("le corps part du départ et s'arrête une pointe avant l'arrivée", () => {
    const { body } = arrowShape(from, to, SIZE);
    const [x0, y0, , , xEnd, yEnd] = numbers(body);
    expect([x0, y0]).toEqual([100, 200]);
    expect(Math.hypot((xEnd ?? 0) - 300, (yEnd ?? 0) - 200)).toBeCloseTo(10, 1);
  });

  it("la pointe est un triangle dont le sommet est exactement l'arrivée", () => {
    const { head } = arrowShape(from, to, SIZE);
    const [tipX, tipY, leftX, leftY, rightX, rightY] = numbers(head);
    expect([tipX, tipY]).toEqual([300, 200]);
    // La base du triangle est à une longueur de pointe du sommet, large de deux demi-largeurs.
    const baseCenter = [
      ((leftX ?? 0) + (rightX ?? 0)) / 2,
      ((leftY ?? 0) + (rightY ?? 0)) / 2,
    ];
    expect(
      Math.hypot(300 - (baseCenter[0] ?? 0), 200 - (baseCenter[1] ?? 0)),
    ).toBeCloseTo(10, 1);
    expect(
      Math.hypot((leftX ?? 0) - (rightX ?? 0), (leftY ?? 0) - (rightY ?? 0)),
    ).toBeCloseTo(10, 1);
  });

  it("réduit la pointe quand la flèche est plus courte qu'elle", () => {
    const { body, head } = arrowShape([100, 200], [104, 200], SIZE);
    const [x0, , , , xEnd] = numbers(body);
    expect(xEnd).toBeGreaterThan(x0 ?? 0);
    expect(xEnd).toBeLessThan(104);
    expect(head).not.toBe("");
  });

  it("ne dessine rien entre deux points confondus", () => {
    expect(arrowShape(from, from, SIZE)).toEqual({ body: "", head: "" });
  });
});
