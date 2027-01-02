# Atlas Monde

Carte interactive du monde éducative, en français. Chaque donnée affichée indique sa source, son année et sa date de récupération.

Statut : en construction (voir `docs/plans/world-map-mvp.md`).

## Développement

```sh
mise install && mise run setup
mise run check   # lint, types, tests
mise run ci      # barrière complète
npm run dev
```

## Licences

- Code : MIT (`LICENSE`).
- Données des fiches (`public/data`) : CC BY-SA 4.0, car elles dérivent de V-Dem (`public/data/LICENSE.md`). Les attributions de chaque source sont dans `data/sources.json`.
