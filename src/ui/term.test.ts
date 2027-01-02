import { beforeEach, describe, expect, it } from "vitest";
import { GLOSSARY } from "../text/glossary.ts";
import { createTerm } from "./term.ts";

let term: HTMLElement;
let button: HTMLButtonElement;
let bubble: HTMLElement;

function mount(element: HTMLElement): void {
  document.body.replaceChildren(element);
  const trigger = element.querySelector("button");
  const text = element.querySelector<HTMLElement>(".term-bubble");
  if (!trigger || !text) throw new Error("terme mal formé");
  button = trigger;
  bubble = text;
}

function press(target: Element, key: string): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
}

beforeEach(() => {
  term = createTerm("pib");
  mount(term);
});

describe("createTerm", () => {
  it("affiche le mot dans un bouton, définition cachée au départ", () => {
    expect(button.textContent).toBe("PIB");
    expect(button.type).toBe("button");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(bubble.hidden).toBe(true);
  });

  it("relie le bouton à sa définition, même fermée (aria-describedby)", () => {
    expect(button.getAttribute("aria-describedby")).toBe(bubble.id);
    expect(bubble.textContent).toBe(GLOSSARY.pib.definition);
  });

  it("ne double pas l'annonce : la bulle n'est pas une zone live en plus d'être la description", () => {
    expect(bubble.getAttribute("role")).toBeNull();
    expect(bubble.closest("[aria-live]")).toBeNull();
  });

  it("donne à chaque terme une bulle d'identifiant unique", () => {
    const other = createTerm("pib");
    expect(other.querySelector(".term-bubble")?.id).not.toBe(bubble.id);
  });

  it("un clic (ou un toucher, ou Entrée) ouvre puis referme la bulle", () => {
    button.click();
    expect(bubble.hidden).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    button.click();
    expect(bubble.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("Échap ferme la bulle et rend le focus au bouton", () => {
    button.click();
    press(bubble, "Escape");
    expect(bubble.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("Échap sur un terme ouvert n'atteint pas la fiche qui le contient", () => {
    const card = document.createElement("aside");
    let cardEscapes = 0;
    card.addEventListener("keydown", () => cardEscapes++);
    card.append(term);
    document.body.replaceChildren(card);
    button.click();
    press(button, "Escape");
    expect(cardEscapes).toBe(0);
    press(button, "Escape");
    expect(cardEscapes).toBe(1);
  });

  it("Échap ferme aussi une bulle ouverte au survol seul", () => {
    term.dispatchEvent(new MouseEvent("mouseenter"));
    press(document.body, "Escape");
    expect(bubble.hidden).toBe(true);
  });

  it("le focus clavier montre la définition, la perte de focus la cache", () => {
    button.focus();
    expect(bubble.hidden).toBe(false);
    button.dispatchEvent(
      new FocusEvent("focusout", {
        bubbles: true,
        relatedTarget: document.body,
      }),
    );
    expect(bubble.hidden).toBe(true);
  });

  it("le survol à la souris montre la définition, la sortie la cache", () => {
    term.dispatchEvent(new MouseEvent("mouseenter"));
    expect(bubble.hidden).toBe(false);
    term.dispatchEvent(new MouseEvent("mouseleave"));
    expect(bubble.hidden).toBe(true);
  });

  it("un clic épingle la bulle : elle reste quand la souris sort", () => {
    term.dispatchEvent(new MouseEvent("mouseenter"));
    button.click();
    term.dispatchEvent(new MouseEvent("mouseleave"));
    expect(bubble.hidden).toBe(false);
  });

  it("un clic ailleurs dans la page referme une bulle épinglée", () => {
    button.click();
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(bubble.hidden).toBe(true);
  });

  it("un clic dans la bulle ne la referme pas", () => {
    button.click();
    bubble.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(bubble.hidden).toBe(false);
  });

  it("le libellé peut être remplacé, la définition reste celle du lexique", () => {
    mount(createTerm("frontieresContestees", { label: "En savoir plus" }));
    expect(button.textContent).toBe("En savoir plus");
    expect(bubble.textContent).toBe(GLOSSARY.frontieresContestees.definition);
  });

  it("propose un lien https pour aller plus loin quand le lexique en a un", () => {
    mount(createTerm("autocratieFermee"));
    const link = bubble.querySelector("a");
    expect(link?.getAttribute("href")).toBe(GLOSSARY.autocratieFermee.moreUrl);
    expect(link?.getAttribute("rel")).toContain("noopener");
    mount(createTerm("pib"));
    expect(bubble.querySelector("a")).toBeNull();
  });
});
