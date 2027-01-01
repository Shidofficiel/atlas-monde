import { describe, expect, it } from "vitest";
import { mountApp } from "./app.ts";

describe("mountApp", () => {
  it("affiche le titre dans #app", () => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.querySelector<HTMLElement>("#app");
    if (!root) throw new Error("#app manquant");
    mountApp(root);
    expect(root.querySelector("h1")?.textContent).toBe("Atlas Monde");
  });
});
