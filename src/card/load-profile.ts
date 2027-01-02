import {
  type CountryProfile,
  countryProfile,
  PROFILE_SCHEMA_VERSION,
} from "../schema/profile.ts";

/** La version du format d'une fiche lue telle quelle, ou `undefined` si elle n'en annonce pas. */
function versionOf(json: unknown): unknown {
  return typeof json === "object" && json !== null && "schemaVersion" in json
    ? json.schemaVersion
    : undefined;
}

/**
 * Charge `data/countries/<iso3>.json` et le valide avec Zod. Une fiche d'un autre format que
 * celui que l'on sait lire est refusée tout de suite : « fiche indisponible », jamais à moitié lue.
 */
export async function loadProfile(
  iso3: string,
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<CountryProfile> {
  const res = await fetchFn(`${base}data/countries/${iso3}.json`);
  if (!res.ok) throw new Error(`Fiche ${iso3} : HTTP ${res.status}`);
  const json: unknown = await res.json();
  const version = versionOf(json);
  if (version !== PROFILE_SCHEMA_VERSION) {
    throw new Error(
      `Fiche ${iso3} : fiche indisponible, format ${String(version ?? "sans version")} (seul le format ${PROFILE_SCHEMA_VERSION} est lu)`,
    );
  }
  const profile = countryProfile.parse(json);
  if (profile.iso3 !== iso3) {
    throw new Error(`Fiche ${iso3} : le fichier décrit ${profile.iso3}`);
  }
  return profile;
}
