# Decisions

Short log of choices that aren't obvious from the code. Newest first. One entry is about 3 lines.

## 2027-01-02: liens morts et audit hebdomadaire (T9)

- **Why:** `scripts/check-links.ts` vérifie les liens affichés à l'utilisateur (toutes les clés `*Url` du registre et des fiches, sauf `queryUrl`) ; les URL d'API sont exercées par `data:refresh` et Comtrade répond 429 à un rythme soutenu. 404, 410 et DNS (ENOTFOUND) échouent ; 429, 5xx et délais dépassés donnent un avertissement après 3 essais ; un 403 n'est un avertissement que pour les préfixes de `BOT_BLOCKED` (`data.worldbank.org/indicator/`, `comtradeplus.un.org/`, `www.imf.org/external/datamapper/` (200 en local, 403 depuis GitHub Actions), pages pour humains qui répondent 403 aux robots), ailleurs c'est un échec. Le contrôle est dans `ci` seulement (réseau), pas dans `check`. L'audit du lundi (`audit.yml`, droits `contents: read` et `issues: write`, `GITHUB_TOKEN` seul) compare `generatedAt` à la date du jour (> 180 j, seuil du bandeau) et relance les liens ; il ouvre une issue (ou commente celle qui est ouverte, label `audit`) et ne casse jamais `main`. Les avertissements seuls n'ouvrent pas d'issue.
- **Rejected:** vérifier les `queryUrl` (429 Comtrade, bruit) ; traiter tout 403 ou 5xx comme un échec (CI instable sur une panne tierce).

## 2027-01-02: politique et dirigeants (T10)

- **Why:** le régime est la classification V-Dem « Regimes of the World » telle que publiée par OWID (`political-regime.csv`, libellés anglais mappés sur les codes 0 à 3 et sur un libellé français) ; on affiche « Selon V-Dem (année) : … », jamais un fait brut. Attention : OWID classe en « autocratie fermée » les années sans élection législative prévue, là où V-Dem code parfois « autocratie électorale » : la série OWID n'est donc pas identique à celle de V-Dem (indiqué dans la note OWID, reprise dans la page Méthodologie en T11). Forme constitutionnelle (P122), chef de l'État (P35) et chef du gouvernement (P6) viennent de Wikidata : on écarte toute déclaration avec date de fin (P582), le rang déprécié, une date de début future, puis on ne garde que le rang préféré s'il existe, sinon tous les rangs normaux (listés avec « ; », triés par libellé pour un build déterministe). Libellé `fr`, à défaut `mul` (le même nom dans toutes les langues, ex. « Emmanuel Macron »), jamais l'anglais : sans libellé, le fetch échoue. Le texte affiché précise « traitée par Our World in Data ». Le chef de l'État est affiché « au <date de récupération> ». `politics` est de nouveau obligatoire dans le schéma. La classe V-Dem et la forme constitutionnelle sont affichées côte à côte avec une mention générique identique pour tous les pays (« sources différentes, sans rapprochement ») : aucun écart n'est expliqué pays par pays. User-Agent générique, sans identifiant personnel. Le registre exige une attribution pour toute licence CC BY.
- **Rejected:** expliquer un écart régime/forme constitutionnelle (choix éditorial, contestable) ; retomber sur le libellé anglais ; filtrer par pays côté OWID (le paramètre `country` est ignoré par le CSV, un seul fichier est téléchargé pour les 10 pays).

## 2027-01-02: build des fiches (T8)

- **Why:** `buildProfile` ne lit que `data/raw` ; l'écart relatif et le statut sont calculés sur la valeur arrondie à 2 décimales (celle qui est stockée et affichée). Un `divergent` exige une note humaine dans `data/editorial-notes.json`, indexée par pays et indicateur, avec l'année et l'écart qu'elle décrit : si les données changent, le build échoue et demande de relire la note (ou de la supprimer si l'écart redevient `ok`). Les notes ne citent que des faits vérifiés (descriptions publiées des indicateurs, requêtes Comtrade) et disent « la cause n'est pas établie » quand elle ne l'est pas. `politics` était optionnel dans le schéma jusqu'à T10 (obligatoire depuis). Les listes classées portent un `excluded` optionnel (agrégats écartés, libellé anglais de la source, part du total, note) pour que « Other Asia, nes » (490, où Taïwan n'est pas publiée à part ; 49,6 % des exportations saoudiennes) reste visible. Les partenaires sans nom Natural Earth gardent leur ISO3. Une liste classée hérite de la confiance `faible` du total de son flux, sinon `moyenne`. `asOf` est la date de récupération la plus récente des snapshots. Aucune fiche n'est écrite si un pays échoue (code de sortie 1).
- **Rejected:** retomber sur une autre année pour recouper (mélange d'années) ; écrire les fiches valides et sauter les autres (fiches d'âges différents) ; deviner la cause d'un écart.

## 2027-01-02: Comtrade, référentiels et exclusions (T7)

- **Why:** `data/ref/hs2-fr.json` reprend les intitulés officiels de la table des matières du SH 2022 en français (OMD), y compris le chapitre 77 réservé, et non des libellés courts inventés. `data/ref/m49-iso3.json` vient de la liste des zones partenaires de Comtrade (codes proches de M49 mais pas identiques : France 251, États-Unis 842) ; Kosovo (412) y est mappé sur KOS, comme dans Natural Earth. Les agrégats (World, Areas nes, soutes, zones franches, regroupements nes) sont exclus du classement mais listés dans `excluded` du snapshot avec leur valeur. Attention : Comtrade range Taïwan dans « Other Asia, nes » (490), donc Taïwan n'apparaît jamais dans les partenaires.
- **Rejected:** fusionner les agrégats dans le classement (faux « partenaires ») ; pas de pause : l'aperçu répond 429 même à un appel toutes les 5 s. Le script attend donc 5 s entre appels et 60 s avant chaque nouvel essai après un 429 (3 essais au plus).

## 2027-01-02: affichage des sources (T5)

- **Why:** le bandeau d'obsolescence compare `generatedAt` à la date du jour (> 180 j) ; chaque fait porte en plus son alerte « donnée ancienne » (`retrievedAt` > 180 j). Le texte du lien de source est l'éditeur du registre `data/sources.json`, importé dans le bundle. Les fiches de test sont fictives (« Pays Fictif »), jamais dans `public/data`.
- **Rejected:** alerte par fait fondée sur `refYear` (les délais de publication normaux la déclencheraient à tort).

## 2027-01-02: Banque mondiale, FMI et recoupement (T6)

- **Why:** le DataMapper du FMI mêle valeurs observées et projections sans les marquer : `alignImf` refuse toute année >= l'année de l'édition du WEO (lue dans `/indicators`, ex. octobre 2026 donne 2025 au plus), prend exactement la `refYear` de la Banque mondiale et convertit les unités (milliards d'USD, millions de personnes ; le fetch échoue si l'unité change). L'API du FMI renvoie tous les pays quel que soit le code demandé : on garde la série du pays. La Banque mondiale répond parfois HTTP 200 avec un message d'erreur : traité comme une erreur. Les snapshots sont écrits tous ensemble après la dernière réponse, jamais en cas d'échec. `crossCheck` ne fait que constater l'écart (`deltaPct` relatif à la source primaire, comme le validateur) ; la `note` d'un `divergent` reste humaine.
- **Rejected:** retomber sur l'année FMI la plus proche (mélange d'années), refuser seulement l'année en cours (le WEO d'octobre 2026 projette 2026 en janvier 2027).

## 2027-01-02: géodonnées Natural Earth 50m, identifiants et exclusion de Biome

- **Why:** `ISO_A3_EH` vaut `-99` pour Kosovo, Somaliland, Chypre du Nord et Siachen : repli sur `ADM0_A3` (KOS, SOL, CYN, KAS, codes non ISO) pour ne pas laisser de trou sur la carte. Les territoires australiens d'outre-mer (même code AUS) sont fusionnés dans l'Australie. L'archive est figée par SHA-256. `public/geo` est exclu de Biome (fichier généré, minifié).
- **Rejected:** supprimer les entités sans ISO3 (trous sur la carte).

## 2027-01-02: règles du validateur (T3)

- **Why:** le validateur recalcule ce qui peut l'être (écart, statut, confiance, tolérance, sources du recoupement) au lieu de croire la fiche ; fraîcheur relative à `generatedAt` (économie et commerce : 3 ans, politique y compris Wikidata : 2 ans, récupération : 30 j), donc déterministe.
- **Rejected:** confiance saisie à la main ; fraîcheur relative à la date du jour (ferait rougir main sans changement de code, c'est le rôle de l'audit hebdomadaire de T9).

## 2027-01-02: actualités reportées après le MVP (T12)

- **Why:** un flux automatique n'est pas vérifiable ; des repères rédigés à la main demandent du temps éditorial.
- **Rejected:** GDELT/RSS automatique (titres agrégés, non vérifiés).

## 2027-01-02: régime politique = V-Dem seul, données dérivées en CC BY-SA 4.0

- **Why:** V-Dem est en CC BY-SA 4.0, ce qui impose la même licence aux données dérivées (`public/data`). Code en MIT.
- **Rejected:** Freedom House (conditions de réutilisation à vérifier), EIU (propriétaire).

## 2027-01-02: frontières contestées = vue par défaut de Natural Earth, avec avertissement

- **Why:** position neutre et documentée, l'avertissement figurera sur la page Méthodologie.
- **Rejected:** vue « point de vue » nationale (ex. FRA).

## 2027-01-02: dépôt public Shidofficiel/atlas-monde

- **Why:** GitHub Pages est gratuit uniquement pour les dépôts publics. Fixe l'URL publique et le `base` Vite.
- **Rejected:** dépôt privé (pas de Pages gratuit).
