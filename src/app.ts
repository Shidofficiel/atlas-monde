import { createStore } from "./app/store.ts";
import { el } from "./dom.ts";
import { type Country, indexByIso3 } from "./geo/countries.ts";
import { createMap } from "./map/map.ts";
import { nav } from "./pages/layout.ts";
import { createPanel, type PanelOptions } from "./panel/panel.ts";
import "./styles/base.css";
import "./styles/card.css";
import "./styles/map.css";

export const BORDERS_WARNING =
  "Frontières : la carte suit la vue par défaut de Natural Earth. Certaines frontières sont contestées (Cachemire, Crimée, Sahara occidental, Taïwan, etc.) et leur tracé ne reflète aucune position officielle.";

type State = { selected: string | null };

export function mountApp(
  root: HTMLElement,
  countries: readonly Country[] = [],
  panelOptions: PanelOptions = {},
): void {
  const mapHost = el("div", undefined, { class: "map-host" });
  const panelHost = el("aside", undefined, {
    "aria-live": "polite",
    "aria-label": "Fiche du pays",
  });
  const main = el("main");
  main.append(mapHost, panelHost);
  root.replaceChildren(
    nav(),
    el("h1", "Atlas Monde"),
    el("p", BORDERS_WARNING, { role: "note", class: "borders-warning" }),
    main,
  );

  const store = createStore<State>({ selected: null });
  const panel = createPanel(panelHost, panelOptions);
  const byIso3 = indexByIso3(countries);
  const showCard = (selected: string | null): void => {
    const country = selected === null ? null : (byIso3.get(selected) ?? null);
    void panel.show(country);
  };
  const map = createMap(mapHost, countries, {
    onSelect: (selected) => {
      // Re-choisir le pays déjà ouvert relance le chargement de sa fiche.
      if (selected === store.get().selected) showCard(selected);
      else store.set({ selected });
    },
  });

  const render = ({ selected }: State): void => {
    map.select(selected);
    showCard(selected);
  };
  render(store.get());
  store.subscribe(render);
}
