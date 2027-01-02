import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isMinimalMotion } from "../motion.ts";
import { createMotionToggle } from "./motion-toggle.ts";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-motion");
});
afterEach(() => vi.unstubAllGlobals());

describe("bouton « animations réduites »", () => {
  it("a un nom accessible fixe et n'est pas enfoncé au départ", () => {
    const button = createMotionToggle();
    expect(button.getAttribute("aria-label")).toBe("Animations réduites");
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.disabled).toBe(false);
  });

  it("un clic réduit les animations, un second les rétablit", () => {
    const button = createMotionToggle();
    button.click();
    expect(isMinimalMotion()).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    button.click();
    expect(isMinimalMotion()).toBe(false);
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("est enfoncé et grisé quand l'appareil demande déjà moins de mouvement", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const button = createMotionToggle();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.title).toContain("appareil");
  });
});
