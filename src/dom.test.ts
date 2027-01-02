import { describe, expect, it } from "vitest";
import { el, svgEl } from "./dom.ts";

describe("el", () => {
  it("crée un élément avec son texte et ses attributs", () => {
    const node = el("a", "Carte", { href: "./", class: "lien" });
    expect(node.tagName).toBe("A");
    expect(node.textContent).toBe("Carte");
    expect(node.getAttribute("href")).toBe("./");
    expect(node.className).toBe("lien");
  });

  it("n'ajoute aucun texte quand il est omis", () => {
    expect(el("div").childNodes.length).toBe(0);
  });
});

describe("svgEl", () => {
  it("crée un élément dans l'espace de noms SVG", () => {
    const node = svgEl("path", { d: "M0 0" });
    expect(node.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(node.getAttribute("d")).toBe("M0 0");
  });
});
