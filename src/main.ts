import { loadCatalog } from "./app/coverage.ts";
import { mountApp } from "./app.ts";
import { el } from "./dom.ts";
import { loadCountries } from "./geo/countries.ts";

const root = document.querySelector<HTMLElement>("#app");
if (root) {
  try {
    const [countries, { coverage, withheld }] = await Promise.all([
      loadCountries(),
      loadCatalog(),
    ]);
    mountApp(root, countries, { coverage, withheld });
  } catch {
    mountApp(root);
    root.append(el("p", "Impossible de charger la carte.", { role: "alert" }));
  }
}
