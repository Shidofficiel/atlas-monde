# Plan MVP : carte interactive du monde (éducative, FR)

## 1. Goal / non-goals
**Fait =** site statique en français, publié gratuitement, où :
- la carte affiche tous les pays (Natural Earth). Chaque pays est focusable au clavier (Tab/Entrée) et cliquable ;
- pour 10 pays, une fiche montre : total exports/imports de biens, 5 premiers produits et 5 premiers partenaires (dans les deux sens), spécialité économique (générée depuis les données), PIB, population, parts des secteurs, classification du régime et forme constitutionnelle, dirigeants actuels ;
- **chaque valeur affichée** indique sa source (lien), son année de référence, sa date de récupération et son niveau de confiance ;
- `mise run check` refuse tout fait sans source, sans année ou trop ancien, et tout écart entre deux sources qui n'est pas expliqué. `mise run ci` refuse aussi les URL mortes ;
- les données sont reproductibles : `mise run data:refresh` télécharge les données depuis les API publiques, puis `data:build` régénère exactement les JSON versionnés.

Pays non couverts : ils restent cliquables et affichent « Fiche non disponible dans cette version ».

**Non-goals (MVP) :** backend, comptes, fil d'actualité automatique, pays au-delà des 10, CIA World Factbook (arrêté), traduction vers d'autres langues, mobile natif.

**Pays (diversité de régimes, d'économies et de continents) :** France (FRA, semi-présidentiel, services/aéronautique), Suisse (CHE, directorial fédéral, pharma/or/finance), États-Unis (USA, présidentiel fédéral, diversifié), Brésil (BRA, agro/minerais), Chine (CHN, parti unique, industrie), Inde (IND, parlementaire, services informatiques/raffinage), Japon (JPN, monarchie parlementaire, automobile/électronique), Arabie saoudite (SAU, monarchie absolue, pétrole), Afrique du Sud (ZAF, mines), Maroc (MAR, monarchie constitutionnelle, phosphates/automobile).
La Russie est écartée : elle ne déclare plus à UN Comtrade depuis 2022, donc elle échouerait la règle de fraîcheur. On pourra l'ajouter plus tard via les données miroir (déclarations des pays partenaires).

## 2. Design
**Stack (tout en open source, aucun existant à réutiliser : dépôt vide) :** Node 24 (mise), TypeScript strict, Vite, Vitest + happy-dom, Biome (lint et format, un seul outil), Zod (schémas partagés entre scripts, tests et front). Les scripts tournent avec `node scripts/x.ts` (type stripping natif de Node 24, pas besoin de tsx). Le front est en TS vanilla, sans framework.

**Carte : D3 (d3-geo, d3-zoom, topojson-client) en SVG, plutôt que MapLibre.** Raisons :
- un `<path>` SVG par pays peut porter `tabindex` et `aria-label`, ce qui répond au « focus » clavier et à l'accessibilité. MapLibre dessine dans un canvas WebGL, où les pays ne sont pas focusables ;
- pas de tuiles ni de style à héberger, et le bundle pèse environ 10 fois moins ;
- c'est testable dans le DOM (happy-dom).

Inconvénient : pas de zoom détaillé au niveau des rues, ce qui est inutile ici. On passerait à MapLibre si on avait besoin de couches détaillées ou de plus de 5 000 entités.
Géodonnées : Natural Earth admin-0 en 1:50m (domaine public). Le script `scripts/geo/build.ts` les convertit en TopoJSON avec mapshaper et ne garde que `ISO_A3_EH` et `NAME_FR` (le champ `ISO_A3` vaut -99 pour la France et la Norvège). Le fichier produit `public/geo/world-50m.topo.json` est versionné.

**Modèle de données (`src/schema/`, Zod `.strict()` : toute clé inconnue est refusée) :**
```ts
Provenance = { sourceId: SourceId; queryUrl: string /* requête API exacte */; humanUrl: string /* page lisible */;
               refYear: number; retrievedAt: ISODate; confidence: "élevée"|"moyenne"|"faible" }
Measure   = Provenance & { kind:"measure"; value:number; unit:"USD"|"personnes"|"%"; crossCheck?: CrossCheck }
CrossCheck= { sourceId; queryUrl; value:number; refYear:number; deltaPct:number; tolerancePct:number;
              status:"ok"|"divergent"; note?: string /* obligatoire si divergent */ }
RankedList= Provenance & { kind:"ranked"; items:{code:string; labelFr:string; valueUsd:number; sharePct:number}[] }
Label     = Provenance & { kind:"label"; value:string }          // Wikidata : forme constitutionnelle, dirigeants
Classification = Provenance & { kind:"classification"; scheme:"V-Dem RoW"; code:0|1|2|3; labelFr:string; definitionUrl:string }
CountryProfile = { iso3; nameFr; generatedAt; economy:{gdp, population, exportsGoods, importsGoods: Measure;
  topExports, topImports, exportPartners, importPartners: RankedList; sectorShares:{agri,industry,services: Measure}};
  politics:{ regime: Classification; constitutionalForm: Label; headOfState: Label; headOfGovernment: Label } }
```
`data/sources.json` est le registre des sources (id, nom, éditeur, licence, URL méthodologie). Chaque `sourceId` doit y figurer.
Aucun texte libre : la « spécialité » est un gabarit (`src/text/specialty.ts`) rempli avec `topExports` et `sectorShares`. Par exemple : « Premières exportations : Machines (HS84, 18 %)… ; les services représentent 71 % du PIB ». Les libellés HS2 en français viennent de `data/ref/hs2-fr.json`, tirés de la nomenclature officielle SH de l'OMD, avec la source citée.

**Sources (toutes gratuites, sans clé) :**
| Fait | Primaire | Recoupement (tolérance) |
|---|---|---|
| PIB (USD courants) | Banque mondiale `NY.GDP.MKTP.CD` | FMI DataMapper `NGDPD` (5 %) |
| Population | Banque mondiale `SP.POP.TOTL` | FMI DataMapper `LP` (3 %) |
| Exports/imports de biens | UN Comtrade (API publique preview, total HS) | Banque mondiale `TX.VAL.MRCH.CD.WT` / `TM.VAL.MRCH.CD.WT` (10 %) |
| Produits et partenaires principaux | UN Comtrade (HS2, partenaires) | contrôle interne : somme HS2 = total ± 1 %, partenaires ≤ total |
| Parts sectorielles | Banque mondiale `NV.AGR/IND/SRV.TOTL.ZS` | aucun (confiance « moyenne ») |
| Régime | V-Dem « Regimes of the World » via OWID (`political-regime.csv`) | affiché comme **classification** |
| Forme constitutionnelle, dirigeants | Wikidata SPARQL (P122, P35, P6, rang préféré, sans P582) | aucun (« moyenne »). Le diff git est revu dans la PR |

Honnêteté : les deux sources d'un même chiffre sont des **compilations** indépendantes, pas des origines indépendantes (la Banque mondiale reprend l'OMC, et OMC comme Comtrade partent des douanes nationales). La page Méthodologie le dit.

**Confiance (calculée par le script, jamais saisie à la main) :**
- élevée : recoupement `ok` ;
- moyenne : une seule source officielle, ou Wikidata ;
- faible : écart `divergent`, avec une `note` humaine obligatoire, sinon la validation échoue.

**Régime :** l'UI affiche la classification comme une classification, pas comme un fait brut : « Selon V-Dem (2025) : autocratie électorale », suivi d'un lien vers la définition. La forme constitutionnelle Wikidata est affichée séparément. Montrer l'écart entre les deux (par exemple « république parlementaire » classée « autocratie électorale ») est pédagogique.

**Infos actuelles (MVP honnête) :** seulement des faits vérifiables et datés : « Chef de l'État / du gouvernement au <retrievedAt> » (Wikidata). Pas d'actualités dans le MVP. Le jalon M4 ajoute des repères d'actualité rédigés à la main (voir T12). Un flux automatique (GDELT ou RSS) est rejeté : ce sont des titres agrégés, non vérifiés.

**Validation (`scripts/validate.ts`, hors ligne, dans `check`) :** parsing Zod de chaque fiche ; `sourceId` connu. La fraîcheur est calculée par rapport à `generatedAt`, pas à la date du jour, pour que les tests restent déterministes et que main reste vert :
- économie et commerce : `refYear ≥ année(generatedAt) − 3` ;
- régime : `refYear ≥ année − 2` ;
- `generatedAt − retrievedAt ≤ 30 j`.

Elle refuse aussi tout `divergent` sans `note`, toute URL non https et toute clé inconnue.
`scripts/check-links.ts` (réseau, dans `ci`) teste chaque `queryUrl`/`humanUrl` avec 3 essais : 404, 410 ou erreur DNS font échouer ; 403/429 donnent un simple avertissement, avec une liste d'exceptions. Un audit hebdomadaire (cron GitHub Actions) vérifie la fraîcheur par rapport à la date du jour et les liens morts, puis ouvre une issue sans casser main.
**Dans l'UI,** si la date du jour dépasse `generatedAt` de plus de 180 jours, un bandeau « données potentiellement obsolètes » s'affiche.

**Pipeline :**
- `scripts/fetch/{worldbank,imf,comtrade,owid,wikidata}.ts` : `fetch` est injecté, les parseurs sont purs et testés avec des fixtures enregistrées. Ils écrivent `data/raw/<source>/<iso3>.json` (versionné) ;
- `scripts/build-profiles.ts` : fonction pure `buildProfile(raw, asOf)` qui produit `public/data/countries/<iso3>.json` et `index.json`, de façon déterministe ;
- en cas d'erreur : si une API échoue, le fetch s'arrête et le snapshot précédent est conservé. Si aucune année n'est disponible dans la fenêtre de fraîcheur, la fiche n'est pas générée et le script sort avec un code d'erreur. Côté front, un 404 ou un JSON invalide (Zod) affiche « fiche indisponible » au lieu de planter.

## 3. Infra
| Élément | Choix | Coût |
|---|---|---|
| Dépôt, CI, cron d'audit | GitHub public + Actions | 0 € |
| Hébergement | GitHub Pages (`*.github.io`) | 0 € |
| API | Banque mondiale, FMI DataMapper, Comtrade preview, OWID, Wikidata | 0 €, sans clé |
| Secrets | aucun | 0 € |
| Base de données, file, domaine | aucun | 0 € |

Déclencheurs d'évolution :
- plus de 30 pays, ou des quotas Comtrade preview atteints : clé Comtrade gratuite (secret `COMTRADE_KEY`) ou import massif BACI (CEPII) ;
- actualités en continu : petit job cron, qui resterait statique ;
- domaine personnalisé : environ 10 €/an, seulement si demandé.

## 4. Risks / decisions for the human
1. **Nom et propriétaire du dépôt.** Il doit être public, car Pages est gratuit uniquement pour les dépôts publics. Proposition : `Shidofficiel/atlas-monde`. Ce choix fixe l'URL publique et le `base` Vite.
2. **Frontières contestées** (Cachemire, Crimée, Sahara occidental, Taïwan). Natural Earth propose une vue par défaut et des vues « point de vue » (par exemple FRA). À choisir : la vue par défaut avec un avertissement (recommandé), ou une vue nationale.
3. **Classification du régime** (choix éditorial public, contestable). Recommandation : V-Dem RoW seul. Freedom House peut servir de 2e classification seulement après vérification de ses conditions de réutilisation. L'indice EIU est propriétaire : exclu.
4. **Licences.** V-Dem est en CC BY-SA 4.0, ce qui impose la même licence aux données dérivées. Proposition : code MIT, données `public/data` en CC BY-SA 4.0, avec une page de crédits. Les CGU Comtrade (attribution, pas de revente) sont compatibles avec un usage éducatif.
5. **Actualités.** Elles sont reportées à M4 et rédigées à la main (2 sources par entrée). Cela demande du temps éditorial humain : à confirmer.
6. **Limite du fact-check automatique.** Il vérifie la provenance, la fraîcheur et la cohérence entre sources, mais pas la vérité au sens absolu. À accepter tel quel ou à compléter par une relecture humaine des diffs de données.

## 5. Milestones
- **M0 Socle :** T1. Page vide, `mise run check`/`ci` au vert en CI.
- **M1 Carte navigable :** T2, T4. Carte complète, focus et sélection, fiches « non disponible ».
- **M2 Fiches économiques vérifiées :** T3, T5, T6, T7, T8, T9. Les 10 pays, avec source, année et confiance partout, et validation bloquante.
- **M3 MVP public :** T10, T11. Politique et dirigeants, méthodologie et crédits, déploiement Pages.
- **M4 (après le MVP) Repères d'actualité :** T12.

Ordre conseillé (2 implémenteurs au plus) : T1 → (T2 ‖ T3) → (T4 ‖ T6) → (T5 ‖ T7) → T8 → (T9 ‖ T10) → T11 → T12.

## 6. Tasks
- [x] **T1 Socle.** mise (node 24, tâches `check`, `ci`, `build`), Vite+TS strict, Biome, Vitest+happy-dom, workflow CI, README. *Fichiers :* racine, `.github/workflows/ci.yml`.
  Tests : un smoke test Vitest qui monte `#app` ; `mise run check` et `mise run ci` passent en local et en CI. deps : aucune. parallel-safe : no.
- [x] **T2 Géodonnées.** `scripts/geo/build.ts` (téléchargement Natural Earth 50m + mapshaper) produit `public/geo/world-50m.topo.json`, plus `src/geo/countries.ts` (chargement et index ISO3). Ne touche ni `mise.toml` ni le README.
  Tests : au moins 170 entités ; chacune a un ISO3 sur 3 lettres et un `NAME_FR` non vide ; la France donne `FRA` (pas -99) ; les 10 pays MVP sont présents. deps : T1. parallel-safe : yes.
- [x] **T3 Schéma et validateur.** `src/schema/*` (Zod), `data/sources.json`, `data/crosscheck.config.json`, `scripts/validate.ts`, branché dans `check`.
  Tests sur fixtures :
  - une fiche valide passe ;
  - sont refusés : un fait sans `refYear`, sans `sourceId` ou avec un `sourceId` inconnu, une clé inconnue, une URL http, `refYear` trop ancien par rapport à `generatedAt`, `divergent` sans `note`, `retrievedAt` de plus de 30 j.
  deps : T1. parallel-safe : yes.
- [x] **T4 Carte interactive.** `src/map/*` et `src/main.ts` : projection, zoom/pan, survol, `tabindex` et `aria-label` FR, Entrée ou clic sélectionne le pays, qui est mis en surbrillance. Panneau minimal (nom, « fiche non disponible »).
  Tests (happy-dom) : un clic sur FRA émet `select("FRA")` ; Entrée sur un path focusé fait de même ; `aria-label` = « France » ; Échap désélectionne. deps : T2. parallel-safe : yes.
- [x] **T5 Fiche et affichage des sources.** `src/panel/*` : composant `FactValue` (valeur au format `fr`, unité, lien vers la source, année, « récupéré le », badge de confiance, info-bulle de recoupement, alerte si la donnée est ancienne), gabarit de spécialité, chargement de `/data/countries/<iso3>.json` avec parsing Zod.
  Tests :
  - chaque valeur rendue a un lien de source et une année (la requête du DOM trouve 0 fait sans source) ;
  - badge « faible » et note visibles si `divergent` ;
  - sur 404 ou JSON invalide, « fiche indisponible » s'affiche ;
  - le bandeau apparaît à 181 j.
  deps : T3, T4. parallel-safe : no (`src/main.ts`).
- [x] **T6 Banque mondiale, FMI et recoupement.** `scripts/fetch/{worldbank,imf}.ts`, `src/crosscheck.ts` (fonction pure `crossCheck(a, b, tolPct)`), snapshots `data/raw/{worldbank,imf}/`.
  Tests sur fixtures :
  - parsing de la dernière année non nulle ;
  - FMI aligné sur la même `refYear` (jamais une projection) ;
  - un écart de 4 % avec 5 % de tolérance donne `ok` ; un écart de 6 % donne `divergent` ;
  - une erreur HTTP lève une exception sans écraser le snapshot.
  deps : T3. parallel-safe : yes.
- [x] **T7 Comtrade.** `scripts/fetch/comtrade.ts`, `data/ref/{hs2-fr,m49-iso3}.json` (source citée), snapshots `data/raw/comtrade/`.
  Tests sur fixtures :
  - top 5 produits HS2 et top 5 partenaires ;
  - exclusion des agrégats (World, « Areas nes », soutes, zones franches) ;
  - recul jusqu'à la dernière année disponible (au plus année − 3, sinon erreur) ;
  - somme HS2 = total ± 1 % ;
  - les 97 chapitres HS2 ont un libellé FR.
  deps : T3. parallel-safe : yes.
- [ ] **T8 Build des 10 fiches.** `scripts/build-profiles.ts`, tâches mise `data:refresh` (réseau) et `data:build` (hors ligne), `public/data/countries/*.json` et `index.json`. Recoupe le commerce Comtrade avec la Banque mondiale et calcule la confiance.
  Tests :
  - build déterministe : 2 exécutions donnent des octets identiques ;
  - les 10 fiches passent `validate` ;
  - la confiance est élevée/moyenne/faible selon les règles ;
  - sans donnée dans la fenêtre, pas de fiche et code de sortie ≠ 0.
  deps : T6, T7. parallel-safe : no (`mise.toml`).
- [ ] **T9 Liens morts et audit.** `scripts/check-links.ts` (ajouté à la tâche `ci`), `.github/workflows/audit.yml` (cron hebdomadaire : fraîcheur par rapport à la date du jour et liens, ouverture d'une issue).
  Tests avec serveur HTTP local : 404 et DNS font échouer ; 429 donne un avertissement ; 3 essais ; l'audit signale une fiche avec `generatedAt` plus vieux que 180 j. deps : T8. parallel-safe : yes (vs T10).
- [ ] **T10 Politique et dirigeants.** `scripts/fetch/{owid,wikidata}.ts` (User-Agent générique), section politique dans le builder et dans `src/panel/politics.ts`, texte « Selon V-Dem (année) : … » avec lien vers la définition, « Chef de l'État au <date> ».
  Tests sur fixtures :
  - mapping RoW 0 à 3 vers les libellés FR ;
  - Wikidata : rang préféré, exclusion des déclarations avec P582, libellé fr ;
  - l'UI rend la classification avec la mention « classification » et sa source, jamais seule.
  deps : T5, T8. parallel-safe : yes (vs T9).
- [ ] **T11 Méthodologie, crédits, déploiement.** Pages `methodologie.html` et `credits.html` (sources, licences, règles de fact-check, avertissement sur les frontières), `.github/workflows/pages.yml`, `base` Vite, smoke test Playwright dans `ci` (Tab jusqu'à la France, Entrée, le PIB s'affiche avec sa source).
  Tests : le smoke test e2e passe ; toutes les sources du registre sont listées sur la page des crédits (test unitaire). deps : T10, décision humaine n°1. parallel-safe : no.
- [ ] **T12 (M4) Repères d'actualité.** Schéma `NewsItem` (date, résumé FR de 300 caractères au plus, au moins 2 sources de domaines distincts, `expiresAt` à 120 j au plus), validation, masquage des entrées expirées dans l'UI, signalement dans l'audit.
  Tests : une entrée avec une seule source ou deux URL du même domaine est refusée ; une entrée expirée est masquée ; l'audit liste les entrées expirées. deps : T10, décision humaine n°5. parallel-safe : yes.
