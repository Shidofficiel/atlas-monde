import { beforeEach, describe, expect, it } from "vitest";
import { GLOSSARY } from "../text/glossary.ts";
import { createBordersLine } from "./borders-line.ts";

let line: HTMLElement;
let button: HTMLButtonElement;

beforeEach(() => {
  document.body.innerHTML = "";
  line = createBordersLine();
  document.body.append(line);
  const toggle = line.querySelector("button");
  if (!toggle) throw new Error("bouton manquant");
  button = toggle;
});

describe("createBordersLine", () => {
  it("est une note : une ligne courte toujours visible", () => {
    expect(line.getAttribute("role")).toBe("note");
    expect(line.textContent).toContain("Frontières");
    const bubble = line.querySelector("[role=status]");
    const visibleText = (line.textContent ?? "").replace(
      bubble?.textContent ?? "",
      "",
    );
    expect(visibleText.length).toBeLessThan(100);
  });

  it("le texte complet est celui du lexique, caché jusqu'au clic", () => {
    const full = line.querySelector<HTMLElement>("[role=status]");
    expect(full?.hidden).toBe(true);
    button.click();
    expect(full?.hidden).toBe(false);
    expect(full?.textContent).toContain(
      GLOSSARY.frontieresContestees.definition,
    );
  });
});
