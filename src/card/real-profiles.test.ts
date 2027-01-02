// Vérifie la fiche courte sur les vraies fiches versionnées, pas sur une fiche de test.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type CountryProfile, countryProfile } from "../schema/profile.ts";
import { present, visibleText } from "../testing.ts";
import {
  formatApproxMeasure,
  formatDateFr,
  formatPercent,
} from "../text/format.ts";
import { createCard } from "./card.ts";

const PROFILES_DIR = "public/data/countries";
const TODAY = new Date("2027-01-02T00:00:00Z");

const profiles = readdirSync(PROFILES_DIR)
  .filter((name) => /^[A-Z]{3}\.json$/.test(name))
  .map((name) =>
    countryProfile.parse(
      JSON.parse(readFileSync(`${PROFILES_DIR}/${name}`, "utf8")),
    ),
  );

async function renderCard(profile: CountryProfile): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  const card = createCard(host, {
    load: () => Promise.resolve(profile),
    today: () => TODAY,
  });
  await card.show({
    iso3: profile.iso3,
    nameFr: profile.nameFr,
    feature: {},
  } as never);
  return host;
}

const must = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`introuvable : ${selector}`);
  return found;
};

/** Tout nombre de la vue courte doit être une valeur de la fiche, mise en forme ; on les retire un à un. */
function numbersLeftOver(profile: CountryProfile, shortText: string): string[] {
  const { economy, politics } = profile;
  const facts = [
    ...Object.values(economy).filter((f) => "kind" in f),
    ...Object.values(politics),
  ];
  const allowed = new Set<string>();
  for (const list of [
    economy.topExports,
    economy.topImports,
    economy.exportPartners,
    economy.importPartners,
  ]) {
    for (const item of present(list).items)
      allowed.add(formatPercent(item.sharePct));
  }
  allowed.add(formatApproxMeasure(economy.gdp.value, economy.gdp.unit));
  allowed.add(
    formatApproxMeasure(economy.population.value, economy.population.unit),
  );
  for (const fact of facts) allowed.add(String(present(fact).refYear));
  for (const leader of [politics.headOfState, politics.headOfGovernment]) {
    allowed.add(formatDateFr(leader.retrievedAt));
  }
  // Les plus longs d'abord : « 12,1 % » ne doit pas manger le début de « 112,1 % ».
  let rest = shortText.replace(/\s/g, " ");
  for (const value of [...allowed].sort((a, b) => b.length - a.length)) {
    rest = rest.replaceAll(value.replace(/\s/g, " "), " ");
  }
  return rest.match(/\d+/g) ?? [];
}

describe("fiche courte, sur les 10 vraies fiches", () => {
  it("il y a bien 10 fiches", () => {
    expect(profiles).toHaveLength(10);
  });

  it.each(profiles.map((p) => [p.iso3, p] as const))(
    "%s : chaque nombre de la vue courte est une valeur de la fiche, mise en forme",
    async (_iso3, profile) => {
      const host = await renderCard(profile);
      const leftOver = numbersLeftOver(
        profile,
        visibleText(must(host, "[data-short]")),
      );
      expect(leftOver).toEqual([]);
    },
  );

  it.each(profiles.map((p) => [p.iso3, p] as const))(
    "%s : 15 faits, chacun avec source https, année, date de récupération et fiabilité, partie repliée comprise",
    async (_iso3, profile) => {
      const host = await renderCard(profile);
      const facts = [...host.querySelectorAll("[data-fact]")];
      expect(facts).toHaveLength(15);
      for (const fact of facts) {
        expect(must(fact, "a[data-source]").getAttribute("href")).toMatch(
          /^https:\/\//,
        );
        expect(must(fact, "[data-ref-year]").textContent).toMatch(/^\d{4}$/);
        expect(must(fact, "[data-retrieved]").textContent).toMatch(
          /^\d{2}\/\d{2}\/\d{4}$/,
        );
        expect(fact.querySelector("[data-confidence]")).not.toBeNull();
      }
    },
  );

  it.each(profiles.map((p) => [p.iso3, p] as const))(
    "%s : chaque valeur de la vue courte renvoie à un fait sourcé des détails",
    async (_iso3, profile) => {
      const host = await renderCard(profile);
      const refs = [...host.querySelectorAll("[data-short] [data-fact-ref]")];
      expect(refs.length).toBeGreaterThanOrEqual(8);
      for (const ref of refs) {
        const id = ref.getAttribute("data-fact-ref");
        expect(
          host.querySelector(`details [data-fact="${id}"]`),
          String(id),
        ).not.toBeNull();
      }
    },
  );

  it.each(profiles.map((p) => [p.iso3, p] as const))(
    "%s : « PIB », « SH », « recoupement » et « nes » n'apparaissent que dans un terme",
    async (_iso3, profile) => {
      const host = await renderCard(profile);
      for (const term of host.querySelectorAll(".term")) term.remove();
      const bare = host.textContent ?? "";
      expect(bare).not.toMatch(/\bPIB\b/);
      expect(bare).not.toMatch(/\bSH\b/);
      expect(bare).not.toMatch(/recoupement/i);
      expect(bare).not.toMatch(/\bnes\b/);
    },
  );

  it.each(profiles.map((p) => [p.iso3, p] as const))(
    "%s : data-confidence de chaque fait est celui de la fiche",
    async (_iso3, profile) => {
      const host = await renderCard(profile);
      const { economy, politics } = profile;
      const expected = new Map<string, string>([
        ["economy.gdp", economy.gdp.confidence],
        ["economy.exportPartners", present(economy.exportPartners).confidence],
        ["politics.regime", politics.regime.confidence],
      ]);
      for (const [id, confidence] of expected) {
        const badge = must(host, `[data-fact="${id}"] [data-confidence]`);
        expect(badge.getAttribute("data-confidence")).toBe(confidence);
      }
    },
  );
});

describe("fiche courte, alertes sur les vraies fiches", () => {
  const byIso3 = (iso3: string): CountryProfile => {
    const found = profiles.find((p) => p.iso3 === iso3);
    if (!found) throw new Error(`fiche ${iso3} absente`);
    return found;
  };

  it("ZAF : le PIB en désaccord est signalé dans la vue courte", async () => {
    const host = await renderCard(byIso3("ZAF"));
    expect(visibleText(must(host, '[data-short] [data-size="gdp"]'))).toContain(
      "Sources en désaccord",
    );
  });

  it("MAR : les clients dont la fiabilité est faible sont signalés dans la vue courte", async () => {
    const host = await renderCard(byIso3("MAR"));
    expect(
      must(
        host,
        '[data-short] [data-figure="sells-partners"] [data-flag="faible"]',
      ),
    ).not.toBeNull();
  });

  it("SAU : la moitié des ventes sans pays précis est signalée dans la vue courte", async () => {
    const host = await renderCard(byIso3("SAU"));
    expect(
      visibleText(
        must(
          host,
          '[data-short] [data-figure="sells-partners"] [data-flag="hors-classement"]',
        ),
      ),
    ).toContain("n'est pas rattachée à un pays");
  });

  it("FRA : aucune alerte de fiabilité dans la vue courte", async () => {
    const host = await renderCard(byIso3("FRA"));
    expect(host.querySelector('[data-short] [data-flag="faible"]')).toBeNull();
  });
});
