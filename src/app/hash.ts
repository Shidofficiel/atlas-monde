const ISO3_HASH = /^#([A-Za-z]{3})$/;

/** Le code ISO3 d'un lien `#FRA`, ou `null` si le hash est vide ou invalide. */
export function parseHash(hash: string): string | null {
  return ISO3_HASH.exec(hash)?.[1]?.toUpperCase() ?? null;
}

/**
 * Met le pays choisi dans l'adresse (`#FRA`), ou l'enlève avec `null`.
 * Chaque choix ajoute une entrée d'historique : le bouton retour revient au pays précédent.
 */
export function writeHash(iso3: string | null): void {
  if (parseHash(location.hash) === iso3) return;
  const url =
    iso3 === null
      ? `${location.pathname}${location.search}`
      : `${location.pathname}${location.search}#${iso3}`;
  history.pushState(null, "", url);
}

/**
 * Appelle `onChange` quand l'adresse change (retour, lien collé) : avec le code ISO3,
 * ou `null` si le hash est vide. Un hash invalide est ignoré. Renvoie la fonction d'arrêt.
 */
export function watchHash(onChange: (iso3: string | null) => void): () => void {
  const listener = (): void => {
    const iso3 = parseHash(location.hash);
    if (iso3 !== null || location.hash === "") onChange(iso3);
  };
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
