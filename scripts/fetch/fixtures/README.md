# Fixtures des fetchers

Réponses réelles des API publiques, enregistrées le 2027-01-02, jamais inventées. Seul le volume est réduit :

- `worldbank-*.json` : réponse brute de `https://api.worldbank.org/v2/country/<ISO3>/indicator/<ID>?format=json&per_page=30`, tableau de lignes réduit aux 6 premières années (l'en-tête est celui de la réponse complète). `worldbank-agri-usa-null-latest.json` a une valeur nulle pour 2025.
- `imf-ngdpd.json`, `imf-lp.json` : réponse de `https://www.imf.org/external/datamapper/api/v1/<ID>/FRA`, réduite à FRA et CHE et aux années 2019 et suivantes (l'API renvoie tous les pays).
- `imf-indicators.json` : réponse de `https://www.imf.org/external/datamapper/api/v1/indicators`, réduite à `NGDPD`, `LP` et `rgc` (unité nulle, cas réel).

Les tests ne font aucun appel réseau : `fetch` est injecté.

Exception : la réponse d'erreur de la Banque mondiale (HTTP 200 avec un tableau `message`) est écrite à la main dans `worldbank.test.ts`, d'après le format documenté de l'API (`[{"message":[{"id","key","value"}]}]`).
