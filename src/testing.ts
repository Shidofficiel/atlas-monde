// Aides de test : fiche manifestement fictive, jamais importée par le front.
import { validProfile, withPath } from "./schema/fixtures.ts";
import { type CountryProfile, countryProfile } from "./schema/profile.ts";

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
