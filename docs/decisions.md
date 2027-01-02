# Decisions

Short log of choices that aren't obvious from the code. Newest first. One entry is about 3 lines.

## 2027-01-02: affichage des sources (T5)

- **Why:** le bandeau d'obsolescence compare `generatedAt` à la date du jour (> 180 j) ; chaque fait porte en plus son alerte « donnée ancienne » (`retrievedAt` > 180 j). Le texte du lien de source est l'éditeur du registre `data/sources.json`, importé dans le bundle. Les fiches de test sont fictives (« Pays Fictif »), jamais dans `public/data`.
- **Rejected:** alerte par fait fondée sur `refYear` (les délais de publication normaux la déclencheraient à tort).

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
