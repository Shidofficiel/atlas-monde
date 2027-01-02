import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFlowToggle, type FlowToggle } from "./flow-toggle.ts";

const onChange = vi.fn();
let toggle: FlowToggle;

const button = (flow: string) =>
  toggle.element.querySelector<HTMLButtonElement>(
    `button[data-flow="${flow}"]`,
  );

beforeEach(() => {
  onChange.mockClear();
  toggle = createFlowToggle(onChange);
  document.body.replaceChildren(toggle.element);
});

describe("bascule Ventes / Achats", () => {
  it("est masquée tant qu'il n'y a pas de flèches", () => {
    expect(toggle.element.hidden).toBe(true);
    toggle.update("sells");
    expect(toggle.element.hidden).toBe(false);
    toggle.update(null);
    expect(toggle.element.hidden).toBe(true);
  });

  it("propose Ventes et Achats, avec le sens actuel marqué", () => {
    toggle.update("sells");
    expect(button("sells")?.textContent).toContain("Ventes");
    expect(button("buys")?.textContent).toContain("Achats");
    expect(button("sells")?.getAttribute("aria-pressed")).toBe("true");
    expect(button("buys")?.getAttribute("aria-pressed")).toBe("false");
    toggle.update("buys");
    expect(button("buys")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("un clic sur l'autre sens le demande, un clic sur le sens actuel ne fait rien", () => {
    toggle.update("sells");
    button("sells")?.click();
    expect(onChange).not.toHaveBeenCalled();
    button("buys")?.click();
    expect(onChange).toHaveBeenCalledExactlyOnceWith("buys");
  });

  it("garde le focus sur le bouton quand le sens change", () => {
    toggle.update("sells");
    button("buys")?.focus();
    toggle.update("buys");
    expect(document.activeElement).toBe(button("buys"));
  });
});
