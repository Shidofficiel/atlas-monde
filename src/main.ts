import { loadCoverage } from "./app/coverage.ts";
import { mountApp } from "./app.ts";
import { el } from "./dom.ts";
import { loadCountries } from "./geo/countries.ts";

const root = document.querySelector<HTMLElement>("#app");
if (root) {
  try {
    const [countries, coverage] = await Promise.all([
      loadCountries(),
      loadCoverage(),
    ]);
    mountApp(root, countries, { coverage });
  } catch {
    mountApp(root);
    root.append(el("p", "Impossible de charger la carte.", { role: "alert" }));
  }
}
