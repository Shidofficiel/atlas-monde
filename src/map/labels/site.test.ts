import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCountries } from "../../geo/countries.ts";
import { createProjection } from "../projection.ts";
import { type LabelSite, labelSite } from "./site.ts";

const countries = parseCountries(
  JSON.parse(readFileSync(resolve("public/geo/world-50m.topo.json"), "utf8")),
);
const projection = createProjection(countries);

function siteOf(iso3: string): LabelSite {
  const country = countries.find((c) => c.iso3 === iso3);
  const site = country && labelSite(country, projection);
  if (!site) throw new Error(`${iso3} sans étiquette`);
  return site;
}

/** Longitude et latitude de l'ancre d'un pays. */
function placeOf(iso3: string): [number, number] {
  const place = projection.invert?.(siteOf(iso3).anchor);
  if (!place) throw new Error("projection non inversible");
  return place;
}

describe("labelSite", () => {
  it("nomme la France métropolitaine, pas la Guyane", () => {
    const [longitude, latitude] = placeOf("FRA");
    expect(longitude).toBeGreaterThan(-5);
    expect(longitude).toBeLessThan(8);
    expect(latitude).toBeGreaterThan(42);
    expect(latitude).toBeLessThan(51);
  });

  it("nomme les États-Unis continentaux, pas l'Alaska", () => {
    const [longitude, latitude] = placeOf("USA");
    expect(longitude).toBeGreaterThan(-125);
    expect(longitude).toBeLessThan(-67);
    expect(latitude).toBeGreaterThan(25);
    expect(latitude).toBeLessThan(49);
  });

  it("garde l'ancre dans la boîte du plus grand polygone", () => {
    for (const country of countries) {
      const site = labelSite(country, projection);
      if (!site) continue;
      const [x, y] = site.anchor;
      expect(x, country.iso3).toBeGreaterThanOrEqual(site.bounds.x0);
      expect(x, country.iso3).toBeLessThanOrEqual(site.bounds.x1);
      expect(y, country.iso3).toBeGreaterThanOrEqual(site.bounds.y0);
      expect(y, country.iso3).toBeLessThanOrEqual(site.bounds.y1);
    }
  });

  it("calcule les 240 ancres sans ralentir le démarrage", () => {
    // Un poste chargé ralentit une mesure isolée (une pause du ramasse-miettes suffit) :
    // on garde la meilleure de 5, qui ne change qu'avec le coût réel du calcul (environ 30 ms).
    const runs = Array.from({ length: 5 }, () => {
      const start = performance.now();
      for (const country of countries) labelSite(country, projection);
      return performance.now() - start;
    });
    expect(Math.min(...runs)).toBeLessThan(1000);
  });
});
