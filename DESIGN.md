# DESIGN.md : langage visuel d'atlas-monde (V2)

Référence de la revue des tâches V3 à V11 (`docs/plans/v2-modern-ui.md`). Thème unique : sombre, « poste de contrôle » futuriste, sans thème clair. Les noms ci-dessous sont les variables CSS à déclarer dans `src/styles/tokens.css` (sur `:root`), et les seules valeurs que le reste du CSS a le droit d'utiliser.

## 1. Règles qui ne bougent pas

1. **La couleur n'est jamais le seul indice.** Avec fiche / sans fiche : motif, contour et lueur. Ventes / achats : pointe, sens de défilement, trait (plein ou pointillé) et libellé.
2. **Contraste AA.** Texte : 4,5:1 au moins. Contours, icônes, flèches : 3:1 au moins (WCAG 1.4.11). Les rapports ci-dessous sont calculés (formule WCAG 2.x, luminance relative sRGB), à recalculer si une valeur change.
3. **Aucun `filter: blur`** ni ombre SVG animés sur la carte. La lueur est un contour doublé (un trait large à faible opacité sous le trait net).
4. **Aucun CDN tiers.** Pile de polices système.

## 2. Palette et contrastes

### Fonds

| Variable        | Valeur    | Usage                                                                                                                                                   |
| --------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--c-bg`        | `#070b14` | fond de la page et océan                                                                                                                                |
| `--c-surface`   | `#0d1526` | barre du haut, fiche, légende (verre : `rgb(13 21 38 / 0.82)` avec `backdrop-filter: blur(12px)` sur ces panneaux fixes seulement, jamais sur la carte) |
| `--c-surface-2` | `#16213a` | puces, lignes de liste, bulles des termes                                                                                                               |

### Texte

| Variable         | Valeur    | Sur `--c-bg` | Sur `--c-surface` | Sur `--c-surface-2` |
| ---------------- | --------- | ------------ | ----------------- | ------------------- |
| `--c-text`       | `#e8eef9` | 16,90        | 15,65             | 13,73               |
| `--c-text-muted` | `#a3b3cf` | 9,28         | 8,60              | 7,55                |

`--c-text-muted` est le texte le plus discret autorisé (pas de gris plus sombre). Texte du bouton plein : `--c-on-accent: #04121a` sur `--c-cyan` 12,02 ; sur `--c-amber` (`#1a1000`) 10,69.

### Accents

| Variable          | Valeur    | Sur `--c-bg` | Sur `--c-surface` | Sur `--c-surface-2` | Rôle                                                                                          |
| ----------------- | --------- | ------------ | ----------------- | ------------------- | --------------------------------------------------------------------------------------------- |
| `--c-cyan`        | `#3de0ff` | 12,47        | 11,55             | n/a                 | contour des pays avec fiche, flèches d'achats, liens, focus de contenu                        |
| `--c-cyan-bright` | `#9af0ff` | n/a          | n/a               | n/a                 | contour survolé ou choisi (5,78 sur `--c-land-selected`)                                      |
| `--c-amber`       | `#ffb547` | 11,20        | 10,37             | n/a                 | flèches de ventes                                                                             |
| `--c-focus`       | `#ffffff` | 19,68        | 18,22             | n/a                 | anneau de focus clavier (2 px, décalé de 2 px) ; 14,75 sur `--c-land`, 16,85 sur `--c-nodata` |

Ambre et cyan n'ont que 1,11:1 entre eux : ils ne se distinguent **que** par la couleur, d'où la règle 1 (trait plein ou pointillé, libellé, pointe).

### Fiabilité (texte coloré, toujours accompagné de son libellé)

| Variable   | Valeur    | Sur `--c-surface` | Sur `--c-surface-2` | Libellé     |
| ---------- | --------- | ----------------- | ------------------- | ----------- |
| `--c-ok`   | `#5ee0a0` | 10,97             | 9,63                | « bonne »   |
| `--c-warn` | `#ffc94d` | 11,90             | 10,45               | « moyenne » |
| `--c-bad`  | `#ff8a8a` | 8,03              | 7,05                | « faible »  |

### Pays

| Variable            | Valeur    | Rapport                                                          | Usage                           |
| ------------------- | --------- | ---------------------------------------------------------------- | ------------------------------- |
| `--c-land`          | `#0f2a3f` | fond : 1,33 (voulu)                                              | pays avec fiche, au repos       |
| `--c-land-hover`    | `#154462` |                                                                  | survol et focus                 |
| `--c-land-selected` | `#1a5a80` |                                                                  | choisi                          |
| `--c-nodata`        | `#161d2c` | fond : 1,17 (voulu)                                              | pays sans fiche                 |
| `--c-nodata-hatch`  | `#566585` | 2,89 sur `--c-nodata` (décoratif)                                | hachures                        |
| `--c-nodata-stroke` | `#7c8aa6` | 5,66 sur `--c-bg`, 4,85 sur `--c-nodata`                         | contour pointillé               |
| `--c-nodata-text`   | `#8f9db8` | 6,16 sur `--c-nodata`, 7,20 sur `--c-bg`, 6,67 sur `--c-surface` | nom et message « pas de fiche » |

Les fonds des pays ne se distinguent presque pas de l'océan : **c'est le contour qui porte la forme** (12,47 pour la fiche, 5,66 pour le sans-fiche, tous deux au-dessus de 3:1). Texte sur les pays : `--c-text` sur `--c-land` 12,67 ; `#ffffff` sur `--c-land-selected` 7,45 ; `--c-text` sur `--c-land-hover` 8,86. Flèches sur les fonds : ambre 8,40 (`--c-land`), 9,59 (`--c-nodata`) ; cyan 9,35 et 10,68.

## 3. Pays avec fiche et sans fiche

|                | Avec fiche (`data-has-profile="true"`)                                                    | Sans fiche (`data-has-profile="false"`)                                                   |
| -------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Remplissage    | `--c-land` (« verre » sombre)                                                             | `--c-nodata` plus motif `url(#hatch)`                                                     |
| Contour        | plein, 1,25 px, `--c-cyan`, doublé d'un trait de 4 px `--c-cyan` à 0,18 d'opacité (lueur) | pointillé `3 3`, 0,75 px, `--c-nodata-stroke`, pas de lueur                               |
| Motif `#hatch` | n/a                                                                                       | `<pattern>` 6x6 px, trait à 45°, 1 px, `--c-nodata-hatch`                                 |
| Survol / focus | remplissage `--c-land-hover`, contour `--c-cyan-bright`                                   | curseur `not-allowed`, aucun changement de couleur, simple info-bulle du nom              |
| Choisi         | `--c-land-selected`, contour `--c-cyan-bright` 2 px                                       | impossible                                                                                |
| Clavier        | `tabindex="0"`, anneau `--c-focus`                                                        | `tabindex="-1"`, `aria-disabled="true"` (décision : ignoré par Tab)                       |
| Clic           | ouvre la fiche                                                                            | message « X : pas encore de fiche. », ou la raison sourcée d'un pays vérifié (voir Toast) |

La **légende** (toujours visible, bas gauche sur écran large) montre les deux styles côte à côte dans une pastille de 24x16 px : « Fiche disponible (N pays) », N lu dans l'index des fiches, et « Pas de fiche ».

`forced-colors: active` : remplissages `Canvas`, contours `CanvasText` (fiche : plein 2 px ; sans fiche : pointillé 1 px), choisi `Highlight`, focus `Highlight`. Le motif est retiré.

## 4. Typographie

- `--font-sans`: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` ; `--font-mono`: `ui-monospace, "SF Mono", Menlo, Consolas, monospace` (chiffres, codes SH, ISO3). Police auto-hébergée (OFL) seulement si ≤ 30 Ko et jamais au détriment du budget (section 10).
- `font-variant-numeric: tabular-nums` sur tous les chiffres.
- Échelle (`rem`, base 16 px) : `--fs-xs: 0.75rem` (notes, sources), `--fs-sm: 0.875rem` (corps de la fiche, légende), `--fs-md: 1rem` (corps par défaut), `--fs-lg: 1.25rem` (titre de la fiche), `--fs-xl: 1.75rem` (chiffre clé). Étiquettes de pays sur la carte : 11 px à 13 px (voir section 7).
- Interligne `--lh: 1.5` (texte), `1.2` (titres et chiffres). Graisses : 400 et 600 seulement. Lignes de 70 caractères au plus. Un titre en capitales espacées (`letter-spacing: 0.08em`, `--fs-xs`, `--c-text-muted`) pour les intitulés de section.

## 5. Espacement, rayons, profondeur

- Espacement (grille de 4 px) : `--sp-1: 4px`, `--sp-2: 8px`, `--sp-3: 12px`, `--sp-4: 16px`, `--sp-5: 24px`, `--sp-6: 32px`.
- Rayons : `--r-sm: 6px` (puces, boutons), `--r-md: 12px` (fiche, barre, légende), `--r-pill: 999px`.
- Bord des panneaux : `1px solid rgb(61 224 255 / 0.22)` (`--c-edge`, décoratif : le panneau se lit par son fond, pas par son bord). Ombre : `0 8px 32px rgb(0 0 0 / 0.5)` (`--shadow-panel`), sur panneaux fixes seulement.
- Marge des éléments flottants par rapport au bord de la fenêtre : `--sp-4` (`--sp-3` sur mobile).
- Couches : `--z-map: 0`, `--z-flows: 1` (dans le SVG), `--z-ui: 10` (barre, fiche, légende), `--z-popover: 20` (termes, message), `--z-toast: 30`.

## 6. Mouvement (jetons et `prefers-reduced-motion`)

| Variable        | Valeur                           | Usage                                                            |
| --------------- | -------------------------------- | ---------------------------------------------------------------- |
| `--dur-fast`    | `150ms`                          | survol, apparition d'une bulle                                   |
| `--dur-base`    | `250ms`                          | ouverture de la fiche, bascule Ventes/Achats                     |
| `--dur-draw`    | `600ms`                          | tracé d'une flèche (`stroke-dashoffset`)                         |
| `--dur-zoom`    | `750ms`                          | zoom vers un pays (d3-transition)                                |
| `--dur-flow`    | `2400ms`                         | un cycle de défilement le long d'une flèche, linéaire, en boucle |
| `--dur-stagger` | `60ms`                           | décalage entre deux flèches qui apparaissent                     |
| `--ease-out`    | `cubic-bezier(0.22, 1, 0.36, 1)` | tout sauf le défilement                                          |

Seules `transform`, `opacity`, `stroke-dashoffset` et `fill`/`stroke` (au repos) s'animent. Les flèches apparaissent avec un léger décalage (`--dur-stagger` par flèche, 5 au plus).

**Cadrage du zoom.** Quand la fiche d'un pays s'ouvre, la carte glisse (`--dur-zoom`) vers la zone qui contient le pays **et** ses 5 destinations (points relevés sur chaque courbe), centrée dans la part de l'écran que rien ne recouvre : barre du haut, fiche (à droite sur bureau, en bas sur téléphone), ligne des frontières et boutons de zoom. Marge de 40 px, zoom entre 1 (la carte entière) et 4. Un changement Ventes/Achats recadre ; fermer la fiche ramène la carte entière. Le survol d'une flèche ne bouge jamais la vue.

**Apparition des flèches.** La moitié du zoom faite, chaque flèche se dessine de son départ à son arrivée en `--dur-draw` (un masque dont le `stroke-dashoffset` va de 1 à 0, retiré ensuite : une flèche au repos n'a pas de masque), puis sa pointe apparaît (`--dur-fast`). Un masque sert parce que `pathLength` n'est pas respecté avec `vector-effect: non-scaling-stroke` et que le trait des achats est déjà en pointillés.

**Mouvement réduit** (demandé par l'appareil avec `@media (prefers-reduced-motion: reduce)`, ou choisi par le lecteur avec le bouton « Animations réduites » des boutons de la carte, qui pose `data-motion="reduced"` sur `<html>` et est mémorisé) : tous les `--dur-*` valent `0ms` (redéfinis dans les deux cas), pas de défilement (flèches statiques, pointe visible), zoom immédiat (le code lit `--dur-zoom` : 0 veut dire sans transition), pas de tracé ni d'apparition décalée. L'information est identique. Quand c'est l'appareil qui le demande, le bouton est enfoncé et grisé. Vérifié par test (`document.getAnimations().length === 0`).

## 7. Composants

- **Barre du haut** : flottante, `--c-surface` en verre, hauteur 48 px, `--r-md`, titre à gauche, liens Méthodologie et Crédits à droite, champ « Chercher un pays » au centre (combobox). Elle ne couvre jamais plus de 56 px de la carte.
- **Ligne des frontières** : une ligne, `--fs-xs`, `--c-text-muted` sur `--c-surface` (8,60), centrée en bas, toujours visible, avec un terme qui ouvre le texte complet.
- **Fiche (carte)** : 360 px de large, ancrée à droite (`--sp-4` du bord), `--r-md`, hauteur au plus `calc(100dvh - 7rem)` avec défilement interne. En-tête fixe (hors de la partie qui défile) : la bascule Ventes/Achats à gauche, Fermer à droite, donc visibles sans faire défiler. Contenu : nom (`--fs-lg`), 3 ou 4 chiffres clés (`--fs-xl`, libellé `--fs-xs`), 2 phrases simples (`--fs-sm`), liste des partenaires, puis « Sources et détails » (`<details>`, replié, présent dans le DOM). Bouton Fermer 44 x 44 px. `aria-live="polite"`.
- **Chiffre clé** : valeur, libellé, année entre parenthèses, terme si un mot difficile reste, point de fiabilité (forme **et** libellé, pas seulement la couleur : « bonne / moyenne / faible »).
- **Bouton** : 40 px de haut (44 px sur mobile), `--r-sm`. Plein : fond `--c-cyan`, texte `--c-on-accent`. Secondaire : fond `--c-surface-2`, bord `--c-edge`, texte `--c-text`. Désactivé : `--c-nodata-text` sur `--c-surface` (6,67), pas d'ombre. Survol : éclaircit le fond de 8 % (`--dur-fast`).
- **Bascule Ventes / Achats** : 2 segments, l'actif est plein ; chaque segment porte une icône-flèche (vers l'extérieur / vers l'intérieur) et son mot. Une seule bascule, dans l'en-tête de la fiche (40 px de haut, 44 px sur mobile).
- **Bouton « Animations réduites »** : dernier des boutons de zoom de la carte, icône ⏸, `aria-pressed`, 44 x 44 px ; voir « Mouvement ».
- **Terme** (`ui/term`) : bouton souligné en pointillé (`border-bottom: 1px dotted currentColor`), `aria-expanded`, bulle en popover (`--c-surface-2`, `--r-sm`, 280 px au plus, `--fs-sm`, `role="status"`). Échap ferme et rend le focus.
- **Message « Pas de fiche »** (toast) : en bas au centre, `--c-surface-2`, `role="status"`. Pays non vérifié : « X : pas encore de fiche. », 4 s. Pays vérifié (`src/text/withheld.ts`) : « X : pas de fiche. », la phrase sourcée de `data/eligibility.json` (mots difficiles en termes), « Vérifié le … » et le lien « Source : … », 10 s. Le message reste tant que le pointeur ou le focus y est. Dans la recherche, la raison courte se lit sous le nom du pays.
- **Infobulle de flèche** : mêmes styles que la bulle du terme ; contient valeur, part, source, année, fiabilité.
- **Focus** : partout `outline: 2px solid var(--c-focus); outline-offset: 2px`. Jamais supprimé.

## 8. Étiquettes de pays (noms sur la carte)

- Texte `--c-text` sur les pays avec fiche (12,67), `--c-nodata-text` sur les autres (6,16 sur `--c-nodata`), avec un halo `paint-order: stroke; stroke: var(--c-bg); stroke-width: 3px` pour rester lisible sur les flèches.
- Taille : 13 px (avec fiche), 11 px (sans fiche), **constante à l'écran** (ne grossit pas avec le zoom : positions recalculées à la fin du zoom). Minuscules, première lettre en capitale, `font-weight: 600` (avec fiche) ou 400.
- Position : centre visuel du plus grand polygone, jamais le centroïde. Priorité : pays avec fiche (toujours affichés), puis surface décroissante. Anti-chevauchement glouton par boîtes englobantes avec 2 px de marge ; une étiquette qui ne tient pas dans son pays sans chevaucher est masquée.
- `aria-hidden="true"` : le nom accessible est celui du pays (`aria-label`), pas l'étiquette. `pointer-events: none`.

## 9. Flèches commerciales

|            | Ventes (exportations)             | Achats (importations)             |
| ---------- | --------------------------------- | --------------------------------- |
| Couleur    | `--c-amber`                       | `--c-cyan`                        |
| Sens       | du pays choisi vers le partenaire | du partenaire vers le pays choisi |
| Trait      | plein                             | pointillé `8 5`                   |
| Défilement | le long du sens du flux           | idem                              |
| Pointe     | triangle de 9 px, à l'arrivée     | idem                              |

- Courbe : arc de cercle (`A`) ou courbe quadratique dont la flèche se courbe vers le nord, courbure proportionnelle à la distance, pour ne pas traverser le centre du pays d'arrivée en ligne droite. Départ et arrivée : centre visuel du plus grand polygone ; petit pays (Singapour, Hong Kong) : point de 3 px.
- Épaisseur : `2 + 10 * sqrt(min(sharePct, 30) / 30)` px, entre 2 et 12 px (échelle fixe, la même pour tous les pays : 10 % pèse autant en France qu'en Chine), plus un trait de lueur de +4 px à 0,18 d'opacité. Légende : 2 tailles repères (« 5 % », « 25 % ») et la part couverte par les 5 flèches.
- États : au repos opacité 0,9 ; au survol d'une flèche ou de sa ligne de liste, les 4 autres passent à 0,25 et celle-ci à 1. Zone de survol et de toucher : 16 px de large au moins (trait transparent sous la flèche).
- Les flèches passent au-dessus des pays et au-dessous des étiquettes. Postes écartés (`excluded`) et partenaires sans forme : **aucune flèche**, pastille « Hors carte » (`--c-surface-2`, `--r-pill`, `--fs-xs`) avec part, libellé source et note.
- Accessibilité : `<path tabindex="0" role="img" aria-label="…">`, même liste en texte dans la fiche. L'infobulle s'ouvre au survol, au focus et au toucher.

## 10. Mobile (< 720 px)

- La fiche devient un panneau en bas : `position: fixed; inset: auto 0 0`, 45 % de `100dvh` (`--card-h-mobile: 45dvh`), `--r-md` en haut seulement, bouton « Agrandir » (passe à 85 dvh) et Fermer. La carte reste visible au-dessus ; le zoom vers le pays décale le centre vers le haut de la zone libre.
- Cibles tactiles : 44 x 44 px au moins (boutons, termes, lignes de liste, flèches : zone transparente de 24 px).
- Barre du haut : titre court, recherche qui se déplie ; 1 seule ligne de 48 px. Légende repliée en une pastille « Légende ».
- Étiquettes : avec fiche seulement, plus celles des pays de plus de 2 % de la surface visible ; 11 px. Frontières : ligne tronquée sur une ligne avec le terme « Lire ».
- Les termes s'ouvrent au toucher (pas de survol requis). `touch-action: none` sur la carte (d3-zoom gère le pincement), `overscroll-behavior: contain` sur la fiche. Taille du texte jamais sous 14 px hors étiquettes et notes.
- `100dvh` partout (jamais `100vh`), `env(safe-area-inset-*)` sur les éléments flottants.

## 11. Budget de performance

Vérifié en CI par `scripts/size-budget.ts` (tâche V13) ; toute valeur plus haute exige une entrée dans `docs/decisions.md`.

| Mesure                  | Budget                                                        | Aujourd'hui  |
| ----------------------- | ------------------------------------------------------------- | ------------ |
| JS de la page carte     | ≤ 80 Ko gzip (script et modules préchargés de `index.html`)   | 67 Ko        |
| CSS (toutes feuilles)   | ≤ 15 Ko gzip                                                  | 6 Ko         |
| Géodonnées              | inchangées, 145 Ko gzip                                       | 145 Ko       |
| Police auto-hébergée    | ≤ 30 Ko, ou pile système                                      | pile système |
| Recalcul des étiquettes | ≤ 8 ms, une fois à la fin d'un zoom                           | n/a          |
| Nœuds SVG               | un `<path>` par pays (240), au plus 240 étiquettes, 5 flèches | n/a          |

Règles : pas de `filter` SVG ni `blur` animé sur la carte ; `backdrop-filter` limité aux 3 panneaux fixes ; pas d'animation de `fill` pendant un zoom ; pas de `will-change: transform` sur la carte ni sur les flèches (mesuré : la couche garde l'image d'avant le zoom, les flèches sortent floues et décalées) ; l'impulsion des flèches avance par pas (`steps()`), jamais à 60 images par seconde.

Geste (zoom, déplacement) : la carte porte `data-moving`, et `map.css` allège alors le dessin (pays sans fiche en aplat sans pointillés, halos et impulsions cachés, `shape-rendering: optimizeSpeed`, aucune transition). Tout revient à la fin du geste. Toute nouvelle décoration coûteuse (motif, pointillé, trait large) s'éteint dans ce mode. Un masque ne couvre jamais plus que la flèche qu'il dévoile. `e2e/perf.spec.ts` garde ces règles.
