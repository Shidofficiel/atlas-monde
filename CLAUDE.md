# atlas-monde

Carte interactive du monde éducative, en français. Au focus ou au clic sur un pays, une fiche affiche imports/exports, spécialité économique, régime politique et dirigeants actuels. Priorité absolue : **aucune fausse info**. Chaque donnée porte une source, une année de référence, une date de récupération et un niveau de confiance. Plans : `docs/plans/world-map-mvp.md` (T1 à T12), `docs/plans/v2-modern-ui.md` (V1 à V14, interface moderne).

## Stack

- Node 24, TypeScript strict, Vite, D3 + SVG (pas de framework), Zod, Vitest + happy-dom, Biome.
- Front statique, sans backend, sans service payant. Hébergement GitHub Pages (dépôt public).

## Commands (always through mise)

- `mise run setup`: install deps
- `mise run check`: lint, types, dead code (knip) and unit tests (before every commit)
- `mise run ci`: the full gate (before every PR)
- `mise run test -- <pattern>`: run a single test
- `node scripts/fetch/comtrade.ts [--only ISO3[,ISO3]] [--resume]`: Comtrade seul, par lots (environ 1,5 appel par pays, 5 s d'écart). Après une coupure, `--resume` reprend les pays déjà prêts (`data/raw/.staging/`)
- `mise run data:build`: rebuild `public/data/countries` from `data/raw` (offline). `mise run data:refresh`: download fresh snapshots (network, slow: Comtrade rate limits) then rebuild
- `mise run eligibility`: décide quels pays de la carte peuvent avoir une fiche et pourquoi les autres non (réseau, 13 appels, environ 1 min) ; écrit `data/eligibility.json`, relu par `validate`, le build et le refresh Comtrade
- `mise run data:add -- DEU[,GBR] [--wave N]`: ajoute des pays en une commande (réseau, Comtrade lent). Vérifie l'éligibilité (`data/eligibility.json` : un pays retenu est refusé avec sa raison sourcée et la ligne `withheld` à ajouter), ne récupère que les nouveaux pays dans `data/raw/.staging/add/`, teste le build sur une copie, puis inscrit le registre, écrit les snapshots, reconstruit, valide et résume (valeurs, fiabilité, écarts, faits absents, « À RELIRE »). Tout ou rien, les autres fiches ne bougent pas ; après une coupure, relancer la même commande. `mise run data:remove -- DEU` retire un pays (hors ligne)
- `mise run data:vdem`: relit le tableau des régimes dans le PDF V-Dem figé par SHA-256 (`data/ref/vdem-report.json`, réseau, exige `pdftotext`), écrit `data/raw/vdem/` puis reconstruit les fiches
- `mise run check-links`: dead-link check of every link (network, slow at scale: weekly audit). `mise run check-links:changed`: only the links added or changed against `origin/main` (part of `ci`; `node scripts/check-links.ts --changed-since <ref>`). `mise run audit`: weekly audit locally (stale fiches, dead links)
- `mise run budget`: gzip size of the production build against the budget of `DESIGN.md` section 11 (part of `ci`)
- `mise run screenshots`: refait les captures du README dans `docs/img` (build + Chromium)
- `mise run e2e`: Playwright tests (smoke, axe accessibility) on the production build (part of `ci`, not `check`); needs `npx playwright install --with-deps chromium` once. `E2E_PORT=<port>` changes the preview port (default 4173) so parallel worktrees do not collide
- `npm run dev`: Vite dev server (port 5173)

## Layout

- `src/`: front (état, coque et lien direct `src/app/`, carte et ses couches `src/map/`, flèches `src/flows/`, fiche `src/card/`, textes simples `src/text/`, pages Méthodologie et Crédits, schémas Zod). `src/main.ts` est le point d'entrée ; `vite.config.ts` fixe `base: /atlas-monde/` (Pages) et les 3 pages HTML.
- `e2e/`: test Playwright. `.github/workflows/pages.yml`: déploiement Pages au push sur `main`.
- `scripts/`: pipeline de données (fetch, build, validate) et contrôle des liens (`scripts/check-links.ts`, étapes dans `scripts/links/`), exécutés avec `node scripts/x.ts`. `scripts/countries.ts` lit le registre `data/countries.json` (la seule liste des pays : une ligne de plus pour ajouter un pays). `scripts/eligibility.ts` (et `scripts/eligibility/`) décide de l'éligibilité. `scripts/validate.ts` s'appuie sur `scripts/validate/`. `scripts/build-profiles.ts` orchestre, les étapes sont dans `scripts/build/`.
- `data/`: registre des sources, snapshots bruts, `build-report.json` (valeurs mesurées mais non publiées, écrit par le build). `public/`: géodonnées et fiches JSON générées (format versionné par `schemaVersion`).
- `DESIGN.md`: langage visuel (palette, jetons, composants, budget), référence pour toute modification de l'interface.
- `docs/plans/`: plans. `docs/decisions.md`: décisions non évidentes.

## Gotchas

- Jamais de valeur sans source, année, date de récupération. La validation (`scripts/validate.ts`) est bloquante en CI.
- Recoupement de 2 sources obligatoire pour PIB, population et commerce. Un écart `divergent` exige une `note`. Au-delà de 50 % sans relecture humaine (`acknowledged`), le commerce du pays est retenu (fait `kind: "absent"`, détail dans `data/build-report.json`) et le build continue ; PIB et population ne peuvent pas être retenus (le build échoue).
- Un fait `absent` porte raison, source, requête, date de récupération (et dernière année connue). Seuls le commerce et les parts des secteurs peuvent l'être. Changer le format d'une fiche : incrémenter `PROFILE_SCHEMA_VERSION`, le front refuse les autres versions.
- Jamais de texte libre généré : la spécialité vient d'un gabarit rempli avec les données.
- Frontières : vue par défaut de Natural Earth, avec avertissement. Régime : V-Dem seul (CC BY-SA 4.0 pour les données dérivées).
- Les imports TS gardent l'extension `.ts`. Biome interdit `any` et `!`.
- Actualités : reportées après le MVP (T12).
