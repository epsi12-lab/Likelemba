# ADR-0009 : Back-office d'exploitation séparé de l'app

- Statut : Proposée, à discuter
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

Pendant le pilote, il faudra débloquer des comptes (PIN oublié tant que la vérification par SMS n'est pas active, compte bloqué après des échecs), comprendre l'état d'une tontine signalée, suivre l'usage et contrôler les abus. Aujourd'hui, la seule voie est d'agir directement dans la base : risqué, sans trace et sans contrôle des droits.

## Décision

Un back-office web réservé à l'équipe Likelemba, distinct de l'application des membres :

- comptes d'équipe séparés des comptes membres, avec double authentification obligatoire et rôles (support, administrateur technique) ;
- chaque action enregistrée dans un journal d'audit (qui, quoi, quand, pourquoi) ;
- par défaut en lecture seule ; les actions possibles sont listées et limitées (réinitialiser un PIN, débloquer un compte, suspendre un compte abusif) ;
- jamais de modification de l'historique d'une tontine : une correction passe par un événement correctif visible des membres (ADR-0002) ;
- données personnelles masquées par défaut (numéro partiellement affiché), consultation complète justifiée et tracée.

Premier palier, avant le pilote : recherche d'un compte, réinitialisation du PIN, déblocage, vue en lecture seule d'une tontine, indicateurs simples. Analyses et modération ensuite.

## Conséquences

- Le support du pilote devient possible sans accès direct à la base.
- Nouvelle surface d'attaque, d'où la double authentification, les rôles, le journal et un accès restreint.
- Le registre des traitements et la politique de confidentialité mentionnent l'accès de l'équipe aux données.

## Options écartées

- Agir directement dans la base : aucune trace, erreurs irréversibles possibles.
- Donner des pouvoirs d'équipe dans l'app des membres : mélange des droits et risque d'escalade.
- Outil générique d'administration de base de données : contourne les règles métier et le journal.
