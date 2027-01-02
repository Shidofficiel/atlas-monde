import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createToast } from "./toast.ts";

const GAP = 60;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createToast", () => {
  it("est une zone d'état vide au départ", () => {
    const { element } = createToast();
    expect(element.getAttribute("role")).toBe("status");
    expect(element.textContent).toBe("");
  });

  it("affiche le message puis l'efface après la durée donnée", () => {
    const toast = createToast(4000);
    toast.show("Pas encore de données pour Allemagne");
    vi.advanceTimersByTime(GAP);
    expect(toast.element.textContent).toBe(
      "Pas encore de données pour Allemagne",
    );
    expect(toast.element.classList.contains("visible")).toBe(true);
    vi.advanceTimersByTime(3999);
    expect(toast.element.textContent).not.toBe("");
    vi.advanceTimersByTime(1);
    expect(toast.element.textContent).toBe("");
    expect(toast.element.classList.contains("visible")).toBe(false);
  });

  it("un nouveau message remplace l'ancien et relance le délai", () => {
    const toast = createToast(4000);
    toast.show("un");
    vi.advanceTimersByTime(GAP + 3000);
    toast.show("deux");
    vi.advanceTimersByTime(GAP + 3000);
    expect(toast.element.textContent).toBe("deux");
    vi.advanceTimersByTime(1000);
    expect(toast.element.textContent).toBe("");
  });

  it("le même message montré deux fois vide la zone entre les deux, pour être réannoncé", () => {
    const toast = createToast(4000);
    toast.show("Pas de fiche");
    vi.advanceTimersByTime(GAP);
    toast.show("Pas de fiche");
    expect(toast.element.textContent).toBe("");
    vi.advanceTimersByTime(GAP);
    expect(toast.element.textContent).toBe("Pas de fiche");
  });
});
