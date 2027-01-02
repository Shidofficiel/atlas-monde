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
    toast.show("Allemagne : pas encore de fiche.");
    vi.advanceTimersByTime(GAP);
    expect(toast.element.textContent).toBe("Allemagne : pas encore de fiche.");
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

  it("porte un lien et un terme, et garde sa durée propre", () => {
    const toast = createToast(4000);
    const link = document.createElement("a");
    link.textContent = "Source";
    toast.show(["Russie : pas de fiche. ", link], 9000);
    vi.advanceTimersByTime(GAP + 8999);
    expect(toast.element.querySelector("a")).toBe(link);
    expect(toast.element.textContent).toBe("Russie : pas de fiche. Source");
    vi.advanceTimersByTime(1);
    expect(toast.element.textContent).toBe("");
  });

  it("reste ouvert tant que le pointeur ou le focus y est, puis se ferme après un court délai", () => {
    const toast = createToast(4000);
    toast.show("Un message long");
    vi.advanceTimersByTime(GAP + 3000);
    toast.element.dispatchEvent(new MouseEvent("mouseenter"));
    vi.advanceTimersByTime(60_000);
    expect(toast.element.classList.contains("visible")).toBe(true);
    toast.element.dispatchEvent(new MouseEvent("mouseleave"));
    vi.advanceTimersByTime(1999);
    expect(toast.element.classList.contains("visible")).toBe(true);
    vi.advanceTimersByTime(1);
    expect(toast.element.textContent).toBe("");
  });

  it("le focus dans le message le garde ouvert aussi", () => {
    const toast = createToast(4000);
    toast.show("Un message");
    vi.advanceTimersByTime(GAP + 1000);
    toast.element.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    vi.advanceTimersByTime(60_000);
    expect(toast.element.classList.contains("visible")).toBe(true);
  });

  it("ne se ferme pas quand le pointeur part mais que le focus reste dedans", () => {
    const toast = createToast(4000);
    const link = document.createElement("a");
    link.href = "https://example.org/";
    toast.show([link]);
    document.body.append(toast.element);
    vi.advanceTimersByTime(GAP + 1000);
    link.focus();
    toast.element.dispatchEvent(new MouseEvent("mouseleave"));
    vi.advanceTimersByTime(60_000);
    expect(toast.element.classList.contains("visible")).toBe(true);
  });
});
