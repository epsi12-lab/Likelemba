# ADR-0006 : Mode déclaratif : Likelemba ne détient pas l'argent

- Statut : Proposée, déjà appliquée
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Encaisser et redistribuer les cotisations exigerait un agrément de paiement ou un partenaire agréé, différent selon chaque pays. L'intégration d'un agrégateur Mobile Money a déjà posé des difficultés.

## Décision

Chaque membre paie directement le bénéficiaire par son moyen habituel, puis déclare son versement avec une preuve ; l'administrateur valide. Likelemba tient le registre et n'encaisse que son propre abonnement. Le paiement intégré viendra plus tard, pays par pays, avec un agrégateur agréé (RDC en premier).

## Conséquences

- Lancement possible sans agrément de paiement, à confirmer par un juriste en France et en RDC.
- La confiance repose sur les preuves, la validation et l'historique : d'où l'importance de l'ADR-0002.
- Pas de commission sur les cotisations : le revenu viendra d'un abonnement.

## Options écartées

- Paiement intégré dès le départ : délais, agréments et coûts incompatibles avec un pilote.
