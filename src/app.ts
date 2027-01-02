import { parseHash, watchHash, writeHash } from "./app/hash.ts";
import { createShell } from "./app/shell.ts";
import { createStore } from "./app/store.ts";
import { type CardOptions, createCard } from "./card/card.ts";
import { createFlowModelSelector, type Flow } from "./flows/model.ts";
import { type Country, indexByIso3 } from "./geo/countries.ts";
import { createMap } from "./map/map.ts";
import { restoreMinimalMotion } from "./motion.ts";
import "./styles/base.css";
import "./styles/card.css";
import "./styles/flows.css";
import "./styles/map.css";
import "./styles/search.css";
import "./styles/shell.css";
import "./styles/term.css";
import "./styles/tokens.css";
import type { CountryProfile } from "./schema/profile.ts";
import { NO_WITHHELD, type Withheld } from "./schema/withheld.ts";
import { noFicheMessage } from "./text/withheld.ts";
import { createMotionToggle } from "./ui/motion-toggle.ts";
import { createSearch } from "./ui/search.ts";

type State = {
  selected: string | null;
  /** ISO3 des pays avec fiche ; `null` quand on ne le sait pas. */
  coverage: ReadonlySet<string> | null;
  /** La fiche du pays choisi, une fois chargée. */
  profile: CountryProfile | null;
  /** Le sens des flèches : ventes ou achats. */
  flow: Flow;
  /** Partenaire mis en avant (survol d'une flèche ou d'une ligne de la fiche). */
  highlight: string | null;
};

/** Durée du message d'un pays retenu : une phrase, une date et un lien à lire. */
const WITHHELD_TOAST_MS = 10_000;

export type AppOptions = {
  coverage?: ReadonlySet<string> | null;
  /** Les pays vérifiés et retenus, avec leur raison sourcée. */
  withheld?: Withheld;
  card?: CardOptions;
};

export function mountApp(
  root: HTMLElement,
  countries: readonly Country[] = [],
  {
    coverage = null,
    withheld = NO_WITHHELD,
    card: cardOptions = {},
  }: AppOptions = {},
): void {
  const store = createStore<State>({
    selected: null,
    coverage,
    profile: null,
    flow: "sells",
    highlight: null,
  });
  restoreMinimalMotion();
  const {
    mapHost,
    card,
    flowToggle,
    toast,
    legend,
    flowsLegend,
    topbar,
    bordersLine,
  } = createShell(root, {
    search: createSearch({
      countries,
      coverage: () => store.get().coverage,
      withheld: () => withheld,
      onChoose: openCountry,
    }),
    coverageCount: coverage?.size ?? null,
    onCloseCard: closeCard,
    onFlowChange: (flow) => store.set({ flow, highlight: null }),
  });

  const cardContent = createCard(card.body, {
    ...cardOptions,
    onProfile: (profile) => store.set({ profile }),
    onFlowHighlight: (highlight) => store.set({ highlight }),
  });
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
    else store.set({ selected, profile: null });
  };
  const notifyUnavailable = (iso3: string): void => {
    const name = byIso3.get(iso3)?.nameFr ?? iso3;
    const entry = withheld.get(iso3);
    // Une raison sourcée se lit plus lentement qu'un simple « pas encore ».
    toast.show(
      noFicheMessage(name, entry),
      entry === undefined ? undefined : WITHHELD_TOAST_MS,
    );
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
    onFlowHighlight: (highlight) => store.set({ highlight }),
    onUnavailable: notifyUnavailable,
    // Le zoom vers un pays garde ses flèches hors de ces zones.
    obstacles: () =>
      [topbar, card.element, legend, bordersLine]
        .filter((element) => !element.hidden)
        .map((element) => element.getBoundingClientRect()),
    extraControls: [createMotionToggle()],
  });

  const flowModel = createFlowModelSelector(map.hasShape);

  function closeCard(): void {
    const { selected } = store.get();
    store.set({ selected: null, profile: null });
    if (selected !== null) map.focusCountry(selected);
  }

  let shownCard: string | null | undefined;
  let drawnFlows: ReturnType<typeof flowModel> = null;
  const render = (state: State): void => {
    const { selected, coverage, highlight } = state;
    map.setCoverage(coverage, withheld);
    map.select(selected);
    card.setOpen(selected !== null);
    card.announce(announcement(selected));
    // Le survol d'une flèche change l'état sans changer de pays : la fiche ne se recharge pas.
    if (selected !== shownCard) {
      shownCard = selected;
      showCard(selected);
    }
    const flows = flowModel(state);
    // Les flèches de l'ancien modèle ont disparu sans « sortie » du pointeur : plus rien n'est survolé.
    if (flows !== drawnFlows) {
      drawnFlows = flows;
      if (highlight !== null) {
        store.set({ highlight: null }); // ce `set` relance `render` avec l'état à jour
        return;
      }
    }
    // La légende d'abord : le zoom que lance `setFlows` mesure sa taille.
    flowsLegend.update(flows);
    map.setFlows(flows, highlight);
    cardContent.setFlows(flows);
    flowToggle.update(flows?.flow ?? null);
  };
  render(store.get());
  store.subscribe(render);
  // Seul un changement de pays écrit l'adresse. Sinon, une fiche qui finit de charger juste après
  // un retour arrière (adresse déjà reculée, `hashchange` pas encore reçu) remettrait l'ancien pays.
  let hashedCountry = store.get().selected;
  store.subscribe(({ selected }) => {
    if (selected === hashedCountry) return;
    hashedCountry = selected;
    writeHash(selected);
  });
  /** Un lien (collé, retour arrière) : on ouvre ce pays, ou on ferme la fiche si le lien est vide. */
  const followLink = (iso3: string | null): void => {
    if (iso3 === store.get().selected) return;
    if (iso3 === null) {
      store.set({ selected: null });
      return;
    }
    openCountry(iso3);
    // Un pays sans fiche est refusé : l'adresse redit alors ce qui est vraiment ouvert.
    if (store.get().selected !== iso3) {
      writeHash(store.get().selected, { replace: true });
    }
  };
  watchHash(followLink);
  const linked = parseHash(location.hash);
  if (linked !== null) followLink(linked);
}
