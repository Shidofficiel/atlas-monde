// Aides de test : fiche manifestement fictive, jamais importée par le front.
import { vi } from "vitest";
import { validProfile, withPath } from "./schema/fixtures.ts";
import {
  type Absent,
  type CountryProfile,
  countryProfile,
  isAbsent,
} from "./schema/profile.ts";

/** Fiche synthétique (« Pays Fictif »), générée le 2026-12-15. */
export function fakeProfile(
  overrides: Record<string, unknown> = {},
): CountryProfile {
  let raw: unknown = validProfile(2026);
  raw = withPath(raw, "nameFr", "Pays Fictif (données de test)");
  for (const [path, value] of Object.entries(overrides)) {
    raw = withPath(raw, path, value);
  }
  return countryProfile.parse(raw);
}

/** Un fait que le test attend publié : il échoue tout de suite s'il est absent. */
export function present<T extends object>(fact: T | Absent): T {
  if (isAbsent(fact)) throw new Error(`fait absent : ${fact.reason}`);
  return fact;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** Le texte que voit le lecteur : sans le contenu des bulles de termes, fermées par défaut. */
export function visibleText(node: Element | null): string {
  if (node === null) return "";
  const copy = node.cloneNode(true) as Element;
  for (const bubble of copy.querySelectorAll(".term-bubble")) bubble.remove();
  return copy.textContent ?? "";
}

/**
 * Les applications montées par un test ne sont jamais démontées et écoutent toutes `hashchange`
 * sur la même fenêtre. À appeler avant de monter : renvoie la fonction qui retire ces écouteurs.
 */
export function trackHashListeners(): () => void {
  const spy = vi.spyOn(window, "addEventListener");
  return () => {
    for (const [type, listener] of spy.mock.calls) {
      if (type === "hashchange") window.removeEventListener(type, listener);
    }
    spy.mockRestore();
  };
}
