# ADR-0003 : PostgreSQL comme base de données

- Statut : Proposée, déjà appliquée
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Les données sont fortement liées (tontines, membres, tours, déclarations) et demandent des transactions fiables.

## Décision

PostgreSQL, hébergé par Supabase (Paris) pendant le pilote. Le schéma n'évolue que par migrations versionnées, appliquées au démarrage de l'API en production. Les montants sont stockés en centimes entiers.

## Conséquences

- Intégrité référentielle, transactions, index partiels (par exemple une seule saison suivante par tontine).
- Supabase sert uniquement d'hébergeur PostgreSQL et de stockage de fichiers ; son API de données est désactivée, tout passe par notre API.
- Changer d'hébergeur reste possible par sauvegarde et restauration standard.

## Options écartées

- Base de documents (MongoDB, Firestore) : transactions et contraintes plus faibles pour un registre financier.
