# Decisions

Short log of choices that aren't obvious from the code. Newest first. One entry is about 3 lines.

## 2027-01-02: noms des pays sur la carte (V7)

- **Why:** l'ancre d'un nom est le centre visuel (`polylabel`, ISC, 2 Ko) du plus grand polygone, calculé une fois au démarrage (environ 35 ms pour 240 pays) : le centroïde tombe hors des archipels et en Guyane pour la France. Les noms sont dans le groupe zoomé mais masqués pendant un zoom, puis replacés à la fin (taille fixe à l'écran, recalcul environ 1 ms). La largeur du texte est estimée (0,6 du corps par caractère) au lieu d'être mesurée : pas de mise en page forcée, et le test de chevauchement reste déterministe. Les noms sont les `NAME_FR` de Natural Earth tels quels, y compris « République populaire de Chine ».
- **Rejected:** `getBBox` sur chaque texte (lecture de la mise en page à chaque zoom) ; un corps de texte qui grossit avec le zoom ; raccourcir les noms à la main (texte non sourcé).

## 2027-01-02: choix humains du plan V2 et frontières de modules (V1)

- **Why:** les 4 décisions du plan V2 sont tranchées. Pays sans fiche : retirés de l'ordre de tabulation, trouvables par la recherche (V10). Frontières : une ligne courte toujours visible, avec un terme qui ouvre le texte complet. Régimes : noms officiels V-Dem gardés, avec une explication simple. Flèches : seulement ce que le pays choisi déclare (5 premiers partenaires), un sens à la fois. V1 ne change rien à l'écran : `src/dom.ts` remplace les 3 copies de `el`, un store central relie `app.ts` à la carte et à la fiche, `map.ts` est découpé en `projection`, `zoom`, `controls` et `layers/countries`, `style.css` en `src/styles/*.css`. `loadCoverage` est posé ici mais branché par V4, qui est son premier consommateur.
- **Rejected:** garder les 240 arrêts de tabulation ; garder le bandeau de frontières ; reformuler les noms de régimes ; dessiner aussi les chiffres « miroir » des partenaires.

## 2027-01-02: pages, base Pages et smoke test (T11)

- **Why:** `base: "/atlas-monde/"` (dépôt public, Pages de projet) ; les chemins `geo/` et `data/` passent par `import.meta.env.BASE_URL` et les liens entre pages sont relatifs (`./`, `methodologie.html`). Les pages Méthodologie et Crédits sont rendues par du TypeScript à partir de `data/sources.json` et de `data/crosscheck.config.json` (tolérances), donc une source ou un seuil ne peut pas manquer à la page ; un test unitaire vérifie que chaque source du registre y figure. Le smoke test Playwright tourne sur le build (`vite preview`, même `base`) dans `ci`, pas dans `check` (navigateur, plus lent) ; la CI installe Chromium avec `npx playwright install --with-deps chromium`. `pages.yml` ne tourne qu'au push sur `main` : droits `contents: read` pour le build, `pages: write` et `id-token: write` pour le seul job de déploiement.
- **Rejected:** pages HTML écrites à la main (liste de sources qui dérive du registre) ; Playwright dans `check` (la barrière rapide reste sans navigateur) ; déploiement depuis une branche `gh-pages` (l'option « workflow » des actions officielles est plus simple et sans branche de plus).

## 2027-01-02: exactitude des dirigeants et du régime (fix/data-accuracy)

- **Chef du gouvernement saoudien.** Wikidata (P6) ne liste que le roi Salmane. Vérifié le 2027-01-02 : l'Agence de presse saoudienne (SPA, agence officielle) désigne le prince Mohammed ben Salmane « Crown Prince and Prime Minister » à la tête du Conseil des ministres du 29 décembre 2026 (https://www.spa.gov.sa/en/N2767400, aussi N2700553 du 13 octobre 2026), et Reuters (27 septembre 2022, via Daily Maverick) rapporte l'ordonnance royale qui l'a nommé. Le libellé français vient de Wikidata (Q6892571). `data/editorial-overrides.json` porte donc une surcharge citée (source `spa`, année 2026, date de récupération, confiance `moyenne`) dont la note dit qu'elle remplace Wikidata. Le build échoue si Wikidata change (la valeur remplacée n'est plus celle attendue) ou si la surcharge ne sert plus : on la relit ou on la supprime. Sa date de récupération redevient trop ancienne au prochain `data:refresh` (30 jours, validateur) : elle doit être revérifiée à ce moment-là. Le chef de l'État reste celui de Wikidata, sans note. Autres pays contrôlés (recherche web, pages récupérées le 2027-01-02) : BRA Lula (élu au second tour du 25 octobre 2026, NPR/AP ; investiture le 5 janvier 2027, même personne), CHN Xi Jinping et Li Qiang (ministère des Affaires étrangères, 28 décembre 2026), FRA Macron et Lecornu (AP, 11 décembre 2026, motions de censure rejetées), IND Murmu et Modi (ANI, 25 décembre 2026), JPN Takaichi (Kantei, décembre 2026), MAR Mohammed VI et El Mansouri (Al Jazeera/AFP, 29 septembre 2026), USA Trump (presse, fin décembre 2026), ZAF Ramaphosa (SAnews, 31 décembre 2026), CHE Conseil fédéral (collège, inchangé). Aucune autre valeur périmée. Non vérifié : les libellés de forme constitutionnelle, repris tels quels de Wikidata (dont « théocratie islamique » pour l'Arabie saoudite, libellé contestable mais non corrigé faute de source primaire tranchant).
- **Régime : l'hypothèse d'un artefact OWID sur le Maroc est infirmée.** OWID classe en autocratie fermée les années sans élection législative prévue (`v2xlg_elecreg`, métadonnées OWID), là où V-Dem code parfois une autocratie électorale. Mais le tableau 1 du Democracy Report 2026 de V-Dem lui-même (https://www.v-dem.net/documents/75/V-Dem_Institute_Democracy_Report_2026_lowres.pdf, page 15, SHA-256 `ac69482d…2dfadc21`, classes de 2025) range le Maroc en autocratie fermée (CA), et les 9 autres pays à l'identique de la série OWID de 2025 (BRA ED+, CHE LD, CHN CA, FRA LD-, IND EA, JPN LD, SAU CA, USA ED+, ZAF ED). Les données brutes V-Dem (v2x_regime, jeu Country-Year Core) ne sont téléchargeables que derrière un formulaire demandant une adresse e-mail : non utilisé. Le rapport V-Dem est donc la valeur primaire : `data/ref/vdem-row.json` en reprend les 10 lignes, telles qu'imprimées. Le build affiche la classe OWID de l'année du rapport (« Selon V-Dem (2025) »), exige qu'elle soit identique à celle de V-Dem (sinon le build échoue), ignore les années OWID postérieures (rien ne les confirme) et ajoute une note qui cite le rapport et la zone grise signalée par V-Dem (« + » et « - »). Au prochain rapport (mars 2027), il faudra mettre à jour `vdem-row.json` pour afficher l'année suivante. Le Maroc n'est pas une erreur de la source : V-Dem le classe ainsi (l'exécutif n'est pas issu d'élections multipartites), même si des élections législatives multipartites y ont lieu. L'affichage reste « classification V-Dem », jamais un fait brut.
- **Test DNS de `check-links`.** `checkUrl` accepte un `fetchFn` (injecté) : le test ENOTFOUND n'interroge plus un vrai nom de domaine et ne dépend plus du réseau ; un test ajouté couvre l'autre erreur réseau (connexion refusée, avertissement après 3 essais).
- **Rejected:** télécharger V-Dem avec une adresse e-mail (donnée personnelle envoyée à un tiers) ; retomber sur une année antérieure de la série OWID (pas d'année douteuse à éviter, la dernière est confirmée) ; retirer le champ chef du gouvernement saoudien (la valeur est vérifiée) ; corriger Wikidata ou les libellés de forme constitutionnelle sans source.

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
