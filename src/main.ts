import { mountApp } from "./app.ts";
import { loadCountries } from "./geo/countries.ts";

const root = document.querySelector<HTMLElement>("#app");
if (root) {
  try {
    mountApp(root, await loadCountries());
  } catch {
    mountApp(root);
    const error = document.createElement("p");
    error.setAttribute("role", "alert");
    error.textContent = "Impossible de charger la carte.";
    root.append(error);
  }
}
