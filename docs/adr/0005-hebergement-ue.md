# ADR-0005 : Hébergement et sauvegardes dans l'Union européenne

- Statut : Proposée, déjà appliquée
- Date : 2026-12-12
- Décideur : Bruce Tumpa Madila

## Contexte

L'éditeur est en France et traite des données personnelles (numéros, preuves de paiement) soumises au RGPD.

## Décision

API hébergée en Europe (Render, Francfort), base et fichiers en Europe (Supabase, Paris), sauvegardes conservées en Europe. Tout nouveau prestataire est choisi avec une région européenne.

## Conséquences

- Conformité RGPD simplifiée, mais pas automatique : plusieurs prestataires sont des sociétés américaines, leurs accords de traitement et clauses de transfert sont à vérifier.
- Temps de réponse un peu plus long depuis la RDC ; à mesurer pendant le pilote avant tout choix d'hébergement définitif.

## Options écartées

- Hébergement hors UE par défaut : risques juridiques et de confiance pour un premier public en France et en Belgique.
