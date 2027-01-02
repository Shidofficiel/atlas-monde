# Atlas Monde

Carte interactive du monde, en français, pour apprendre. On choisit un pays : des flèches montrent ses 5 premiers clients ou fournisseurs, et une fiche courte donne ce qu'il vend et achète, la taille de son économie, son régime politique et ses dirigeants, en mots simples. Les mots difficiles s'expliquent d'un clic. Chaque chiffre dit d'où il vient (source, année, date de récupération, fiabilité) : aucune valeur sans source.

Site en ligne : https://shidofficiel.github.io/atlas-monde/

![La carte du monde : pays avec fiche en cyan, pays sans fiche hachurés](docs/img/carte-bureau.jpg)

![La France choisie : flèches des ventes et fiche courte](docs/img/france-bureau.jpg)

<img src="docs/img/france-telephone.jpg" alt="La France sur téléphone : la fiche passe en bas de l'écran" width="240">

Seuls 10 pays ont une fiche pour l'instant. Les autres sont hachurés, sortent de l'ordre de tabulation et se trouvent quand même avec la recherche.

Un clic (ou la recherche, ou Entrée) sur un pays sans fiche dit pourquoi, **seulement si nous l'avons vérifié** : par exemple « Russie : pas de fiche. Pas de chiffres du commerce publiés par l'ONU (UN Comtrade) après 2021. Vérifié le 2 janvier 2027 », avec un lien vers la requête qui le prouve. La phrase vient telle quelle de `data/eligibility.json` (`mise run eligibility`) : jamais de cause déduite. Les autres pays affichent « pas encore de fiche ». Les lecteurs d'écran entendent la raison courte (« pas de fiche : pas de chiffres récents du commerce (ONU) »).

## Lancer le projet

```sh
mise install && mise run setup   # Node 24 et dépendances
npm run dev                      # http://localhost:5173
mise run check                   # lint, types, code mort (knip), tests : avant chaque commit
mise run ci                      # barrière complète (build, budget, e2e, secrets, liens)
mise run screenshots             # refait les captures de docs/img
```

Les tests e2e demandent Chromium une fois : `npx playwright install --with-deps chromium`. Les commandes et la structure du dépôt sont dans `CLAUDE.md`, le langage visuel dans `DESIGN.md`, les choix non évidents dans `docs/decisions.md`, les plans dans `docs/plans/`.

## Licences

- Code : MIT (`LICENSE`).
- Données des fiches (`public/data`) : CC BY-SA 4.0, car elles dérivent de V-Dem (`public/data/LICENSE.md`). Les attributions de chaque source sont dans `data/sources.json` et sur la page Crédits.
