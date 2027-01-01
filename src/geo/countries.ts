import type { Feature, Geometry } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

export type CountryProperties = { ISO_A3_EH: string; NAME_FR: string };
export type Country = {
  iso3: string;
  nameFr: string;
  feature: Feature<Geometry, CountryProperties>;
};

export const GEO_URL = `${import.meta.env.BASE_URL}geo/world-50m.topo.json`;

const ISO3 = /^[A-Z]{3}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseCountries(input: unknown): Country[] {
  if (
    !isRecord(input) ||
    input.type !== "Topology" ||
    !isRecord(input.objects)
  ) {
    throw new Error("Invalid geodata: not a TopoJSON topology");
  }
  const topology = input as unknown as Topology;
  const layers = Object.values(topology.objects);
  const layer = layers[0];
  if (layers.length !== 1 || layer?.type !== "GeometryCollection") {
    throw new Error("Invalid geodata: expected a single GeometryCollection");
  }
  const collection = feature(topology, layer as GeometryCollection);
  return collection.features.map((f) => {
    const props = f.properties as Partial<CountryProperties> | null;
    const iso3 = props?.ISO_A3_EH;
    const nameFr = props?.NAME_FR;
    if (typeof iso3 !== "string" || !ISO3.test(iso3)) {
      throw new Error(`Invalid geodata: bad ISO3 ${JSON.stringify(iso3)}`);
    }
    if (typeof nameFr !== "string" || nameFr.trim() === "") {
      throw new Error(`Invalid geodata: empty NAME_FR for ${iso3}`);
    }
    return {
      iso3,
      nameFr,
      feature: f as Feature<Geometry, CountryProperties>,
    };
  });
}

export function indexByIso3(
  countries: readonly Country[],
): Map<string, Country> {
  const index = new Map<string, Country>();
  for (const c of countries) {
    if (index.has(c.iso3))
      throw new Error(`Duplicate ISO3 in geodata: ${c.iso3}`);
    index.set(c.iso3, c);
  }
  return index;
}

export async function loadCountries(
  url: string = GEO_URL,
  fetchFn: typeof fetch = fetch,
): Promise<Country[]> {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`Geodata request failed: HTTP ${res.status}`);
  return parseCountries(await res.json());
}
