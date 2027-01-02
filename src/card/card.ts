import { el } from "../dom.ts";
import type { Country } from "../geo/countries.ts";
import type { CountryProfile } from "../schema/profile.ts";
import { daysSince } from "../text/format.ts";
import { renderDetails } from "./details.ts";
import { renderHeadline } from "./headline.ts";
import { loadProfile } from "./load-profile.ts";

export const STALE_BANNER_DAYS = 180;
export const STALE_BANNER_TEXT = "Données potentiellement obsolètes";

export type CardOptions = {
  load?: (iso3: string) => Promise<CountryProfile>;
  today?: () => Date;
};

export type Card = { show(country: Country | null): Promise<void> };

function staleBanner(): HTMLElement {
  return el(
    "p",
    `${STALE_BANNER_TEXT} : fiche générée il y a plus de ${STALE_BANNER_DAYS} jours.`,
    { role: "status", class: "stale-banner" },
  );
}

function renderProfile(profile: CountryProfile, today: Date): HTMLElement[] {
  const isStale = daysSince(profile.generatedAt, today) > STALE_BANNER_DAYS;
  return [
    el("h2", profile.nameFr),
    ...(isStale ? [staleBanner()] : []),
    renderHeadline(profile),
    renderDetails(profile, today),
  ];
}

/** Remplit `host` avec la fiche du pays choisi : chiffres clés d'abord, détails repliés ensuite. */
export function createCard(host: HTMLElement, options: CardOptions = {}): Card {
  const load = options.load ?? ((iso3: string) => loadProfile(iso3));
  const today = options.today ?? (() => new Date());
  let latestRequest = 0;

  return {
    async show(country) {
      const request = ++latestRequest;
      host.replaceChildren();
      if (country === null) return;
      host.append(el("h2", country.nameFr), el("p", "Chargement de la fiche…"));
      try {
        const profile = await load(country.iso3);
        if (request !== latestRequest) return;
        host.replaceChildren(...renderProfile(profile, today()));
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
