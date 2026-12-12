# ADR-0004 : Application Flutter, état Riverpod, hors ligne à venir

- Statut : Proposée, en partie appliquée
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Les testeurs et le public visé utilisent Android et iPhone ; en RDC, le réseau peut être faible ou coupé.

## Décision

Une seule base de code Flutter pour Android et iOS. L'état est géré par Riverpod, la navigation par GoRouter, les appels réseau par Dio ; écrans, état et services sont séparés. À terme : cache local des données consultées et file d'attente des déclarations faites hors ligne, envoyées au retour du réseau.

## Conséquences

- Un seul code à maintenir ; les compilations iPhone passent par une machine macOS (CI).
- Le mode hors ligne reste à construire avant le lancement en RDC.

## Options écartées

- Deux applications natives : double coût de développement.
- Application web seule : notifications et usage hors ligne moins fiables sur mobile.
