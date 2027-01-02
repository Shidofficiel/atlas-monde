# Plan : plus de pays (de 10 à environ 135)

Demande « 10 pays, c'est peu ». **Plan seulement : aucune vague de données n'est lancée avant l'accord de l'humain sur la section 4.** Les règles ne bougent pas : aucune valeur sans source, année, date de récupération et fiabilité. Le recoupement à 2 sources (PIB, population, commerce) reste bloquant en CI. Mesures faites le 2027-01-02 avec les API publiques (quelques appels espacés, aucune clé).

## 1. Goal / non-goals
**Fait =**
- `data/countries.json` liste les pays (`{ "iso3": "DEU", "wave": 1 }`, ou `"status": "withheld"` avec un code de raison). Ajouter un pays, c'est **une ligne de plus et `mise run data:add -- DEU`** ;
- vague 1 : 40 fiches (10 + 30), vague 2 : environ 100, vague 3 : tous les pays qui passent les règles (135 aujourd'hui), plus les « fiches sans commerce » si la décision n°6 est acceptée. Chaque vague est une PR de données relue par un humain, avec `mise run ci` vert ;
- le régime V-Dem de chaque pays vient du tableau 1 du Democracy Report, **extrait automatiquement** du PDF figé par SHA-256 et recoupé avec OWID. Plus aucune ligne tapée à la main ;
- un écart `divergent` de 50 % au plus reçoit une note écrite par gabarit (écart mesuré, aucune cause inventée). Au-delà de 50 %, il faut une relecture humaine ;
- un pays sans fiche mais évalué affiche une raison sourcée (« L'ONU n'a pas publié les chiffres du commerce de ce pays depuis 2022, vérifié le … »). Les autres affichent « Pas encore de fiche » ;
- un refresh complet à 100 pays prend moins de 45 min sans clé, et il peut reprendre après une coupure.

**Non-goals :** chiffres « miroir » des partenaires (décision V8), Taïwan via la rubrique Comtrade 490 (ce serait une déduction), territoires et micro-États sans classe V-Dem, backend, fusion automatique des PR de données.

## 2. Design
**Mesures (réelles, 2027-01-02) :**
| Fait | Mesure |
|---|---|
| Banque mondiale, 217 économies | PIB 2025 pour 198 pays, commerce de biens (OMC) 2025 pour 205. Parts des secteurs : aucune année commune ≥ 2024 pour **CAN (2022)** et NZL (2023) |
| FMI DataMapper | 229 entités par appel, quel que soit le pays demandé (TWN inclus, PRK absent) |
| Comtrade aperçu | **une seule période par appel** (HTTP 400 sinon). Plusieurs déclarants par appel : OK. Sans `reporterCode` : tous les déclarants d'une année. Pays avec X et M : 131 (2025), 150 (2024), 167 (2023). Partenaires X+M de la France : 462 lignes (plafond 500). Produits AG2 X+M de 2 pays : 388 lignes. 14 appels à 6 s d'écart : aucun 429 |
| Non-déclarants Comtrade | RUS, BLR, CMR, CUB : dernière année 2021. VNM, ARE, IRN, ETH : 2023, donc hors de la fenêtre (≥ 2024). BGD, VEN, TKM, SDN : rien depuis 2020 |
| Tableau V-Dem (PDF, SHA-256 identique à `vdem-row.json`) | `pdftotext -layout` sur la page 15 : **179 lignes**. 177 concordent avec OWID 2025. Désaccords : **UZB** (V-Dem CA+, OWID EA) et **MDG** (V-Dem EA, OWID CA). Coquille imprimée : « Nicaraqua » |
| Éligibilité (toutes les règles actuelles) | **135 pays** passent. Dans le top 40 du PIB : 34 ; top 60 : 53 ; top 100 : 84 ; top 150 : 118 |
| Écarts `divergent` (tolérances actuelles) | pays éligibles du top 40 : 8 faits dans 5 pays ; top 100 : 44 faits dans 29 pays ; tous : 106 faits dans 68 pays. Au-delà de 50 % : PAN X 635 %, BEN X 383 %, IRQ M 109 %, COD M 103 %, BHR X 95 %, PAN M 83 %, HND X 59 %, MLI X 52 % |
| CIA World Leaders (domaine public) | un JSON par pays (`page-data.json`) avec `date_updated`. FRA : 2025-11-18 (juste) ; DEU : 2026-10-20 ; **JPN : 2025-05-23, encore Ishiba** (donc en retard) |
| Liens et taille | 14 URL affichées uniques par fiche, 87 pour 10 fiches (environ 9 de plus par pays) ; fiche de 16 à 18 Ko, environ 3 Ko en gzip, chargée au clic ; `index.json` de 688 o |

**Sélection.** La base est l'ordre du PIB (Banque mondiale), corrigé pour couvrir chaque région et les 4 classes V-Dem. Vague 1, 30 pays de plus : DEU GBR ITA ESP POL SWE HUN UKR · KOR IDN THA PHL SGP PAK KAZ · AUS · TUR ISR EGY DZA KWT · NGA KEN CIV GHA · MEX ARG COL CHL PER. Tous sont éligibles et aucun n'a d'écart au-delà de 50 %. Il faudra 6 notes de plus (ARG, UKR, EGY, KEN, PAK : population ; GHA : importations). Vague 2, environ 60 pays de plus : le reste des pays éligibles du top 130, plus CAN et NZL (décision n°4), UZB et MDG (décision n°2), et les pays au-delà de 50 % après relecture. Vague 3 : le reste des 135, puis les pays « sans commerce » (décision n°6 : RUS, VNM, ARE, IRN, BGD, ETH, VEN, BLR…). Exclus aujourd'hui : TWN (absente de la Banque mondiale, pas de déclarant Comtrade sous son nom), PRK, et les territoires ou micro-États que V-Dem ne classe pas (PRI, MAC, MCO, LIE, SMR…).

**Raisons affichées (gabarits, codes fixes, jamais de cause inventée).** Chaque raison porte `checkedAt` et le `queryUrl` qui la prouve :
- `trade-not-reported` : « L'ONU (UN Comtrade) n'a publié aucun chiffre du commerce de ce pays depuis {lastYear+1} » ;
- `trade-too-old` : « Derniers chiffres du commerce publiés : {lastYear}. Nous n'affichons que des chiffres de 3 ans au plus » ;
- `no-worldbank` : « La Banque mondiale ne publie pas de chiffres pour ce territoire » ;
- `no-vdem` : « V-Dem ne classe pas ce territoire » ;
- `sectors-too-old` : seulement tant que la décision n°4 n'est pas prise.
Pas de mot comme « sanctions » ou « guerre ».

**Commerce, recommandé : l'aperçu Comtrade par lots, avec une reprise possible.**
- Les totaux sont demandés pour tous les pays listés, en un appel par année.
- Les partenaires X+M sont demandés en un appel par pays. Si la réponse atteint 500 lignes, elle est traitée comme tronquée et relancée flux par flux.
- Les produits AG2 X+M sont demandés pour 2 pays par appel.
- On garde les 5 s entre appels et les 60 s d'attente après un 429.
- Chaque pays est écrit dans `data/raw/.staging/comtrade/` (ignoré par git). `--resume` réutilise les fichiers de moins de 7 jours. Tous les fichiers sont publiés d'un coup à la fin, comme aujourd'hui (tout ou rien), ce qui reste compatible avec la règle des 30 jours.
- Les codes déclarants viennent de la liste de référence de Comtrade (`Reporters.json` : entrées sans date d'expiration et hors groupes, donc IND 699 et non 356). Sa `reporterNote` est gardée (« France, Monaco »).

**Durées estimées** (le temps par appel est tiré du run du MVP, 15 min pour 10 pays avec les 429 : environ 13 s par appel) :
| Approche | 40 pays | 100 | 200 |
|---|---|---|---|
| Actuelle (environ 7 appels par pays, 90 s par pays) | ~60 min | ~2 h 30 | ~5 h |
| Par lots (environ 1,5 appel par pays + 3) | ~15 min | ~35 min | ~70 min |
| Clé gratuite (API `data/v1`, 100 000 lignes par appel, 500 appels par jour, à vérifier) | < 2 min | < 2 min | < 2 min |

Les autres sources, en estimation : Banque mondiale 7 appels par pays (environ 6 min pour 100 pays, un lot `FRA;DEU` en option) ; FMI 2 appels au total au lieu de 2 par pays ; Wikidata avec 2 s de pause (environ 5 min pour 100 pays).

**BACI (CEPII), non retenu comme source primaire.** La licence Etalab 2.0 convient (attribution). Mais :
- ce sont des flux réconciliés entre déclarants et partenaires (donc du miroir, contraire à la décision V8) ;
- la base est dérivée de Comtrade, donc elle n'est pas indépendante pour un recoupement ;
- la publication est annuelle, en janvier, et couvre l'année N-2 : elle est toujours au bord de la fenêtre de 3 ans ;
- la taille de l'archive n'est **pas vérifiée** (« très grande »). La version HS22 n'est **pas vérifiée**.

**Régime, recommandé : le tableau V-Dem comme source primaire, extrait automatiquement, et OWID en recoupement.**
- `scripts/fetch/vdem-report.ts` télécharge le PDF décrit dans `data/ref/vdem-report.json`, qui ne contient que 4 valeurs saisies : url, page, sha256, année. Le script refuse un SHA différent.
- Il extrait le texte avec ses positions (`pdfjs-dist`, Apache-2.0, sans binaire système), découpe les 4 colonnes d'après leurs en-têtes et écrit `data/raw/vdem/table1-2025.json` (nom tel qu'imprimé, cellule, ISO3).
- Correspondance des noms : entité OWID → code ISO3 d'OWID. Seuls une dizaine d'alias restent écrits à la main dans `data/ref/vdem-names.json` (USA, UAE, CAR, DRC, « S.Tomé & P. », « Nicaraqua », Bosnia Herzegovina, Ivory Coast, Türkiye, Timor-Leste).
- Règles bloquantes de validation :
  - la classe d'une ligne correspond à sa colonne ;
  - au moins 170 lignes ;
  - chaque nom donne exactement un ISO3, et jamais deux fois le même ;
  - au moins 95 % de concordance avec OWID (mesuré : 98,9 %). En dessous, c'est un décalage d'extraction ;
  - le parseur retrouve les 10 cellules de l'ancien `vdem-row.json`.
- Alternative possible plus tard : `vdeminstitute/vdemdata` sur GitHub (dépôt officiel de V-Dem, v16 du 2026-03-17, `vdem.RData` de 34 Mo, sans e-mail). Le format RData n'a pas de lecteur Node maintenu (**non vérifié**).

**Dirigeants et forme constitutionnelle (Wikidata).**
- On garde l'affichage « au {date de récupération} », fiabilité moyenne.
- La veille a lieu dans l'audit et ne bloque jamais le build. Pour chaque fiche, le nom de famille de Wikidata (libellé anglais et alias, accents retirés) est comparé à la liste CIA du pays. Le résultat n'est concluant que si `date_updated` de la CIA est postérieure au début du mandat sur Wikidata (P580). Cela traite le cas du Japon comme « indéterminé ». Un désaccord concluant ouvre une ligne d'issue « à vérifier ».
- La correction passe en priorité par Wikidata, avec une source citée. À défaut, on ajoute une surcharge dans `editorial-overrides.json`, généralisée à `headOfState` et `constitutionalForm`, avec le même contrôle `replaces` et la même règle des 30 jours. Chaque surcharge coûte une revérification par mois : il faut en garder peu.

**Notes d'écart.**
- Une note humaine de `editorial-notes.json` passe toujours en premier.
- Sinon, pour un écart entre la tolérance et 50 %, un gabarit fixe produit : « Écart mesuré de {d} % en {année} (tolérance {t} %) : {a} selon {S1} ({indicateur}), {b} selon {S2} ({indicateur}). La cause de l'écart n'est pas établie. La valeur affichée est celle de {S1}. » La fiabilité reste « faible » et l'avertissement reste dans la vue courte.
- Au-delà de 50 %, il faut une entrée `acknowledged { refYear, deltaPct, reviewedAt }` écrite par un humain. Sinon le total du commerce du pays est retenu (fait absent, valeurs dans `data/build-report.json`) et le build continue (N6).

**Carte et données à 40 pays et plus.**
- La légende compte « N pays avec fiche » à partir de `index.json`. Une fiche est chargée au clic (3 Ko en gzip). Pour 200 entrées, `index.json` fait environ 4 Ko en gzip (**estimé**) et porte aussi `withheld[]`.
- L'ordre de tabulation des pays avec fiche suit l'ordre alphabétique français (`Intl.Collator("fr")`). La recherche met toujours les pays avec fiche en tête.
- Un partenaire qui a une fiche devient un lien, sur sa tuile comme au bout de sa flèche.
- Le halo est aujourd'hui un chemin par pays avec fiche, soit 100 grands chemins de plus. C'est un risque pour la fluidité, déjà jugée faible par l'utilisateur. On passera à un seul chemin fusionné, ou à un halo au survol et sur le pays choisi seulement, après le correctif de fluidité.
- Le budget JS ne change pas.

**Audit et CI à l'échelle.**
- Le contrôle des liens en PR ne teste que les URL nouvelles ou modifiées par rapport à `origin/main`. La vérification complète passe dans l'audit du lundi (environ 900 URL pour 100 pays, 1 750 pour 200), avec au plus 2 requêtes à la fois par hôte. Le délai de l'audit passe de 15 à 30 min.
- La règle des 30 jours est inchangée. Attention : chaque 1er janvier, la fenêtre avance. DZA, IRQ, QAT, UKR, MAR, JOR, TUN et BHR (dernière année Comtrade : 2024) sortiront en janvier 2028 sans chiffres 2025. Le refresh le détecte avec `data:eligibility` et propose de les passer en `withheld` dans la PR. Rien n'est sauté en silence.

**Erreurs.** Un pays publié qui échoue fait échouer le build (règle actuelle, « rien n'est écrit »). Un pays `withheld` dont la raison ne tient plus est une erreur de validation : il faut le republier ou corriger la raison.

## 3. Infra
| Élément | Choix | Coût |
|---|---|---|
| Refresh | VPS à la main, puis `data-refresh.yml` (plan des mises à jour, D3, délai de 60 min suffisant jusqu'à environ 100 pays par lots) | 0 € |
| Secret | aucun. En option : `COMTRADE_KEY` (décision n°1) | 0 € |
| Dépendance | `pdfjs-dist` en devDependency (Apache-2.0), utilisée par le fetch seulement | 0 € |
| Stockage | environ 52 Ko par pays (snapshots et fiche) : 5 Mo pour 100 pays dans git | 0 € |

Quand évoluer : plus de 100 pays, ou des 429 répétés depuis GitHub Actions : passer à la clé gratuite. Un dépôt au-delà de 500 Mo : mettre les snapshots en artefacts de Release.

## 4. Risks / decisions for the human
1. **Source du commerce.** (a) Aperçu par lots avec reprise, sans clé : recommandé jusqu'à environ 100 pays. (b) Clé Comtrade gratuite (inscription avec un e-mail sur le portail de l'ONU, secret GitHub) : dès 100 pays ou en cas de 429 sur Actions. (c) BACI : non (chiffres miroir, dérivés de Comtrade, année N-2).
2. **V-Dem et OWID en désaccord (UZB, MDG).** (a) Afficher la classe du tableau V-Dem avec une fiabilité faible et une note par gabarit qui cite les deux classes : recommandé. (b) Fiche sans régime (le schéma change). (c) Pays retenu (règle actuelle).
3. **Notes d'écart par gabarit.** (a) Gabarit jusqu'à 50 %, relecture humaine au-delà : recommandé (106 écarts mesurés contre 4 notes aujourd'hui). (b) Une note humaine par écart. (c) Seuil à 25 %.
4. **Parts des secteurs absentes (CAN 2022, NZL 2023).** (a) Fait « absent » sourcé (« pas de donnée récente, dernière : 2022 »), avec `schemaVersion` : recommandé. C'est un changement du contrat public des fiches. (b) CAN et NZL retenus.
5. **Raisons publiques des pays retenus.** (a) Gabarits factuels et sourcés : recommandé. (b) Toujours « Pas encore de fiche ».
6. **Fiches sans commerce** (RUS, VNM, ARE, IRN, BGD, ETH, VEN, BLR…, environ 20 pays du top 130). (a) Oui, en vague 3 : PIB, population, régime et dirigeants, avec « Commerce : pas de déclaration récente à l'ONU (dernière : 2021) » et aucune flèche. Même changement de schéma que le n°4. Recommandé. (b) Non.
7. **La CIA comme second avis sur les dirigeants** (veille seulement, jamais affichée). (a) Oui : recommandé. (b) Aucun second avis.
8. **Relecture humaine des vagues.** Environ 30 noms de dirigeants et la liste des écarts par vague. Il faut accepter de relire environ 30 min par vague.

## 5. Milestones
- **P0 Fondations, sans rien changer à l'écran** (les 10 fiches restent identiques à l'octet près) : N1 en parallèle de N2, puis N10.
- **P1 Prêt pour 40 pays :** N4, N5, N7, N8 (après les décisions n°1, 3 et 5).
- **P2 Vague 1, 40 fiches :** N14. Conseillé avant : D1 (diff des fiches) du plan des mises à jour, pour que la PR se relise.
- **P3 Prêt pour 100 pays :** N3, N6, N9 (après le correctif de fluidité), N11, N12, N13.
- **P4 Vague 2, environ 100 fiches :** N15. **P5 Vague 3, environ 135 fiches et fiches sans commerce :** N16.

Voies, 2 implémenteurs au plus. Voie A (`scripts/fetch`) : N1, N4, N12, N13. Voie B (build, validation, front) : N2, N5, N7, N8, N3, N6, N9. N10 et N11 se placent là où une voie est libre.

## 6. Tasks
- [x] **N1 Registre des pays.** `data/countries.json`, `data/ref/comtrade-reporters.json`, `scripts/fetch/common.ts` (`MVP_ISO3` devient `loadCountries`), `comtrade.ts` (`REPORTER_CODES` vient de la référence), `build-profiles.ts`.
  Tests : `data:build` donne les 10 fiches identiques à l'octet ; un ISO3 sans nom Natural Earth est refusé, un doublon aussi ; un `withheld` sans code connu est refusé ; IND donne 699 et FRA 251 ; la `reporterNote` est gardée. deps : aucune. parallel-safe : no (`comtrade.ts`).
- [x] **N2 Tableau V-Dem extrait.** `scripts/fetch/vdem-report.ts` (+ test, fixture des éléments de texte positionnés), `data/ref/vdem-report.json`, `data/ref/vdem-names.json`, `data/raw/vdem/`, `scripts/build/politics.ts`, `scripts/reference.ts`, `package.json`. `vdem-row.json` est retiré.
  Tests : 179 lignes ; les 10 anciennes cellules retrouvées ; SHA différent : échec ; classe dans la mauvaise colonne : échec ; nom inconnu : échec qui le nomme ; ISO3 en double : échec ; concordance < 95 % : échec ; désaccord : échec comme aujourd'hui. deps : aucune. parallel-safe : yes (vs N1).
- [ ] **N3 Désaccord V-Dem/OWID** (décision n°2). `politics.ts`, `scripts/validate/facts.ts`.
  Tests : fixture UZB : classe V-Dem, fiabilité faible, note par gabarit citant les 2 classes ; une fiche `faible` sans note est refusée. deps : N2. parallel-safe : no (`politics.ts`).
- [x] **N4 Comtrade par lots et reprise.** `scripts/fetch/comtrade.ts`, `comtrade-parse.ts`, `.gitignore`.
  Tests (fausse horloge, faux fetch) : 10 pays en 20 appels au plus ; 500 lignes : réponse tronquée, relance par flux ; crash au 6e pays puis `--resume` : aucun appel pour les pays 1 à 5 ; rien n'est publié avant la fin ; le snapshot FRA est identique à l'ancien hors `queryUrl` ; 5 s d'écart et 429 conservés. deps : N1. parallel-safe : no.
- [x] **N5 Notes d'écart par gabarit** (décision n°3). `scripts/build/cross-check.ts`, `scripts/validate/cross-check.ts`, schéma de `editorial-notes.json`.
  Tests : ZAF.gdp sans note humaine donne le texte exact du gabarit ; 109 % sans `acknowledged` : BuildError qui nomme l'entrée ; `deltaPct` changé : « relire » ; les 4 notes humaines restent inchangées ; aucun mot du gabarit hors lexique (`withTerms`). deps : aucune. parallel-safe : yes (vs N4).
- [x] **N6 Faits absents sourcés** (décisions n°4 et 6). `src/schema/profile.ts`, `scripts/build/measures.ts`, `scripts/validate/facts.ts`, `src/card/*`.
  Tests : CAN (secteurs 2022) donne `absent` avec `lastYear` 2022 ; un PIB, une population ou un régime absent est refusé ; la fiche affiche la phrase, sans aucun chiffre ; axe passe ; `schemaVersion` est présent. deps : N5. parallel-safe : no (`measures.ts`).
- [ ] **N7 Éligibilité et pays retenus.** `scripts/eligibility.ts` (environ 15 appels), `data/eligibility.json`, `mise run data:eligibility`, `scripts/build/io.ts` (`withheld[]` dans `index.json`), validation.
  Tests (fixtures) : RUS `trade-not-reported` avec 2021 ; VNM `trade-too-old` avec 2023 ; TWN `no-worldbank` ; un pays publié non éligible : erreur qui nomme `data/countries.json` ; une raison devenue fausse : erreur ; index déterministe. deps : N1, N2. parallel-safe : no (`io.ts`).
- [ ] **N8 Message des pays retenus.** `src/app/coverage.ts`, `src/text/withheld.ts`, toast, légende, README.
  Tests : message exact pour RUS, avec lien vers la source ; code inconnu : message générique ; la légende affiche 40 avec un index de 40. deps : N7. parallel-safe : yes.
- [ ] **N9 Carte à 100 pays.** `src/map/layers/countries.ts`, tuiles et flèches des partenaires.
  Tests : 100 pays couverts donnent au plus 2 nœuds de halo ; Tab suit l'ordre alphabétique français ; un partenaire avec fiche ouvre sa fiche, un partenaire sans fiche n'est pas un lien ; e2e et budget verts. deps : N8, correctif de fluidité. parallel-safe : no (`src/map`).
- [ ] **N10 Liens à l'échelle.** `scripts/check-links.ts` (`--changed-since`), `ci.yml`, `audit.yml` (30 min).
  Tests : 1 fiche ajoutée : seules ses nouvelles URL sont testées ; le mode complet teste tout ; au plus 2 requêtes à la fois par hôte (fausse horloge). deps : aucune. parallel-safe : yes (vs N4, N5).
- [ ] **N11 Veille des dirigeants** (complète D5). `scripts/fetch/cia-leaders.ts`, `scripts/audit.ts`, `scripts/fetch/wikidata.ts` (P580, libellé et alias anglais).
  Tests : FRA : accord ; JPN (CIA 2025-05 avec Ishiba, Wikidata avec début 2025-10) : indéterminé, rien signalé ; CIA plus récente et différente : signalé ; réseau en panne : avertissement, pas d'issue. deps : N1. parallel-safe : no (`audit.ts`, vs N10 et D5).
- [ ] **N12 `mise run data:add -- ISO3`.** `scripts/add-country.ts`, `mise.toml`.
  Tests : DEU avec des snapshots frais : seuls les fichiers de DEU sont écrits, puis le build ; snapshots de plus de 25 jours : « lancer data:refresh », rien n'est écrit ; pays non éligible : rien n'est écrit, et la ligne `withheld` est proposée. deps : N4, N7. parallel-safe : no (`mise.toml`).
- [ ] **N13 FMI et Banque mondiale en lots.** `scripts/fetch/imf.ts` (2 appels au total), `worldbank.ts` (lot `A;B;C`).
  Tests : snapshots identiques hors `queryUrl` ; nombre d'appels indépendant du nombre de pays (FMI). deps : N1. parallel-safe : yes (vs N4).
- [ ] **N14 Vague 1 (40 fiches).** `data/countries.json`, `data/raw`, `public/data`.
  Tests : `mise run ci` vert ; 40 fiches validées ; les tests sur les vraies fiches passent pour les 40 ; le rapport de veille des dirigeants est joint à la PR, relue par un humain. deps : N1, N2, N4, N5, N7, N8, N10. parallel-safe : no.
- [ ] **N15 Vague 2 (environ 100).** Mêmes critères, plus les entrées `acknowledged` relues. deps : N3, N6, N9, N11, N12, N14. parallel-safe : no.
- [ ] **N16 Vague 3 (environ 135 et fiches sans commerce).** Mêmes critères. Les pays en attente (VNM, ARE, IRN, ETH) sont revus à chaque refresh. deps : N15, décision n°6. parallel-safe : no.
