# Decisions

Short log of choices that aren't obvious from the code. Newest first. One entry is about 3 lines.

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
