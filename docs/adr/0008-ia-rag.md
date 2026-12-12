# ADR-0008 : IA : modèle existant, RAG et outils aux droits limités

- Statut : Proposée, à construire
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Un assistant pourrait répondre aux questions sur le fonctionnement des tontines et sur l'app, d'abord sur le site, puis dans l'app.

## Décision

Utiliser un modèle de langage existant, alimenté par une recherche dans nos propres documents (RAG : FAQ, guide, CGU, règles métier du wiki), sans entraînement spécifique. Dans l'app, l'assistant n'accède aux données qu'avec les droits de l'utilisateur, en lecture seule, et n'agit jamais sans sa confirmation.

Trois paliers : assistant du site (pages publiques seulement), assistant dans l'app, agents internes.

## Conséquences

- Le wiki devient la source unique du corpus.
- Préalables : budget plafonné, jeu de questions de test tiré du pilote, consentement et accord de traitement avec le fournisseur d'IA avant tout accès à des données personnelles.

## Options écartées

- Entraînement d'un modèle sur mesure : coûteux, sans données suffisantes, et plus difficile à maîtriser.
