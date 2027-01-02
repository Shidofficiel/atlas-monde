import { mountApp } from "./app.ts";
import { el } from "./dom.ts";
import { loadCountries } from "./geo/countries.ts";

const root = document.querySelector<HTMLElement>("#app");
if (root) {
  try {
    mountApp(root, await loadCountries());
  } catch {
    mountApp(root);
    root.append(el("p", "Impossible de charger la carte.", { role: "alert" }));
  }
}
