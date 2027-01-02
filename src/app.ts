import { createStore } from "./app/store.ts";
import { el } from "./dom.ts";
import { type Country, indexByIso3 } from "./geo/countries.ts";
import { createMap } from "./map/map.ts";
import { createPanel, type PanelOptions } from "./panel/panel.ts";
import "./styles/base.css";
import "./styles/card.css";
import "./styles/map.css";
import "./styles/shell.css";
import "./styles/term.css";
import "./styles/tokens.css";
import { createBordersLine } from "./ui/borders-line.ts";
import { createCardFrame } from "./ui/card-frame.ts";
import { createTopbar } from "./ui/topbar.ts";

type State = { selected: string | null };

export function mountApp(
  root: HTMLElement,
  countries: readonly Country[] = [],
  panelOptions: PanelOptions = {},
): void {
  const store = createStore<State>({ selected: null });
  const mapHost = el("main", undefined, { class: "map-host" });
  const card = createCardFrame({ onClose: closeCard });
  root.replaceChildren(
    createTopbar(),
    mapHost,
    card.element,
    card.status,
    createBordersLine(),
  );

  const panel = createPanel(card.body, panelOptions);
  const byIso3 = indexByIso3(countries);
  const announcement = (selected: string | null): string => {
    const country = selected === null ? undefined : byIso3.get(selected);
    return country ? `Fiche ouverte : ${country.nameFr}` : "";
  };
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

  function closeCard(): void {
    const { selected } = store.get();
    store.set({ selected: null });
    if (selected !== null) map.focusCountry(selected);
  }

  const render = ({ selected }: State): void => {
    map.select(selected);
    card.setOpen(selected !== null);
    card.announce(announcement(selected));
    showCard(selected);
  };
  render(store.get());
  store.subscribe(render);
}
