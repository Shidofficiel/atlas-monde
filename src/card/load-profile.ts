import { type CountryProfile, countryProfile } from "../schema/profile.ts";

/** Charge `data/countries/<iso3>.json` et le valide avec Zod. */
export async function loadProfile(
  iso3: string,
  fetchFn: typeof fetch = fetch,
  base: string = import.meta.env.BASE_URL,
): Promise<CountryProfile> {
  const res = await fetchFn(`${base}data/countries/${iso3}.json`);
  if (!res.ok) throw new Error(`Fiche ${iso3} : HTTP ${res.status}`);
  const profile = countryProfile.parse(await res.json());
  if (profile.iso3 !== iso3) {
    throw new Error(`Fiche ${iso3} : le fichier décrit ${profile.iso3}`);
  }
  return profile;
}
