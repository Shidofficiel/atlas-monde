import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { mountApp } from "./app.ts";
import { parseCountries } from "./geo/countries.ts";

const countries = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);

function mount(withCountries = false): HTMLElement {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app manquant");
  mountApp(root, withCountries ? countries : []);
  return root;
}

describe("mountApp", () => {
  it("affiche le titre dans #app", () => {
    expect(mount().querySelector("h1")?.textContent).toBe("Atlas Monde");
  });

  it("affiche un avertissement visible sur les frontières contestées", () => {
    const note = mount().querySelector('[role="note"]');
    expect(note?.textContent).toContain("Natural Earth");
    expect(note?.textContent).toContain("contest");
  });

  it("affiche « Fiche non disponible » au clic sur un pays", () => {
    const root = mount(true);
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const panel = root.querySelector("aside");
    expect(panel?.textContent).toContain("France");
    expect(panel?.textContent).toContain(
      "Fiche non disponible dans cette version",
    );
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    expect(root.querySelector("aside")?.textContent).not.toContain("France");
  });
});
