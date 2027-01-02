import { describe, expect, it, vi } from "vitest";
import { createCardFrame } from "./card-frame.ts";

describe("createCardFrame", () => {
  it("est fermée au départ et annonce ses ouvertures par une zone toujours présente", () => {
    const frame = createCardFrame({ onClose: vi.fn() });
    expect(frame.status.getAttribute("aria-live")).toBe("polite");
    expect(frame.status.hidden).toBe(false);
    expect(frame.element.contains(frame.status)).toBe(false);
    frame.announce("Fiche ouverte : France");
    expect(frame.status.textContent).toBe("Fiche ouverte : France");
    expect(frame.element.getAttribute("aria-label")).toBe("Fiche du pays");
    expect(frame.element.hidden).toBe(true);
  });

  it("setOpen montre et cache la fiche", () => {
    const frame = createCardFrame({ onClose: vi.fn() });
    frame.setOpen(true);
    expect(frame.element.hidden).toBe(false);
    frame.setOpen(false);
    expect(frame.element.hidden).toBe(true);
  });

  it("le bouton Fermer et la touche Échap appellent onClose", () => {
    const onClose = vi.fn();
    const frame = createCardFrame({ onClose });
    frame.element.querySelector<HTMLElement>(".card-close")?.click();
    frame.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("le contenu va dans body, à côté du bouton Fermer", () => {
    const frame = createCardFrame({ onClose: vi.fn() });
    frame.body.append("Contenu");
    expect(frame.element.contains(frame.body)).toBe(true);
    expect(frame.element.querySelector(".card-close")?.textContent).toBe(
      "Fermer",
    );
  });

  it("la barre d'outils est dans l'en-tête, avant le bouton Fermer, hors de la partie qui défile", () => {
    const frame = createCardFrame({ onClose: vi.fn() });
    const header = frame.element.querySelector(".card-header");
    expect(header?.firstElementChild).toBe(frame.toolbar);
    expect(header?.lastElementChild?.classList.contains("card-close")).toBe(
      true,
    );
    expect(frame.body.contains(frame.toolbar)).toBe(false);
  });
});
