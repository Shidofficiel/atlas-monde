import { describe, expect, it, vi } from "vitest";
import { createCardFrame } from "./card-frame.ts";

describe("createCardFrame", () => {
  it("est une zone annoncée, fermée au départ", () => {
    const frame = createCardFrame({ onClose: vi.fn() });
    expect(frame.element.getAttribute("aria-live")).toBe("polite");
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
    frame.element.querySelector("button")?.click();
    frame.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("le contenu va dans body, à côté du bouton Fermer", () => {
    const frame = createCardFrame({ onClose: vi.fn() });
    frame.body.append("Contenu");
    expect(frame.element.contains(frame.body)).toBe(true);
    expect(frame.element.querySelector("button")?.textContent).toBe("Fermer");
  });
});
