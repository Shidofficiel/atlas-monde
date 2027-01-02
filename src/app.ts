import { parseHash, watchHash, writeHash } from "./app/hash.ts";
import { createStore } from "./app/store.ts";
import { type CardOptions, createCard } from "./card/card.ts";
import { el } from "./dom.ts";
import { type Country, indexByIso3 } from "./geo/countries.ts";
import { createMap } from "./map/map.ts";
import "./styles/base.css";
import "./styles/card.css";
import "./styles/map.css";
import "./styles/search.css";
import "./styles/shell.css";
import "./styles/term.css";
import "./styles/tokens.css";
import { createBordersLine } from "./ui/borders-line.ts";
import { createCardFrame } from "./ui/card-frame.ts";
import { createLegend } from "./ui/legend.ts";
import { createSearch } from "./ui/search.ts";
import { createToast } from "./ui/toast.ts";
import { createTopbar } from "./ui/topbar.ts";

type State = {
  selected: string | null;
  /** ISO3 des pays avec fiche ; `null` quand on ne le sait pas. */
  coverage: ReadonlySet<string> | null;
};

export type AppOptions = {
  coverage?: ReadonlySet<string> | null;
  card?: CardOptions;
};

export function mountApp(
  root: HTMLElement,
  countries: readonly Country[] = [],
  { coverage = null, card: cardOptions = {} }: AppOptions = {},
): void {
  const store = createStore<State>({ selected: null, coverage });
  const mapHost = el("main", undefined, { class: "map-host" });
  const card = createCardFrame({ onClose: closeCard });
  const toast = createToast();
  root.replaceChildren(
    createTopbar(
      createSearch({
        countries,
        coverage: () => store.get().coverage,
        onChoose: openCountry,
      }),
    ),
    mapHost,
    card.element,
    card.status,
    createLegend(),
    createBordersLine(),
    toast.element,
  );

  const cardContent = createCard(card.body, cardOptions);
  const byIso3 = indexByIso3(countries);
  const announcement = (selected: string | null): string => {
    const country = selected === null ? undefined : byIso3.get(selected);
    return country ? `Fiche ouverte : ${country.nameFr}` : "";
  };
  const showCard = (selected: string | null): void => {
    const country = selected === null ? null : (byIso3.get(selected) ?? null);
    void cardContent.show(country);
  };
  const selectCountry = (selected: string | null): void => {
    // Re-choisir le pays déjà ouvert relance le chargement de sa fiche.
    if (selected === store.get().selected) showCard(selected);
    else store.set({ selected });
  };
  const notifyUnavailable = (iso3: string): void => {
    const name = byIso3.get(iso3)?.nameFr ?? iso3;
    toast.show(`Pas encore de données pour ${name}`);
  };
  /** Recherche ou lien direct : même chemin qu'un clic sur la carte. */
  function openCountry(iso3: string): void {
    if (!byIso3.has(iso3)) return;
    const { coverage } = store.get();
    if (coverage === null || coverage.has(iso3)) selectCountry(iso3);
    else notifyUnavailable(iso3);
  }
  const map = createMap(mapHost, countries, {
    onSelect: selectCountry,
    onUnavailable: notifyUnavailable,
  });

  function closeCard(): void {
    const { selected } = store.get();
    store.set({ selected: null });
    if (selected !== null) map.focusCountry(selected);
  }

  const render = ({ selected, coverage }: State): void => {
    map.setCoverage(coverage);
    map.select(selected);
    card.setOpen(selected !== null);
    card.announce(announcement(selected));
    showCard(selected);
  };
  render(store.get());
  store.subscribe(render);
  store.subscribe(({ selected }) => writeHash(selected));
  watchHash((iso3) => {
    if (iso3 === store.get().selected) return;
    if (iso3 === null) store.set({ selected: null });
    else openCountry(iso3);
  });
  const linked = parseHash(location.hash);
  if (linked !== null) openCountry(linked);
}
