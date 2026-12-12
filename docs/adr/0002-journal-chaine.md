# ADR-0002 : Journal d'événements chaîné pour l'historique

- Statut : Proposée, à construire
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Likelemba promet un registre de confiance. Aujourd'hui, le fil d'activité et les déclarations sont des lignes ordinaires : quelqu'un qui a accès à la base pourrait les modifier sans laisser de trace. En cas de litige, le relevé PDF doit pouvoir être cru.

## Décision

Chaque événement qui compte (déclaration, validation, refus, contestation, réception, clôture, changement de membre ou de rôle) est ajouté à un journal par tontine, jamais modifié ni supprimé. Chaque entrée contient l'empreinte (SHA-256) de son contenu et de l'entrée précédente. Une vérification recalcule la chaîne ; le relevé PDF affiche la dernière empreinte.

## Conséquences

- Toute modification a posteriori devient détectable.
- Les corrections passent par un nouvel événement correctif, jamais par une modification.
- La suppression de compte anonymise les données personnelles sans casser la chaîne (les empreintes portent sur des identifiants, pas sur des noms).
- Travail estimé : un lot dédié (étape 4 de la feuille de route), avec migration des événements existants.

## Options écartées

- Chaîne de blocs publique : coût, lenteur et exposition de données sans gain pour un groupe qui se connaît.
- Simple journal d'audit modifiable : ne prouve rien en cas de litige.
