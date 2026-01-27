# Spécifications du Projet Likelemba

Ce document centralise toutes les décisions et conclusions validées lors des phases de conception.

## 1. Vision et Modèle Métier
- **Produit :** Application de gestion de tontines rotatives (Likelemba) en RDC.
- **Rôle :** Facilitateur technologique (SaaS) — Likelemba n'est pas une banque.
- **Paiements :** Via agrégateur Mobile Money (M-Pesa, Orange Money, Airtel Money).
- **Monétisation :** 
  - Gratuit pour les groupes de 5 membres ou moins.
  - **Frais de service de 2%** prélevés sur le "pot" lors de la redistribution pour les groupes de plus de 5 membres.
- **Retrait des commissions :** Via un compte bancaire d'entreprise (Option A).

## 2. Règles Métier (Phase 1)
- **Type de Tontine :** Rotative classique (Likelemba).
- **Attribution du Pot :** 
  - Ordre fixe défini par l'administrateur.
  - Tirage au sort possible si désaccord.
- **Gestion des incidents :**
  - Relances SMS/Push automatisées.
  - Score de confiance impacté par les retards.
  - Exclusion par l'admin autorisée uniquement après la fin d'un cycle complet.

## 3. Architecture Technique
- **Backend :** NestJS (Node.js) avec PostgreSQL.
- **Mobile :** Flutter (priorité Android).
- **Sécurité :** Authentification par numéro + OTP, actions sensibles protégées par PIN, JWT pour les sessions.
- **Immuabilité :** Aucune transaction validée ne peut être supprimée (Soft Delete uniquement).

## 4. Schéma de Base de Données
- **Users :** id, phone_number, full_name, pin_hash, trust_score.
- **Tontines :** id, name, description, amount_per_member, frequency, selection_method, status, creator_id.
- **Memberships :** id, tontine_id, user_id, role, position, is_active.
- **Cycles :** id, tontine_id, beneficiary_id, start_date, end_date, status.
- **Transactions :** id, cycle_id, user_id, type (CONTRIBUTION, PAYOUT, FEE), amount, fee_amount, provider_ref, status.

## 5. Endpoints API
- `/auth` : register, login, verify-otp.
- `/users` : me, update-pin.
- `/tontines` : create, list, details, join, start.
- `/cycles` : details.
- `/payments` : contribute, webhook.

## 6. Conditions Générales d'Utilisation (CGU)
- Rôle de facilitateur technique clarifié.
- Responsabilité des membres sur les cotisations.
- Transparence totale sur les frais de 2% (pour 6+ membres).
- Immuabilité de l'historique pour preuve en cas de litige.

## 7. Gestion des Frais (Stratégie de Monétisation)

### Les 3 couches de frais
| Type | Responsable | Payé par |
|------|-------------|----------|
| Frais Opérateur (Orange, M-Pesa) | Opérateur télécom | Utilisateur (automatique) |
| Frais Agrégateur (FlexPay, etc.) | Agrégateur | Utilisateur (ajouté à la transaction) |
| Commission Likelemba (2%) | Likelemba | Prélevé sur le pot (6+ membres) |

### Principe clé
- Les frais de l'agrégateur sont **ajoutés séparément** aux transactions.
- La commission de 2% de Likelemba reste une **marge nette** non impactée.
- Transparence totale : tous les frais sont affichés à l'utilisateur avant validation.

## 8. Architecture des Paiements (Flexibilité)

### Pattern Strategy
L'intégration des paiements utilise une **interface abstraite** (`IPaymentProvider`) permettant de :
- Changer d'agrégateur sans modifier le code métier.
- Utiliser plusieurs agrégateurs simultanément (routage par opérateur).
- Tester avec un `MockPaymentProvider` pendant le développement.

### Agrégateurs supportés (prévus)
- FlexPay (RDC - recommandé)
- PayDunya
- MaxiCash
- Mock (développement/tests)
