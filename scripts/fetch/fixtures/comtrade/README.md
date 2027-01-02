# Fixtures Comtrade

Réponses réelles de l'API publique preview de UN Comtrade (sans clé), enregistrées le 2027-01-02, jamais inventées. Chaque fichier contient `queryUrl` (la requête exacte), `retrievedAt`, `trimmed` (ce qui a été réduit) et `response` (le corps JSON tel que renvoyé).

- `fra-2026-x-total.json` : réponse réelle vide (`count: 0`) pour une année non publiée.
- `fra-2025-{x,m}-total.json` : totaux des exportations et importations de la France en 2025, réponses complètes.
- `fra-2025-{x,m}-products.json` : les 97 lignes HS2 (`cmdCode=AG2`), réponses complètes : nécessaires au contrôle « somme HS2 = total ± 1 % ».
- `fra-2025-{x,m}-partners.json` : réponse réduite à la ligne World, aux agrégats non nuls et aux 7 plus gros pays partenaires (sur plus de 200 lignes). Les champs des lignes sont intacts.

Les tests ne font aucun appel réseau : `fetch` est injecté.
