import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { countryProfile } from "../schema/profile.ts";
import { fakeProfile } from "../testing.ts";
import { renderSourcesNote } from "./sources-note.ts";

const real = (iso3: string) =>
  countryProfile.parse(
    JSON.parse(readFileSync(`public/data/countries/${iso3}.json`, "utf8")),
  );

function mount(note: HTMLElement): {
  button: HTMLElement;
  bubble: HTMLElement;
} {
  document.body.replaceChildren(note);
  const button = note.querySelector<HTMLElement>("button");
  const bubble = note.querySelector<HTMLElement>(".term-bubble");
  if (!button || !bubble) throw new Error("pastille mal formée");
  return { button, bubble };
}

const bubbleText = (iso3: string) =>
  mount(renderSourcesNote(real(iso3))).bubble.textContent ?? "";

describe("note des sources", () => {
  let parts: ReturnType<typeof mount>;
  beforeEach(() => {
    parts = mount(renderSourcesNote(real("FRA")));
  });

  it("reste fermée derrière une pastille « ? » nommée, sans texte de sources dans la vue", () => {
    expect(parts.button.textContent).toBe("?");
    expect(parts.button.getAttribute("aria-label")).toBe(
      "D'où viennent ces chiffres ?",
    );
    expect(parts.button.getAttribute("aria-expanded")).toBe("false");
    expect(parts.bubble.hidden).toBe(true);
    expect(parts.button.getAttribute("aria-describedby")).toBe(parts.bubble.id);
  });

  it("s'ouvre au clavier et se ferme avec Échap", () => {
    parts.button.focus();
    parts.button.click();
    expect(parts.button.getAttribute("aria-expanded")).toBe("true");
    expect(parts.bubble.hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(parts.bubble.hidden).toBe(true);
  });

  it("ne s'ouvre pas au survol : elle pousse le texte, elle ferait sauter la fiche", () => {
    parts.button.parentElement?.dispatchEvent(new MouseEvent("mouseenter"));
    expect(parts.bubble.hidden).toBe(true);
  });

  it("garde les éditeurs et dit la note « phrases composées automatiquement »", () => {
    const text = parts.bubble.textContent ?? "";
    expect(text).toContain("Division de statistique des Nations unies");
    expect(text).toContain("V-Dem Institute");
    expect(text).toContain("Wikimedia Foundation");
    expect(text).toContain("Les phrases sont composées automatiquement");
  });

  it("sépare l'année des données (2025) de la date de relecture des dirigeants (2027)", () => {
    const text = bubbleText("FRA");
    expect(text).toContain("Données de 2025 ;");
    expect(text).toContain("vérifiés au 2 janvier 2027");
    expect(text).not.toContain("2025 à 2027");
  });

  it("le Maroc (données 2024) dit 2024, pas 2025", () => {
    expect(bubbleText("MAR")).toContain("Données de 2024 à 2025 ;");
  });

  it("donne les vraies dates d'une fiche : pas de date écrite à la main", () => {
    const profile = fakeProfile();
    const text = bubbleTextOf(profile);
    const years = new Set(
      [profile.economy.gdp, profile.politics.regime].map((f) => f.refYear),
    );
    for (const year of years) expect(text).toContain(String(year));
  });

  it("les dates de relecture qui diffèrent sont dites comme une période", () => {
    const text = bubbleTextOf(
      fakeProfile({
        "politics.headOfState.retrievedAt": "2026-12-01",
        "politics.headOfGovernment.retrievedAt": "2026-12-20",
        "politics.constitutionalForm.retrievedAt": "2026-12-20",
      }),
    );
    expect(text).toContain("entre le 1 décembre 2026 et le 20 décembre 2026");
  });
});

function bubbleTextOf(profile: ReturnType<typeof fakeProfile>): string {
  return mount(renderSourcesNote(profile)).bubble.textContent ?? "";
}
