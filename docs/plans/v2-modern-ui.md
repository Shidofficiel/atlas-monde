# Plan V2 : interface moderne, code lisible, pays sans fiche, mots simples

Suite du MVP (`docs/plans/world-map-mvp.md`). Couvre les demandes 1 à 4. Les mises à jour des données et l'historique sont dans `docs/plans/data-updates-and-history.md`.

## 1. Goal / non-goals
**Fait =**
- la carte occupe toute la fenêtre (100dvh), dans un thème sombre « poste de contrôle » décrit dans `DESIGN.md`. La barre du haut et la fiche flottent au-dessus de la carte ;
- le nom des pays est écrit sur la carte. Les 10 pays avec fiche sont toujours nommés ; les autres selon la place et le zoom, sans chevauchement ;
- quand un pays est choisi, des flèches partent vers ses 5 premiers clients (ventes) ou arrivent de ses 5 premiers fournisseurs (achats), avec un bouton pour passer de l'un à l'autre. Chaque flèche affiche au survol, au focus ou au toucher sa valeur, sa part, sa source, son année et sa fiabilité ;
- la fiche devient une carte courte : 3 ou 4 chiffres clés et 2 phrases simples. Tout le détail (provenance complète, recoupement, notes, codes SH) est dans une partie « Sources et détails » repliée mais présente dans le DOM ;
- les pays sans fiche ont un style nettement différent (hachures, contour pointillé, pas de lueur), et pas seulement une autre couleur. Une légende l'explique. Ils ne sont plus dans l'ordre de tabulation, et un clic affiche un court message « Pas encore de fiche pour X » sans ouvrir de fiche ;
- tous les textes utilisent des mots simples. Les mots difficiles qui restent (PIB, V-Dem, SH…) sont des « termes » : un bouton qui ouvre une courte explication, utilisable au clavier, au toucher et au lecteur d'écran ;
- le code front est découpé en modules courts et nommés clairement (un helper DOM unique, un état central, une couche par fichier pour la carte), sans code mort (vérifié par `knip` dans `check`) ;
- toutes les règles du MVP tiennent toujours : 0 valeur affichée sans source, année, date de récupération et fiabilité (test DOM). Le texte simplifié ne change aucun chiffre (test d'invariance des nombres). La validation reste bloquante.

**Non-goals :** globe 3D ou WebGL, thème clair, comparaison de pays, nouveaux pays, nouvelles données (hors historique, voir l'autre plan), traduction, sons.

## 2. Design
**Langage visuel (à détailler dans `DESIGN.md`, tâche V2) :**
- fond bleu nuit (`#070b14`), pays avec fiche en verre sombre avec un contour cyan lumineux, pays survolé ou choisi plus lumineux ;
- pays sans fiche : gris ardoise plat, hachures SVG (`<pattern>`), contour pointillé, opacité réduite. La légende montre les deux styles côte à côte ;
- flèches : ventes en ambre, achats en cyan, **avec une pointe de flèche et un sens de défilement** (la couleur n'est jamais le seul indice) ;
- police : pile système par défaut. Une police libre (licence OFL) auto-hébergée reste possible si elle pèse moins de 30 Ko ; aucun CDN tiers ;
- les jetons de design (couleurs, espacements, rayons, durées) sont des variables CSS dans `src/styles/tokens.css`. Contraste AA partout (4,5:1 pour le texte, 3:1 pour les contours), à vérifier avec axe. `forced-colors` est géré (contours système).

**Interaction :** survol ou focus d'un pays : nom et mention « fiche disponible » ou « pas de fiche ». Clic, Entrée ou Espace : zoom doux vers le pays, ouverture de la carte et des flèches (ventes par défaut). Échap ferme la carte, puis remet le zoom. Recherche « Chercher un pays » (combobox ARIA) avec les 240 entités, les pays sans fiche marqués « pas de fiche ». Lien direct `#FRA` (hash), pour partager un pays.

**Mobile (< 720 px) :** la carte devient un panneau en bas (45 % de la hauteur, bouton « Agrandir »). Zoom à deux doigts (déjà géré par d3-zoom). Cibles tactiles de 44 px au moins. Moins d'étiquettes. Les termes s'ouvrent au toucher.

**Mouvement :** flèches tracées en 600 ms (`stroke-dashoffset`), défilement lent dans le sens du flux, zoom vers le pays en 750 ms (d3-transition, déjà installé par d3-zoom, à déclarer en dépendance). Avec `prefers-reduced-motion: reduce` : aucune animation, flèches statiques, zoom immédiat. Un test vérifie ce mode.

**Budget de performance (vérifié en CI par `scripts/size-budget.ts`) :** JS de la page carte ≤ 80 Ko gzip (55 Ko aujourd'hui), CSS ≤ 15 Ko gzip, géodonnées inchangées (145 Ko gzip). Recalcul des étiquettes ≤ 8 ms à la fin d'un zoom (une fois, pas à chaque image). Pas de `filter: blur` animé sur la carte : la lueur est un contour doublé, pas un filtre SVG.

**Modules (front) :**
```
src/dom.ts                  el(tag, text?, attrs?) : un seul helper (aujourd'hui copié dans panel.ts et fact.ts)
src/app/store.ts            createStore<State>() : { get, set, subscribe } ; State = { selected, coverage, profile, flow }
src/app/coverage.ts         loadCoverage() lit public/data/countries/index.json (déjà généré) -> Set<iso3>
src/map/{projection,zoom,controls}.ts, src/map/layers/{countries,labels,flows}.ts : une couche = { mount(svg), update(state) }
src/card/{card,headline,details}.ts   remplace src/panel/panel.ts ; details.ts réutilise renderFactValue
src/text/{plain,glossary}.ts          gabarits simples et lexique ; specialty.ts devient une fonction de plain.ts
src/ui/{term,toast,legend,search}.ts  composants génériques
src/styles/{tokens,base,map,card,pages}.css   style.css découpé
```
`app.ts` ne fait plus que relier le store aux couches et à la carte. Chaque couche ne lit que l'état, elle ne s'appelle jamais directement avec une autre.

**Flèches commerciales, règles d'honnêteté :**
- elles viennent seulement de `economy.exportPartners` / `importPartners` du pays choisi : ce sont ses 5 premiers partenaires **déclarés par lui** à UN Comtrade (année `refYear`). La légende dit « déclaré par la France, UN Comtrade 2025 », jamais « échanges entre A et B ». Les pays sans fiche n'ont jamais de flèche qui part d'eux ;
- épaisseur proportionnelle à `sharePct` (échelle racine carrée, légende avec 2 tailles repères). La légende donne la part couverte par les 5 flèches (somme des `sharePct` affichés, présentée comme telle) : le reste n'est pas dessiné ;
- postes écartés (`excluded` : « Other Asia, nes », « Areas, nes », soutes…) : **aucune flèche**, faute de lieu. Ils vont dans une pastille « Hors carte » avec leur part, leur libellé source et leur note (ex. Arabie saoudite : 49,6 % en « Other Asia, nes », où Taïwan n'est pas publiée à part). Aucune flèche n'est tracée vers Taïwan ni vers un lieu deviné ;
- partenaire dont l'ISO3 n'a pas de forme sur la carte (aucun aujourd'hui, vérifié sur les 10 fiches) : même pastille « Hors carte (pas de forme sur la carte) », jamais de point approximatif. Un test du build échoue si cela arrive sans être géré ;
- point d'arrivée : centre visuel du plus grand polygone (pas le centroïde, que la Guyane et les autres territoires d'outre-mer peuvent tirer hors de la métropole) ; petits pays (Singapour, Hong Kong) : point de 3 px ;
- accessibilité : chaque flèche est un `<path tabindex="0" role="img">` avec un `aria-label` complet (« Vers l'Inde : 2,9 % des ventes, 8,9 milliards de dollars US, UN Comtrade 2025, fiabilité moyenne »). La même liste existe en texte dans la carte. Le survol d'une ligne de la liste allume sa flèche.

**Mots simples, sans changer le sens :**
- `plain.ts` : gabarits fixes remplis avec les données, comme `specialty.ts` aujourd'hui (ex. « La France vend surtout des machines : 18 % de ses ventes à l'étranger »). Pas de texte libre, pas d'adjectif qui juge (« riche », « petit ») ;
- `glossary.ts` : `{ id, term, short (≤ 160 caractères), longUrl? }`. Les définitions ne contiennent aucun chiffre (test). Les catégories V-Dem gardent leur nom officiel, avec une explication simple et un lien vers la définition V-Dem ;
- libellés : « confiance élevée/moyenne/faible » devient « fiabilité : bonne (2 sources d'accord) / moyenne (1 source) / faible (sources en désaccord) ». Même donnée, même valeur dans le DOM (`data-confidence`) ;
- composant `term` : modèle « toggletip » (un `<button>` avec `aria-expanded`, une bulle avec l'API Popover et `role="status"`). Il s'ouvre au clic, au toucher, avec Entrée ou Espace, et se ferme avec Échap ou en cliquant ailleurs. Les attributs `title` actuels (recoupement, valeur exacte) passent dans ce composant, car `title` ne marche ni au toucher ni au clavier.

**Erreurs :** géodonnées absentes : message actuel. `index.json` absent : tous les pays sont traités comme « fiche non vérifiée » et restent cliquables (comportement du MVP), plus un avertissement dans la console. Fiche 404 ou JSON invalide : « fiche indisponible » dans la carte, pas de flèches.

## 3. Infra
Rien de nouveau : GitHub Pages et Actions (0 €). Nouvelles dépendances de dev, toutes libres et gratuites : `@axe-core/playwright` (MPL-2.0), `knip` (ISC). `d3-transition` (ISC) est déjà installé. Quand passer à autre chose : un vrai globe 3D ou plus de 5 000 entités demanderaient MapLibre/WebGL, à ne pas faire maintenant.

## 4. Risks / decisions for the human
1. **Pays sans fiche hors de l'ordre de tabulation.** (a) Retirés de Tab, annoncés « pas de fiche » au survol et trouvables avec la recherche (recommandé : on passe de 240 à 10 arrêts de tabulation). (b) Garder les 240 arrêts, avec un style différent. Le test e2e de la France change dans les deux cas.
2. **Avertissement sur les frontières.** Aujourd'hui c'est un bandeau. Recommandé : une ligne courte toujours visible en bas de l'écran (« Frontières : vue Natural Earth, certaines sont contestées »), avec un terme qui ouvre le texte complet. Autre option : garder le bandeau, qui prend de la place sur la carte plein écran.
3. **Noms des régimes.** Recommandé : garder les noms officiels V-Dem (« autocratie électorale »), avec une explication simple en terme. Les reformuler (« élections mais pas libres ») serait plus simple, mais c'est un choix éditorial public qui pourrait trahir la définition.
4. **Sens des flèches.** Recommandé : seulement ce que le pays choisi déclare (ses 5 premiers partenaires), un sens à la fois. Dessiner aussi les chiffres « miroir » (ce que le partenaire déclare) doublerait les chiffres, qui ne concordent pas toujours.

## 5. Milestones
- **M0 Fondations (en série) :** V1 ‖ V2. Aucun changement visible, tests verts, `DESIGN.md` validé.
- **M1 Carte plein écran :** V3, V4, V5. Nouveau thème, pays sans fiche distincts, composant `term`.
- **M2 Fiche courte et noms sur la carte :** V6, V7.
- **M3 Flèches et mouvement :** V8, V9, V10.
- **M4 Finitions :** V11, V12, V13, V14.

Ordre (2 implémenteurs au plus, chaque paire touche des fichiers disjoints) :
V1 ‖ V2 → V3 → (V4 ‖ V5) → (V6 ‖ V7) → (V8 ‖ V12) → (V9 ‖ V10) → (V11 ‖ V13) → V14.
V1 passe en premier et seul sur le code, car il pose les frontières de modules (`app.ts`, `style.css`, `map.ts`) que toutes les tâches suivantes touchent. Ensuite, la voie « carte » (`src/map/**`, `styles/map.css`) et la voie « fiche et texte » (`src/card/**`, `src/text/**`, `src/ui/**`, `styles/card.css`) avancent en parallèle. Chaque tâche ajoute son propre fichier e2e (`e2e/<sujet>.spec.ts`) au lieu de modifier `smoke.spec.ts`. V12 (scripts) n'a aucun fichier commun avec le front.

## 6. Tasks
- [ ] **V1 Frontières de modules (sans changement visible).** `src/dom.ts`, `src/app/store.ts`, `src/app/coverage.ts`, découpe de `map.ts` en `projection`, `zoom`, `controls` et `layers/countries`, découpe de `style.css` en `src/styles/*.css`, `app.ts` réduit au câblage.
  Tests : store (set notifie les abonnés une fois, pas de notification si la valeur est identique) ; `loadCoverage` sur fixture, et sur 404 renvoie `null` ; tous les tests existants passent sans être modifiés, sauf leurs imports. deps : aucune. parallel-safe : no.
- [x] **V2 `DESIGN.md`.** Document seul, à la racine : palette et contrastes, typographie, jetons, styles avec fiche et sans fiche, flèches, mouvement, règles mobiles, budget. Il sert de référence à la revue de V3 à V11.
  Tests : aucun (document) ; chaque couple de couleurs texte/fond listé porte son rapport de contraste. deps : aucune. parallel-safe : yes.
- [ ] **V3 Coque plein écran.** `index.html`, `src/app.ts`, `src/styles/{tokens,base}.css` : carte en 100dvh, barre du haut flottante (titre, liens Méthodologie et Crédits), ligne des frontières (décision n°2), conteneur de la carte (en bas sur mobile) avec le contenu actuel de la fiche, bouton Fermer.
  Tests : happy-dom, la carte est montée dans `#app` et la fiche a `aria-live` et un bouton « Fermer » qui remet `selected` à `null` ; e2e `layout.spec.ts` : le SVG couvre au moins 95 % de la fenêtre en 1280×800 et en 390×844 ; `smoke.spec.ts` reste vert. deps : V1, V2. parallel-safe : no.
- [ ] **V4 Pays sans fiche.** `src/map/layers/countries.ts`, `src/ui/{legend,toast}.ts`, `styles/map.css` : `data-has-profile`, hachures, `tabindex="-1"`, `aria-disabled="true"`, message au clic, légende.
  Tests : avec une couverture {FRA}, FRA a `tabindex=0`, l'Allemagne `-1` et `aria-disabled` ; un clic sur l'Allemagne n'appelle pas `load` et affiche le message ; la légende montre les 2 états ; e2e : moins de 20 Tab pour atteindre la France (adapter `MAX_TABS`). deps : V3, décision n°1. parallel-safe : yes (vs V5).
- [ ] **V5 Termes et lexique.** `src/ui/term.ts`, `src/text/glossary.ts` (PIB, exportation, importation, biens, SH, partenaire, recoupement, fiabilité, V-Dem et ses 4 catégories, forme constitutionnelle, agrégat « nes »).
  Tests : Entrée ouvre la bulle, Échap la ferme et rend le focus au bouton ; `aria-expanded` suit l'état ; aucune définition ne contient de chiffre ; chaque catégorie V-Dem a un lien https ; chaque id de terme utilisé existe. deps : V1. parallel-safe : yes (vs V4).
- [ ] **V6 Fiche courte en mots simples.** `src/card/*`, `src/text/plain.ts` (qui reprend `specialty.ts`), suppression de `src/panel/panel.ts` et du code mort ; `fact.ts` passe dans `card/details.ts`, avec les `title` remplacés par des termes.
  Tests : invariance des nombres (pour les 10 vraies fiches, chaque nombre du texte simple est égal à une valeur formatée de la fiche) ; 0 fait sans source ni année dans le DOM, partie repliée comprise ; phrases de 20 mots au plus ; les mots « PIB », « SH », « recoupement », « nes » n'apparaissent que dans un terme ; `data-confidence` inchangé. deps : V3, V5. parallel-safe : yes (vs V7).
- [ ] **V7 Noms sur la carte.** `src/map/layers/labels.ts` : centre visuel du plus grand polygone, priorité aux pays avec fiche puis par surface, anti-chevauchement glouton par boîtes, recalcul à la fin du zoom, `aria-hidden`.
  Tests : les 10 pays avec fiche ont une étiquette à k=1 ; aucune paire de boîtes ne se chevauche ; l'étiquette de la France est en métropole (pas en Guyane) ; plus d'étiquettes à k=4 qu'à k=1 ; recalcul ≤ 8 ms sur les 240 entités (test de perf indicatif). deps : V4. parallel-safe : yes (vs V6).
- [ ] **V8 Flèches commerciales.** `src/map/layers/flows.ts`, bascule Ventes/Achats et pastille « Hors carte » dans `src/card/flows.ts`, règles d'honnêteté ci-dessus.
  Tests : FRA en ventes donne 5 flèches vers les ISO3 de `exportPartners`, dans l'ordre ; épaisseur croissante avec `sharePct` ; `aria-label` avec valeur, source, année et fiabilité ; SAU : « Other Asia, nes » 49,6 % est dans la pastille et n'a pas de flèche ; un ISO3 absent de la carte va dans la pastille ; la bascule passe à `importPartners` ; fiche en erreur : 0 flèche. deps : V6, V7, décision n°4. parallel-safe : no.
- [ ] **V9 Mouvement.** `src/map/zoom.ts`, `styles/*.css` : zoom doux vers le pays, tracé des flèches, défilement, mode `prefers-reduced-motion`.
  Tests : e2e avec `reducedMotion: 'reduce'`, aucune animation en cours (`document.getAnimations().length === 0`) ; sans ce mode, le zoom finit sur le pays (sa boîte est visible) ; Échap remet le zoom. deps : V8. parallel-safe : yes (vs V10).
- [ ] **V10 Recherche et lien direct.** `src/ui/search.ts`, `src/app/hash.ts` : combobox ARIA (flèches, Entrée, Échap), `#FRA` à l'ouverture, hash mis à jour à la sélection.
  Tests : taper « fra » propose France ; Allemagne est marquée « pas de fiche » et sa sélection affiche le message de V4 ; `#JPN` au chargement ouvre le Japon ; `#XXX` est ignoré sans erreur. deps : V4. parallel-safe : yes (vs V9).
- [ ] **V11 Pages Méthodologie et Crédits.** `src/pages/*`, `styles/pages.css` : nouveau thème, section « Lexique » générée depuis `glossary.ts`, textes simplifiés sans rien perdre de la méthode.
  Tests : chaque terme du lexique apparaît sur la page Méthodologie ; chaque source du registre est toujours dans Crédits (test existant) ; axe sans violation sur les 2 pages. deps : V5, V3. parallel-safe : yes (vs V13).
- [ ] **V12 Scripts lisibles.** `scripts/build-profiles.ts` (641 lignes) découpé en `scripts/build/{measures,rankings,politics,io}.ts`, `scripts/fetch/comtrade.ts` en parse et fetch ; noms et petites fonctions, sans changement de sortie.
  Tests : `data:build` produit des octets identiques à main (test de déterminisme existant, plus une comparaison avec les fiches versionnées) ; tous les tests de scripts passent ; aucun fichier de plus de 250 lignes. deps : aucune. parallel-safe : yes (vs tout le front).
- [ ] **V13 Garde-fous qualité.** `scripts/size-budget.ts` (dans `ci`), `e2e/a11y.spec.ts` (axe : carte, fiche ouverte, terme ouvert), `knip` dans `check`.
  Tests : le budget échoue sur un bundle gonflé (fixture) ; axe sans violation « serious » ou « critical » ; knip ne trouve aucun export inutilisé. deps : V9. parallel-safe : yes (vs V11).
- [ ] **V14 Relecture et décisions.** Passe finale de nommage et de code mort sur `src/`, entrées dans `docs/decisions.md` (thème, flèches, tabulation), README (captures).
  Tests : `mise run ci` vert ; knip vert. deps : V8 à V13. parallel-safe : no.
