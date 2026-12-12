# ADR-0001 : Monolithe modulaire dans un dépôt unique

- Statut : Proposée, déjà appliquée
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Une seule personne développe le produit, avec un pilote à venir et un volume modeste. Il faut livrer vite sans s'interdire de découper plus tard.

## Décision

Une seule API NestJS, organisée en modules métier (`auth`, `users`, `tontines`, `cycles`, `declarations`, `swaps`, `reliability`, `activity`, `notifications`, `storage`), et un seul dépôt pour l'API, l'application, le site et la documentation.

## Conséquences

- Un seul déploiement, une seule base, des transactions simples entre modules.
- Les modules ne communiquent que par leurs services : un module pourra devenir un service séparé si un besoin réel apparaît (charge, équipe dédiée).
- Une même version (SemVer) pour l'API et l'app, livrées ensemble.

## Options écartées

- Microservices : coût d'exploitation et de cohérence disproportionné pour une personne et un pilote.
- Dépôts séparés API et app : synchronisation des versions plus difficile, sans bénéfice à cette taille.
