import type { Country } from "../geo/countries.ts";
import type { CountryProfile } from "../schema/profile.ts";
import { specialtyText } from "../text/specialty.ts";
import { type Fact, renderFactValue } from "./fact.ts";
import { daysSince } from "./format.ts";
import { loadProfile } from "./profile.ts";

export const STALE_BANNER_DAYS = 180;
export const STALE_BANNER_TEXT = "Données potentiellement obsolètes";

export type PanelOptions = {
  load?: (iso3: string) => Promise<CountryProfile>;
  today?: () => Date;
};

export type Panel = { show(country: Country | null): Promise<void> };

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderProfile(profile: CountryProfile, today: Date): HTMLElement[] {
  const nodes: HTMLElement[] = [el("h2", profile.nameFr)];

  const age = daysSince(profile.generatedAt, today);
  if (age > STALE_BANNER_DAYS) {
    const banner = el(
      "p",
      `${STALE_BANNER_TEXT} : fiche générée il y a plus de ${STALE_BANNER_DAYS} jours.`,
    );
    banner.setAttribute("role", "status");
    banner.className = "stale-banner";
    nodes.push(banner);
  }

  const fact = (id: string, label: string, f: Fact, codePrefix?: string) =>
    renderFactValue(f, {
      id,
      label,
      today,
      ...(codePrefix === undefined ? {} : { codePrefix }),
    });

  const { economy: e, politics: p } = profile;
  const specialty = el("p", specialtyText(profile));
  specialty.setAttribute("data-specialty", "");
  const specialtyNote = el(
    "p",
    "Phrase générée automatiquement à partir des données sourcées ci-dessous.",
  );
  specialtyNote.className = "specialty-note";

  nodes.push(
    el("h3", "Économie"),
    specialty,
    specialtyNote,
    fact("economy.gdp", "PIB", e.gdp),
    fact("economy.population", "Population", e.population),
    fact("economy.exportsGoods", "Exportations de biens", e.exportsGoods),
    fact("economy.importsGoods", "Importations de biens", e.importsGoods),
    fact(
      "economy.topExports",
      "Principaux produits exportés",
      e.topExports,
      "HS",
    ),
    fact(
      "economy.topImports",
      "Principaux produits importés",
      e.topImports,
      "HS",
    ),
    fact("economy.exportPartners", "Principaux clients", e.exportPartners),
    fact("economy.importPartners", "Principaux fournisseurs", e.importPartners),
    fact(
      "economy.sectorShares.agri",
      "Agriculture (part du PIB)",
      e.sectorShares.agri,
    ),
    fact(
      "economy.sectorShares.industry",
      "Industrie (part du PIB)",
      e.sectorShares.industry,
    ),
    fact(
      "economy.sectorShares.services",
      "Services (part du PIB)",
      e.sectorShares.services,
    ),
  );
  if (p) {
    nodes.push(
      el("h3", "Politique"),
      fact("politics.regime", "Régime politique", p.regime),
      fact(
        "politics.constitutionalForm",
        "Forme constitutionnelle",
        p.constitutionalForm,
      ),
      fact("politics.headOfState", "Chef de l'État", p.headOfState),
      fact(
        "politics.headOfGovernment",
        "Chef du gouvernement",
        p.headOfGovernment,
      ),
    );
  }
  return nodes;
}

export function createPanel(
  host: HTMLElement,
  options: PanelOptions = {},
): Panel {
  const load = options.load ?? ((iso3: string) => loadProfile(iso3));
  const today = options.today ?? (() => new Date());
  let token = 0;

  return {
    async show(country) {
      const mine = ++token;
      host.replaceChildren();
      if (country === null) {
        host.append(el("p", "Sélectionnez un pays sur la carte."));
        return;
      }
      host.append(el("h2", country.nameFr), el("p", "Chargement de la fiche…"));
      try {
        const profile = await load(country.iso3);
        if (mine !== token) return;
        host.replaceChildren(...renderProfile(profile, today()));
      } catch {
        if (mine !== token) return;
        host.replaceChildren(
          el("h2", country.nameFr),
          el("p", "Fiche indisponible pour ce pays."),
        );
      }
    },
  };
}
