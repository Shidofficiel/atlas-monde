import { daysSince } from "../dates.ts";
import { el } from "../dom.ts";
import type { FlowModel } from "../flows/model.ts";
import type { Country } from "../geo/countries.ts";
import type { CountryProfile } from "../schema/profile.ts";
import { renderDetails } from "./details.ts";
import { createFlowsPanel, type FlowsPanel } from "./flows.ts";
import { renderHeadline } from "./headline.ts";
import { loadProfile } from "./load-profile.ts";
import { createTradeRecap, type TradeRecap } from "./recap.ts";

const STALE_BANNER_DAYS = 180;
export const STALE_BANNER_TEXT = "Données potentiellement obsolètes";

export type CardOptions = {
  load?: (iso3: string) => Promise<CountryProfile>;
  today?: () => Date;
  /** Appelé avec la fiche une fois chargée (jamais si elle est indisponible). */
  onProfile?: (profile: CountryProfile) => void;
  /** Le pointeur est sur la ligne d'un partenaire (`iso3`), ou la quitte (`null`). */
  onFlowHighlight?: (iso3: string | null) => void;
};

export type Card = {
  show(country: Country | null): Promise<void>;
  /** Met à jour le panneau des échanges de la fiche ouverte ; `null` le masque. */
  setFlows(model: FlowModel | null): void;
};

function staleBanner(): HTMLElement {
  return el(
    "p",
    `${STALE_BANNER_TEXT} : fiche générée il y a plus de ${STALE_BANNER_DAYS} jours.`,
    { role: "status", class: "stale-banner" },
  );
}

function renderProfile(
  profile: CountryProfile,
  recap: TradeRecap,
  flows: FlowsPanel,
  today: Date,
): HTMLElement[] {
  const isStale = daysSince(profile.generatedAt, today) > STALE_BANNER_DAYS;
  return [
    el("h2", profile.nameFr),
    ...(isStale ? [staleBanner()] : []),
    recap.element,
    renderHeadline(profile),
    flows.element,
    renderDetails(profile, today),
  ];
}

/** Remplit `host` avec la fiche du pays choisi : chiffres clés d'abord, détails repliés ensuite. */
export function createCard(host: HTMLElement, options: CardOptions = {}): Card {
  const load = options.load ?? ((iso3: string) => loadProfile(iso3));
  const today = options.today ?? (() => new Date());
  const flows = createFlowsPanel({
    onHighlight: (iso3) => options.onFlowHighlight?.(iso3),
  });
  const recap = createTradeRecap();
  let latestRequest = 0;
  let flowModel: FlowModel | null = null;
  let shownProfile: CountryProfile | null = null;

  return {
    setFlows(model) {
      // Même modèle : ne rien reconstruire (une pastille ouverte le resterait, le survol ne serait pas coupé).
      if (model === flowModel) return;
      flowModel = model;
      flows.update(model);
      recap.update(shownProfile, model);
    },
    async show(country) {
      const request = ++latestRequest;
      shownProfile = null;
      host.replaceChildren();
      if (country === null) return;
      host.append(el("h2", country.nameFr), el("p", "Chargement de la fiche…"));
      try {
        const profile = await load(country.iso3);
        if (request !== latestRequest) return;
        shownProfile = profile;
        host.replaceChildren(...renderProfile(profile, recap, flows, today()));
        flows.update(flowModel);
        recap.update(profile, flowModel);
        options.onProfile?.(profile);
      } catch {
        if (request !== latestRequest) return;
        host.replaceChildren(
          el("h2", country.nameFr),
          el("p", "Fiche indisponible pour ce pays."),
        );
      }
    },
  };
}
