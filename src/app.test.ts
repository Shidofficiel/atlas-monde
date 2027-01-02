import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { mountApp } from "./app.ts";
import { parseCountries } from "./geo/countries.ts";
import type { PanelOptions } from "./panel/panel.ts";
import { fakeProfile } from "./panel/testing.ts";

const countries = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);

function mount(
  withCountries = false,
  load: PanelOptions["load"] = () => Promise.reject(new Error("HTTP 404")),
): HTMLElement {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app manquant");
  mountApp(root, withCountries ? countries : [], { load });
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

  it("affiche « Fiche indisponible » au clic sur un pays sans fiche, et Échap désélectionne", async () => {
    const root = mount(true);
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(root.querySelector("aside")?.textContent).toContain(
        "Fiche indisponible",
      ),
    );
    expect(root.querySelector("aside")?.textContent).toContain("France");
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    expect(root.querySelector("aside")?.textContent).not.toContain("France");
  });

  it("affiche la fiche chargée avec ses sources au clic sur un pays", async () => {
    const root = mount(true, () => Promise.resolve(fakeProfile()));
    root
      .querySelector('path[data-iso3="FRA"]')
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() =>
      expect(
        root.querySelectorAll("aside [data-fact] a[data-source]").length,
      ).toBeGreaterThan(10),
    );
    expect(root.querySelector("aside h2")?.textContent).toContain(
      "Pays Fictif",
    );
  });

  it("un nouveau clic sur le même pays retente le chargement de la fiche", async () => {
    const load = vi
      .fn<NonNullable<PanelOptions["load"]>>()
      .mockRejectedValueOnce(new Error("HTTP 503"))
      .mockResolvedValue(fakeProfile());
    const root = mount(true, load);
    const click = () =>
      root
        .querySelector('path[data-iso3="FRA"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    click();
    await vi.waitFor(() =>
      expect(root.querySelector("aside")?.textContent).toContain(
        "Fiche indisponible",
      ),
    );
    click();
    await vi.waitFor(() =>
      expect(root.querySelector("aside h2")?.textContent).toContain(
        "Pays Fictif",
      ),
    );
  });
});
