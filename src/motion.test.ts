import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deviceReducesMotion,
  durationMs,
  isMinimalMotion,
  restoreMinimalMotion,
  setMinimalMotion,
} from "./motion.ts";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-motion");
  document.documentElement.removeAttribute("style");
});
afterEach(() => vi.unstubAllGlobals());

describe("durationMs", () => {
  it("lit la durée du jeton de la feuille de style, en millisecondes", () => {
    document.documentElement.style.setProperty("--dur-zoom", "750ms");
    document.documentElement.style.setProperty("--dur-draw", "0.6s");
    expect(durationMs("zoom")).toBe(750);
    expect(durationMs("draw")).toBe(600);
  });

  it("vaut 0 quand le mouvement est réduit, ou quand la feuille de style manque", () => {
    expect(durationMs("zoom")).toBe(0);
    document.documentElement.style.setProperty("--dur-zoom", "0ms");
    expect(durationMs("zoom")).toBe(0);
  });
});

describe("mouvement minimal choisi par le lecteur", () => {
  it("marque la page et se souvient du choix", () => {
    expect(isMinimalMotion()).toBe(false);
    setMinimalMotion(true);
    expect(isMinimalMotion()).toBe(true);
    expect(document.documentElement.getAttribute("data-motion")).toBe(
      "reduced",
    );
    expect(localStorage.getItem("atlas-monde:animations-reduites")).toBe("1");
    setMinimalMotion(false);
    expect(isMinimalMotion()).toBe(false);
    expect(localStorage.getItem("atlas-monde:animations-reduites")).toBeNull();
  });

  it("le choix revient à la visite suivante", () => {
    setMinimalMotion(true);
    document.documentElement.removeAttribute("data-motion");
    restoreMinimalMotion();
    expect(isMinimalMotion()).toBe(true);
  });

  it("marche même quand le stockage est refusé", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("refusé");
      },
      setItem: () => {
        throw new Error("refusé");
      },
      removeItem: () => {
        throw new Error("refusé");
      },
    });
    expect(() => setMinimalMotion(true)).not.toThrow();
    expect(isMinimalMotion()).toBe(true);
    expect(() => restoreMinimalMotion()).not.toThrow();
  });
});

describe("deviceReducesMotion", () => {
  it("suit la préférence de l'appareil", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("reduce"),
    }));
    expect(deviceReducesMotion()).toBe(true);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(deviceReducesMotion()).toBe(false);
  });
});
