import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import config from "../../data/crosscheck.config.json" with { type: "json" };
import registry from "../../data/sources.json" with { type: "json" };
import { sourcesRegistry } from "../schema/registry.ts";
import { renderCredits } from "./credits.ts";
import { renderMethodologie } from "./methodologie.ts";

function mount(render: (root: HTMLElement) => void): HTMLElement {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app manquant");
  render(root);
  return root;
}

describe("page des crédits", () => {
  const root = mount((r) => renderCredits(r, sourcesRegistry.parse(registry)));

  it("liste chaque source du registre avec son éditeur et sa licence", () => {
    for (const s of registry.sources) {
      const item = root.querySelector(`[data-source-id="${s.id}"]`);
      expect(item, s.id).not.toBeNull();
      expect(item?.textContent).toContain(s.name);
      expect(item?.textContent).toContain(s.publisher);
      expect(item?.textContent).toContain(s.license);
      expect(
        item?.querySelector(`a[href="${s.methodologyUrl}"]`),
      ).not.toBeNull();
    }
    expect(root.querySelectorAll("[data-source-id]")).toHaveLength(
      registry.sources.length,
    );
  });

  it("reprend l'attribution exigée par la licence et le lien de licence", () => {
    for (const s of registry.sources) {
      const item = root.querySelector(`[data-source-id="${s.id}"]`);
      if ("attribution" in s)
        expect(item?.textContent).toContain(s.attribution);
      if ("licenseUrl" in s) {
        expect(item?.querySelector(`a[href="${s.licenseUrl}"]`)).not.toBeNull();
      }
    }
  });

  it("indique les licences du code (MIT) et des données (CC BY-SA 4.0)", () => {
    const text = root.textContent ?? "";
    expect(text).toContain("MIT");
    expect(text).toContain("CC BY-SA 4.0");
    expect(text).toContain("Natural Earth");
  });

  it("n'utilise que des liens https et renvoie vers la carte et la méthodologie", () => {
    for (const a of root.querySelectorAll<HTMLAnchorElement>("a")) {
      const href = a.getAttribute("href") ?? "";
      expect(href.startsWith("https://") || !href.includes(":"), href).toBe(
        true,
      );
    }
    expect(root.querySelector('a[href="./"]')).not.toBeNull();
    expect(root.querySelector('a[href="methodologie.html"]')).not.toBeNull();
  });
});

describe("page méthodologie", () => {
  const root = mount((r) =>
    renderMethodologie(r, sourcesRegistry.parse(registry)),
  );
  const text = root.textContent ?? "";

  it("liste chaque source du registre", () => {
    for (const s of registry.sources) {
      expect(
        root.querySelector(`[data-source-id="${s.id}"]`),
        s.id,
      ).not.toBeNull();
      expect(text).toContain(s.publisher);
    }
  });

  it("décrit les règles de fact-check avec les seuils réels", () => {
    for (const word of [
      "provenance",
      "fraîcheur",
      "recoupement",
      "élevée",
      "moyenne",
      "faible",
      "divergent",
    ]) {
      expect(text, word).toContain(word);
    }
    for (const i of Object.values(config.indicators)) {
      expect(text).toContain(`${i.tolerancePct} %`);
    }
  });

  it("dit honnêtement les limites du fact-check", () => {
    expect(text).toContain("compilations indépendantes");
    expect(text).toContain("pas des origines indépendantes");
    expect(text).toContain("pas la vérité absolue");
  });

  it("avertit sur les frontières contestées et les exclusions Comtrade", () => {
    expect(text).toContain("Natural Earth");
    expect(text).toContain("contestées");
    expect(text).toContain("Other Asia, nes");
    expect(text).toContain("Taïwan");
  });

  it("signale l'écart possible entre la série OWID et le codage V-Dem", () => {
    expect(text).toContain("V-Dem");
    expect(text).toContain("Our World in Data");
    expect(text).toContain("autocratie fermée");
    expect(text).toContain("autocratie électorale");
  });

  it("donne les licences du code et des données et renvoie vers la carte", () => {
    expect(text).toContain("MIT");
    expect(text).toContain("CC BY-SA 4.0");
    expect(root.querySelector('a[href="./"]')).not.toBeNull();
    expect(root.querySelector('a[href="credits.html"]')).not.toBeNull();
  });
});

describe("pages Vite multi-pages", () => {
  it.each(["methodologie.html", "credits.html", "index.html"])(
    "%s est en français et charge un module",
    (file) => {
      const html = readFileSync(resolve(file), "utf8");
      expect(html).toContain('<html lang="fr">');
      expect(html).toMatch(/<script type="module" src="\/src\/[\w./-]+\.ts">/);
    },
  );
});
