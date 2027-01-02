import { beforeEach, describe, expect, it } from "vitest";
import { createBordersLine } from "./borders-line.ts";

let line: HTMLElement;
let button: HTMLButtonElement;
let full: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = "";
  line = createBordersLine();
  document.body.append(line);
  const toggle = line.querySelector("button");
  if (!toggle) throw new Error("bouton manquant");
  button = toggle;
  const target = line.querySelector<HTMLElement>(
    `#${button.getAttribute("aria-controls")}`,
  );
  if (!target) throw new Error("texte complet manquant");
  full = target;
});

describe("createBordersLine", () => {
  it("est une note : une ligne courte, texte complet caché au départ", () => {
    expect(line.getAttribute("role")).toBe("note");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(full.hidden).toBe(true);
  });

  it("le bouton ouvre puis referme le texte complet", () => {
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(full.hidden).toBe(false);
    button.click();
    expect(full.hidden).toBe(true);
  });

  it("Échap referme le texte et rend le focus au bouton", () => {
    button.click();
    full.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(full.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("un clic ailleurs dans la page referme le texte", () => {
    button.click();
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(full.hidden).toBe(true);
  });

  it("le focus qui quitte la ligne referme le texte", () => {
    button.click();
    const outside = document.createElement("button");
    document.body.append(outside);
    button.dispatchEvent(
      new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }),
    );
    expect(full.hidden).toBe(true);
  });
});
