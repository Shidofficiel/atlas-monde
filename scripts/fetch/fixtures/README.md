# Fixtures des fetchers

Réponses réelles des API publiques, enregistrées le 2027-01-02, jamais inventées. Seul le volume est réduit :

- `worldbank-*.json` : réponse brute de `https://api.worldbank.org/v2/country/<ISO3>/indicator/<ID>?format=json&per_page=30`, tableau de lignes réduit aux 6 premières années (l'en-tête est celui de la réponse complète). `worldbank-agri-usa-null-latest.json` a une valeur nulle pour 2025.
- `imf-ngdpd.json`, `imf-lp.json` : réponse de `https://www.imf.org/external/datamapper/api/v1/<ID>/FRA`, réduite à FRA et CHE et aux années 2019 et suivantes (l'API renvoie tous les pays).
- `imf-indicators.json` : réponse de `https://www.imf.org/external/datamapper/api/v1/indicators`, réduite à `NGDPD`, `LP` et `rgc` (unité nulle, cas réel).

Les tests ne font aucun appel réseau : `fetch` est injecté.

Exception : la réponse d'erreur de la Banque mondiale (HTTP 200 avec un tableau `message`) est écrite à la main dans `worldbank.test.ts`, d'après le format documenté de l'API (`[{"message":[{"id","key","value"}]}]`).

- `owid-political-regime.csv` : réponse de `https://ourworldindata.org/grapher/political-regime.csv?v=1&csvType=full&useColumnShortNames=true`, réduite à la France, la Suisse, le Maroc et les États-Unis, années 2020 à 2025 (en-tête inchangé).
- `owid-metadata.json` : réponse de `https://ourworldindata.org/grapher/political-regime.metadata.json?v=1&csvType=full&useColumnShortNames=true`, réduite aux champs `chart.title`, `chart.citation`, `chart.originalChartUrl`, `dateDownloaded` et à six champs de `columns.regime_row_owid`.
- `wikidata-fra.json`, `wikidata-che.json` : réponses complètes, non réduites, de `wikidataQueryUrl("FRA")` et `wikidataQueryUrl("CHE")` (voir `scripts/fetch/wikidata.ts`), enregistrées le 2027-01-02 avec le User-Agent générique du dépôt.

Les tests `wikidata.test.ts` et `owid.test.ts` modifient parfois une copie de ces réponses en mémoire (supprimer des libellés, un pays) pour tester un refus ; les fichiers eux-mêmes ne sont jamais retouchés.

- `vdem-table1-page15.txt` : sortie, sans aucun retouche, de `pdftotext -layout -f 15 -l 15` sur le Democracy Report 2026 de V-Dem (https://www.v-dem.net/documents/75/V-Dem_Institute_Democracy_Report_2026_lowres.pdf, SHA-256 `ac69482d…2dfadc21`), enregistrée le 2027-01-02. C'est la page du tableau 1 en entier (179 lignes), avec les symboles de flèche (caractères privés U+F0xx) et la coquille « Nicaraqua » telle qu'imprimée.
- `owid-political-regime-2025.csv` : même réponse OWID que ci-dessus, réduite à l'année 2025 (179 entités, en-tête inchangé).
- `batch-*.json` (Comtrade, enregistrés le 2027-01-02) : réponses réelles des appels par lots de `comtrade-query.ts` (plusieurs déclarants et `flowCode=X,M` dans un appel). Totaux de FRA et USA pour 2025 (4 lignes) et 2026 (réponse vide), produits AG2 de FRA et USA (388 lignes, réponse complète), partenaires de FRA et USA réduits au total mondial, aux agrégats non nuls et aux 7 plus gros pays de chaque sens. L'API coupe une réponse à 500 lignes sans erreur (`count` vaut alors 500, observé pour 3 déclarants en AG2) : pour rester légers, les tests abaissent `rowLimit` jusqu'à la taille d'une vraie réponse enregistrée.
- `replayAnyReporter` (`comtrade-fixtures.ts`) rejoue les lignes enregistrées de FRA en changeant seulement le code du déclarant demandé : il sert à compter les appels et tester la reprise sur 10 pays, jamais à vérifier une valeur.
