import { describe, expect, it } from "vitest";
import { crossCheck } from "./crosscheck.ts";

describe("crossCheck", () => {
  it("donne ok pour un écart de 4 % avec 5 % de tolérance", () => {
    const r = crossCheck(100, 104, 5);
    expect(r.status).toBe("ok");
    expect(r.deltaPct).toBeCloseTo(4, 10);
    expect(r.tolerancePct).toBe(5);
  });

  it("donne divergent pour un écart de 6 % avec 5 % de tolérance", () => {
    const r = crossCheck(100, 94, 5);
    expect(r.status).toBe("divergent");
    expect(r.deltaPct).toBeCloseTo(6, 10);
  });

  it("accepte un écart exactement égal à la tolérance", () => {
    expect(crossCheck(200, 210, 5).status).toBe("ok");
  });

  it("n'est pas piégé par l'arrondi flottant à la limite", () => {
    expect(crossCheck(100, 107, 7).status).toBe("ok");
    expect(crossCheck(100, 114, 14).status).toBe("ok");
  });

  it("calcule l'écart relatif à la valeur primaire, quel que soit le sens", () => {
    expect(crossCheck(100, 110, 20).deltaPct).toBeCloseTo(10, 10);
    expect(crossCheck(110, 100, 20).deltaPct).toBeCloseTo((10 / 110) * 100, 10);
  });

  it("donne un écart nul pour deux valeurs identiques", () => {
    expect(crossCheck(5, 5, 1)).toEqual({
      deltaPct: 0,
      tolerancePct: 1,
      status: "ok",
    });
  });

  it.each([
    [0, 1, 5],
    [-1, 1, 5],
    [Number.NaN, 1, 5],
    [1, Number.POSITIVE_INFINITY, 5],
    [1, 1, 0],
    [1, 1, -2],
  ])("refuse les entrées invalides (%s, %s, %s)", (a, b, tol) => {
    expect(() => crossCheck(a, b, tol)).toThrow(RangeError);
  });
});
