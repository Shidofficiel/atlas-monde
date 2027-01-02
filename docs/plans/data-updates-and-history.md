# Plan : mises à jour des données et historique

Demande 5. **Plan seulement : rien n'est lancé avant l'accord de l'humain sur la section 4.** L'interface est traitée dans `docs/plans/v2-modern-ui.md`.

## 1. Goal / non-goals
**Fait =**
- un workflow GitHub Actions mensuel (et lançable à la main) exécute `mise run data:refresh`, puis `mise run ci`. Il ouvre une PR `data/refresh-AAAA-MM` dont la description résume les changements fiche par fiche (ancienne → nouvelle valeur, année, fiabilité, dirigeants, régime). Si le build ou la validation échoue, il ouvre ou complète une issue `data-refresh` avec l'erreur, sans jamais toucher `main` ;
- aucune PR de données n'est fusionnée sans relecture humaine (décision n°1) ;
- l'audit hebdomadaire signale aussi, sans rien écrire dans les données : un changement de dirigeant sur Wikidata depuis la dernière fiche, un rapport V-Dem attendu mais pas encore repris, une surcharge éditoriale à revérifier ;
- chaque mise à jour fusionnée reçoit un tag git `data-AAAA-MM-JJ` et une Release GitHub avec le même résumé. Cela donne un historique consultable sans rien coder côté site ;
- (après la décision n°3) des séries annuelles sourcées (PIB, population, parts des secteurs, régime) sont affichées en mini-graphique dans la fiche, chaque point avec sa source, son année, sa date de récupération et sa fiabilité.

**Non-goals :** base de données, backend, mise à jour en temps réel, historique des dirigeants (les dates de début et de fin Wikidata demandent une vérification à part), historique des partenaires commerciaux (flèches dans le temps), actualités (T12).

## 2. Design
**Cadence par source** (à confirmer au premier cycle : le workflow note la date de publication vue à chaque fois) :
| Source | Rythme de publication | Ce qui change | Automatique / humain |
|---|---|---|---|
| Banque mondiale (WDI) | plusieurs mises à jour par an | nouvelle année, révisions | automatique (refresh mensuel) |
| FMI DataMapper (WEO) | 2 éditions par an (avril, octobre) | recoupement PIB et population ; `vintage` change | automatique ; `alignImf` refuse déjà les projections |
| UN Comtrade (aperçu) | continu, au fil des déclarations | année N souvent disponible en N+1 | automatique, environ 15 min (429 : 5 s entre appels, 60 s avant un nouvel essai) |
| OWID / V-Dem (série) | 1 fois par an, après la sortie de V-Dem (mars) | classe de l'année suivante | automatique, mais le build refuse toute année que `vdem-row.json` ne confirme pas |
| `data/ref/vdem-row.json` | Democracy Report annuel (mars) | 10 lignes du tableau, page, SHA-256 | **humain** : reprendre le PDF, tel qu'imprimé |
| Wikidata | continu | dirigeants, forme constitutionnelle | automatique, plus veille hebdomadaire (audit) ; le diff est toujours relu |
| `editorial-overrides.json` (SPA) | sans rythme | la date de récupération doit rester à 30 j de la fiche | **humain** : revérifier la source à chaque refresh |
| `editorial-notes.json` | quand un écart `divergent` change | texte de la note | **humain** : le build échoue et demande de relire la note |

**Règle des 30 jours et audit :** la validation mesure `generatedAt − retrievedAt ≤ 30 j`, avec `generatedAt` = la plus récente date de récupération des snapshots. Conséquences :
- un refresh partiel (par exemple Wikidata seul) fait échouer la validation dès que les autres snapshots ont plus de 30 jours. C'est voulu : une fiche reste cohérente dans le temps. Le workflow lance donc toujours le refresh complet ;
- la surcharge SPA échoue à chaque refresh : un humain doit la revérifier et mettre à jour sa date, ou la supprimer si Wikidata est corrigé. La PR de refresh le signale en tête ;
- l'audit (lundi) garde son seuil de 180 jours, aligné sur le bandeau. Avec un refresh mensuel, il ne se déclenche que si les PR de données restent sans relecture environ 5 mois. Il reste le filet de sécurité, sans casser `main`.

**Automatisation (`.github/workflows/data-refresh.yml`) :**
- `schedule` le 3 de chaque mois, plus `workflow_dispatch` ; `concurrency: data-refresh` ; délai maximum 60 min ;
- étapes : `data:refresh`, puis `node scripts/data-diff.ts origin/main` (résumé en markdown), puis `mise run ci`. Si tout passe, commit sur `data/refresh-AAAA-MM`, PR avec le résumé et le label `data`. Sinon, l'issue `data-refresh` reçoit la sortie d'erreur (la dernière PR n'est pas mise à jour) ;
- limite de GitHub : une PR ouverte avec `GITHUB_TOKEN` ne déclenche pas `ci.yml`. Solution sans secret : ajouter `workflow_dispatch` à `ci.yml` et lancer `gh workflow run ci.yml --ref <branche>` ; les checks s'attachent alors au commit de la PR ;
- droits : `contents: write`, `pull-requests: write`, `issues: write`, `actions: write`, pour ce seul workflow ;
- après fusion, `data-release.yml` (push sur `main` qui touche `public/data/**`) crée le tag et la Release à partir du même résumé.

**`scripts/data-diff.ts` (pur, testé) :** `diffProfiles(before: CountryProfile[], after: CountryProfile[]): ProfileChange[]`, avec `ProfileChange = { iso3, path, before?, after?, kind: "value"|"refYear"|"confidence"|"label"|"added"|"removed" }`. `renderChanges()` produit le markdown, avec en tête les changements sensibles (dirigeants, régime, passage en fiabilité faible, écart de plus de 10 %). Les changements de date de récupération seule sont résumés en une ligne.

**Options d'historique :**
| Option | Ce qu'on garde | Coût | Bénéfice | Verdict |
|---|---|---|---|---|
| A. Historique git seul, plus tags et Releases | chaque fiche publiée, datée | ~0 (le diff sert aussi à la PR) | traçabilité complète (« qu'affichait-on le 3 mars ? »), zéro schéma | **oui, tout de suite** |
| B. Archives par édition (`public/data/archive/AAAA-MM/`) | copie figée servie par le site | ~200 Ko par édition ; validateur et vérification des liens à adapter (liens qui meurent, fraîcheur à ignorer) | liens permanents citables depuis le site | non pour l'instant (A suffit : le tag donne la même chose sur GitHub) |
| C1. Séries annuelles des sources (`public/data/history/<iso3>.json`) | valeur par année, telle que publiée par la source | schéma et validateur en plus, mini-graphique ; **aucun appel réseau de plus** : les snapshots contiennent déjà 30 ans (Banque mondiale), toute la série (FMI) et 10 ans (OWID) | pédagogique : « comment le PIB a évolué » | **oui, après décision n°3** |
| C2. Nos révisions successives dans l'UI | valeurs publiées à chaque édition | JSON qui grossit à chaque refresh | intéresse les experts, embrouille les débutants | non (A le couvre) |

Recommandation : **A maintenant, C1 ensuite**. B seulement si on doit citer des versions depuis le site.

**Impact sur le schéma (C1) :** nouveau fichier, la fiche `CountryProfile` ne change pas.
```ts
SeriesPoint = { refYear; value: number; confidence; crossCheck?: CrossCheck }  // mêmes règles de recoupement
Series  = { sourceId; queryUrl; humanUrl; retrievedAt; unit; points: SeriesPoint[] }   // triés, années uniques
CountryHistory = { iso3; generatedAt; series: { gdp, population: Series; agri, industry, services: Series;
                   regime: { ...provenance sans refYear; points: { refYear; code: 0|1|2|3; labelFr }[] } } }
```
Validation (bloquante) :
- même `generatedAt` que la fiche ;
- le dernier point doit être égal à la valeur de la fiche (même année, même valeur) ;
- aucune année FMI ≥ année de l'édition WEO (règle `alignImf`) ;
- pour le régime, seules les années ≤ l'année de `vdem-row.json` sont acceptées ;
- 10 ans au plus ;
- un point `divergent` doit avoir une note (décision n°3).

Le commerce (total des biens) reste hors historique tant que Comtrade n'a qu'une année par snapshot. Un rattrapage coûterait environ 200 appels, soit 17 min une fois, puis 20 appels par an (tâche optionnelle D9).

**Erreurs :** une API en panne arrête le refresh, garde les snapshots (comportement actuel) et ouvre une issue. Un 429 Comtrade persistant depuis les IP de GitHub fait pareil (voir décision n°2). Si `history/<iso3>.json` manque ou est invalide, le mini-graphique est masqué et la fiche reste affichée.

## 3. Infra
| Élément | Choix | Coût |
|---|---|---|
| Cron de refresh, tags, Releases | GitHub Actions (dépôt public) | 0 € |
| Stockage de l'historique | git et Releases ; C1 ajoute environ 5 Ko par pays | 0 € |
| Secrets | aucun (option : clé Comtrade gratuite, voir décision n°2) | 0 € |

Quand évoluer : plus de 30 pays, ou des 429 à chaque refresh : clé Comtrade gratuite ou import BACI (CEPII). Un dépôt de plus de 1 Go (improbable avant des années) : déplacer `data/raw` en artefacts de Release.

## 4. Risks / decisions for the human
1. **Fusion des PR de données.** (a) Toujours relues par un humain (recommandé : dirigeants et régime sont des affirmations publiques). (b) Fusion automatique quand seules les dates de récupération changent. (c) Fusion automatique si CI est vert (contraire à « aucune fausse info »). Dans tous les cas, ces PR sont exclues de la fusion automatique des agents.
2. **Comtrade depuis GitHub Actions.** L'aperçu sans clé peut répondre 429 plus souvent depuis des IP partagées. (a) Essayer sans clé, et passer à (b) si 2 refresh de suite échouent (recommandé). (b) Clé gratuite (inscription, secret `COMTRADE_KEY`). (c) Lancer le refresh à la main sur le VPS.
3. **Historique C1 : notes des écarts passés.** Recouper chaque année passée peut faire apparaître beaucoup de `divergent`, qui exigent aujourd'hui une note humaine. (a) Note générée par gabarit et factuelle pour les points passés seulement (« les deux sources diffèrent de X %, cause non établie ») : recommandé. (b) Note humaine pour chaque point (coûteux). (c) Pas de recoupement pour l'historique (contraire à la règle du MVP).
4. **Surcharge SPA revérifiée tous les mois.** (a) Garder la règle des 30 jours : un humain revérifie à chaque refresh (recommandé, c'est le but). (b) Fenêtre de 90 jours pour les surcharges éditoriales (le validateur change, et la règle devient moins stricte).
5. **Forme publique de `history/*.json`.** Une fois publié, d'autres peuvent s'en servir : le schéma devient un contrat. Recommandé : un champ `schemaVersion: 1` dès le départ.

## 5. Milestones
- **H0 Diff et runbook :** D1, D2. Utile même pour les refresh manuels.
- **H1 Refresh automatique :** D3, D4 (après décisions n°1 et n°2).
- **H2 Veille :** D5.
- **H3 Historique visible (après décision n°3) :** D6, D7, D8, puis D9 en option.

Ordre conseillé avec le plan V2, 2 implémenteurs au plus. Les tâches D ne touchent que `scripts/`, `.github/` et `docs/`, sauf D8. D1 démarre après V12 (découpe de `build-profiles.ts`), en parallèle de la voie front. D8 vient après V6 (fiche courte).

## 6. Tasks
- [ ] **D1 Diff des fiches.** `scripts/data-diff.ts` (+ test), tâche mise `data:diff`.
  Tests sur fixtures : un PIB changé donne `kind: "value"` avec avant et après ; un changement de dirigeant est classé sensible, en tête ; un changement de date seule donne une ligne de synthèse ; une fiche ajoutée ou retirée est signalée ; la sortie est déterministe. deps : V12. parallel-safe : yes.
- [ ] **D2 Runbook.** `docs/runbook-data.md` : relire une PR de données, revérifier la surcharge SPA, mettre à jour `vdem-row.json` (PDF, page, SHA-256), réécrire une note `divergent`, et que faire après un 429. Lien depuis CONTRIBUTING.
  Tests : aucun (document) ; chaque commande citée existe dans `mise.toml` (test unitaire qui lit le runbook). deps : D1. parallel-safe : yes.
- [ ] **D3 Workflow de refresh.** `.github/workflows/data-refresh.yml`, `workflow_dispatch` dans `ci.yml`, `scripts/refresh-report.ts` (texte de la PR ou de l'issue).
  Tests : `refresh-report` en succès donne le titre et le résumé du diff ; en échec, la sortie d'erreur tronquée à 60 000 caractères ; surcharge SPA trop ancienne : avertissement en tête ; lancement manuel sur une branche de test qui ouvre bien une PR (vérifié une fois, noté dans decisions.md). deps : D1, décisions n°1 et n°2. parallel-safe : no (`ci.yml`).
- [ ] **D4 Tags et Releases.** `.github/workflows/data-release.yml` : au push sur `main` qui touche `public/data/**`, tag `data-<generatedAt>` et Release avec le diff par rapport au tag précédent.
  Tests : `scripts/release-notes.ts` sur fixtures (premier tag sans précédent ; tag déjà existant ignoré, sans erreur). deps : D1. parallel-safe : yes (vs D3).
- [ ] **D5 Veille dans l'audit.** `scripts/audit.ts` : dirigeants Wikidata actuels comparés aux fiches (10 requêtes SPARQL, même parseur que `fetch/wikidata.ts`) ; rappel V-Dem (après le 1er avril, si l'année de `vdem-row.json` < année − 1) ; surcharge dont la date de récupération dépasse 30 j.
  Tests : fixture Wikidata avec un autre chef du gouvernement, signalé dans le rapport ; 2 avril 2027 avec un rapport de 2025 : rappel ; 15 mars : pas de rappel ; le rapport reste vide quand tout est à jour (pas d'issue). deps : D1. parallel-safe : yes (vs D3, D4).
- [ ] **D6 Schéma de l'historique.** `src/schema/history.ts`, règles dans `scripts/validate.ts`.
  Tests : un historique valide passe ; sont refusés : des années non triées ou en double, un dernier point différent de la fiche, une année FMI de projection, un point `divergent` sans note, une année de régime au-delà de `vdem-row.json`, une clé inconnue, un `generatedAt` différent de celui de la fiche. deps : décisions n°3 et n°5. parallel-safe : yes.
- [ ] **D7 Build de l'historique.** `scripts/build/history.ts`, appelé par `data:build` ; `public/data/history/<iso3>.json` tiré des snapshots existants, sans réseau.
  Tests : build déterministe (octets identiques) ; les 10 historiques passent D6 ; 10 ans au plus ; le dernier point est égal à la fiche ; note générée par gabarit pour les écarts passés (si décision n°3 a). deps : D6. parallel-safe : no (`mise.toml`).
- [ ] **D8 Mini-graphique dans la fiche.** `src/card/history.ts` : courbe SVG (d3-shape, ISC), chaque point focusable avec un `aria-label` complet, tableau équivalent dans « Sources et détails », masqué si l'historique manque.
  Tests : 0 point sans source ni année dans le DOM ; Tab parcourt les points ; historique 404 : fiche affichée, pas de graphique ; `prefers-reduced-motion` respecté. deps : D7, V6. parallel-safe : yes.
- [ ] **D9 (option) Rattrapage du commerce.** `scripts/fetch/comtrade.ts` accepte `--years`, avec totals X/M sur 10 ans ; série commerce recoupée avec la Banque mondiale.
  Tests : fixtures de 2 années, parsing et recoupement par année ; l'attente de 5 s entre appels est conservée (fausse horloge injectée). deps : D7. parallel-safe : no (comtrade.ts).
