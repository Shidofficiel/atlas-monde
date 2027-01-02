import { describe, expect, it } from "vitest";
import { daysBetween, daysSince } from "./dates.ts";

describe("daysBetween", () => {
  it("compte les jours entiers, dans les deux sens", () => {
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
    expect(daysBetween("2026-12-31", "2026-12-01")).toBe(-30);
    expect(daysBetween("2026-12-15", "2026-12-15")).toBe(0);
  });

  it("traverse un changement d'heure sans perdre un jour (calcul en UTC)", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
  });

  it("vaut NaN quand une date est illisible", () => {
    expect(daysBetween("pas une date", "2026-12-15")).toBeNaN();
  });
});

describe("daysSince", () => {
  it("compte depuis minuit UTC de la date donnée", () => {
    expect(daysSince("2026-12-01", new Date("2026-12-31T12:00:00Z"))).toBe(30);
  });
});
