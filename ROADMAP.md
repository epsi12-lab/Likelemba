# Feuille de route - Projet Likelemba (RDC)

## 1. Phase de Fondations (Conception et Architecture) ✅ (Terminée)
- [x] Définition fine des règles métier (types de tontines, attribution, retards).
- [x] Conception du schéma de base de données PostgreSQL.
- [x] Architecture API (Endpoints NestJS & Sécurité JWT).
- [x] Rédaction des Conditions Générales d'Utilisation (CGU) simplifiées.

## 2. Phase Backend (NestJS + PostgreSQL) ✅ (Terminée)
- [x] Initialisation du projet et configuration TypeORM/Prisma.
- [x] Module d'Authentification (Numéro + OTP/PIN).
- [x] Gestion des Groupes et Membres (CRUD).
- [x] Logique de Cycle et Flux financiers.
- [x] Module Paiements avec interface abstraite (IPaymentProvider).
- [x] Implémentation MockPaymentProvider (pour tests).
- [x] Endpoint webhook `/payments/webhook`.

## 3. Phase Mobile (Flutter) ✅ (Terminée)
- [x] Initialisation du projet Flutter (structure, pubspec.yaml).
- [x] Configuration du thème Material 3 et navigation (GoRouter).
- [x] Écrans d'authentification (Login, Register, OTP).
- [x] Écran d'accueil avec statistiques et actions rapides.
- [x] Écrans de gestion des tontines (Liste, Détail, Création).
- [x] Écran de profil utilisateur avec score de confiance.
- [x] Consommation de l'API backend (services Dio).
- [x] Système de notifications SMS/Push (Simulation).

## 4. Monétisation et Sécurité ✅ (Terminée)
- [x] Implémentation du seuil de gratuité (< 5 membres).
- [x] Logique de commission (2%) sur les redistributions.
- [x] Validation serveur et PIN personnel pour actions sensibles.

## 5. Tests et Déploiement ⚪
- [x] Tests Alpha (cycles fictifs avec MockProvider).
- [ ] Intégration agrégateur réel (FlexPay/PayDunya).
- [ ] Déploiement Cloud (Render/Railway).
- [ ] Lancement Beta et MVP.

## 6. Finalisation Technique et Nettoyage ✅ (Terminée)
- [x] Documentation API Swagger intégrée.
- [x] Rédaction et intégration des CGU dans l'app.
- [x] Correction des thèmes mobiles (CardThemeData).
- [x] Nettoyage du code et premier commit de stabilisation.
- [x] Activation de toutes les fonctionnalités mobiles non critiques (Profil, Home, Tontines placeholders).
- [x] Implémentation de l'exportation de l'historique en PDF.
- [x] Gestion avancée des membres (retrait) et édition des infos de tontine.
- [x] Support des photos de profil.
- [x] Implémentation du flux de récupération de PIN (PIN oublié).