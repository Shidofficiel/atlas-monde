import type { Country } from "../geo/countries.ts";

export function renderPanel(host: HTMLElement, country: Country | null): void {
  host.replaceChildren();
  if (country === null) {
    const hint = document.createElement("p");
    hint.textContent = "Sélectionnez un pays sur la carte.";
    host.append(hint);
    return;
  }
  const title = document.createElement("h2");
  title.textContent = country.nameFr;
  const status = document.createElement("p");
  status.textContent = "Fiche non disponible dans cette version";
  host.append(title, status);
}
