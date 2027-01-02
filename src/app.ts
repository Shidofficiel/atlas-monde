import { type Country, indexByIso3 } from "./geo/countries.ts";
import { createMap } from "./map/map.ts";
import { nav } from "./pages/layout.ts";
import { createPanel, type PanelOptions } from "./panel/panel.ts";
import "./style.css";

export const BORDERS_WARNING =
  "Frontières : la carte suit la vue par défaut de Natural Earth. Certaines frontières sont contestées (Cachemire, Crimée, Sahara occidental, Taïwan, etc.) et leur tracé ne reflète aucune position officielle.";

export function mountApp(
  root: HTMLElement,
  countries: readonly Country[] = [],
  panelOptions: PanelOptions = {},
): void {
  root.replaceChildren();
  const title = document.createElement("h1");
  title.textContent = "Atlas Monde";

  const warning = document.createElement("p");
  warning.setAttribute("role", "note");
  warning.className = "borders-warning";
  warning.textContent = BORDERS_WARNING;

  const main = document.createElement("main");
  const mapHost = document.createElement("div");
  mapHost.className = "map-host";
  const panel = document.createElement("aside");
  panel.setAttribute("aria-live", "polite");
  panel.setAttribute("aria-label", "Fiche du pays");
  main.append(mapHost, panel);

  root.append(nav(), title, warning, main);

  const byIso3 = indexByIso3(countries);
  const fiche = createPanel(panel, panelOptions);
  void fiche.show(null);
  createMap(mapHost, countries, {
    onSelect: (iso3) =>
      void fiche.show(iso3 === null ? null : (byIso3.get(iso3) ?? null)),
  });
}
