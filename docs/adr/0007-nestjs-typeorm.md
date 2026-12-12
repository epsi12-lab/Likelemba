# ADR-0007 : API NestJS et TypeORM

- Statut : Proposée, déjà appliquée
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Le code existant est en TypeScript avec NestJS et TypeORM ; l'audit de décembre 2026 l'a jugé récupérable.

## Décision

On garde NestJS (modules, injection de dépendances, validation des entrées) et TypeORM (entités, migrations). Chaque entité est déclarée explicitement dans la configuration.

## Conséquences

- Pas de réécriture ; tests e2e sur une vraie base PostgreSQL.
- TypeORM 1.x est à adopter dans une PR dédiée ; si l'outil devenait bloquant, une nouvelle ADR traitera le remplacement.

## Options écartées

- Réécriture dans un autre langage ou un autre ORM : coût élevé sans gain démontré.
