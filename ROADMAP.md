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
- [ ] Intégration agrégateur réel (FlexPay/PayDunya) — voir procédure détaillée ci-dessous.
- [ ] Déploiement Cloud (Render/Railway).
- [ ] Lancement Beta et MVP.

### 5bis. Procédure d'intégration d'un agrégateur réel (FlexPay/PayDunya)

Le code est déjà prêt à accueillir un vrai agrégateur : `PaymentsService` ne
dépend que de l'interface abstraite `IPaymentProvider`
(`backend/src/common/interfaces/payment-provider.interface.ts`), et
`MockPaymentProvider` en montre l'implémentation de référence
(`backend/src/modules/payments/providers/mock-payment.provider.ts`). Aucune
logique métier (frais, rotation de cycle, etc.) n'a besoin d'être modifiée.

Étapes, une fois un compte agrégateur actif obtenu :

1. **Ouvrir un compte sandbox** chez FlexPay (recommandé, RDC) ou PayDunya et
   récupérer les identifiants API (clé, secret, éventuellement un numéro de
   marchand).
2. **Créer le provider** : `backend/src/modules/payments/providers/flexpay.provider.ts`,
   qui implémente `IPaymentProvider` (`initiateContribution`,
   `initiatePayout`, `handleWebhook`, `estimateFee`) en appelant l'API HTTP
   réelle de l'agrégateur (voir sa documentation pour les endpoints exacts).
3. **Vérifier la signature du webhook agrégateur** dans `handleWebhook` (HMAC
   ou équivalent selon la doc FlexPay/PayDunya) — remplace à terme le secret
   partagé `PAYMENT_WEBHOOK_SECRET` mis en place en attendant (voir
   `payments.controller.ts`).
4. **Brancher le provider** dans `backend/src/modules/payments/payments.module.ts` :
   ajouter un `case 'flexpay':` dans la factory `PAYMENT_PROVIDER` (le
   `switch` existe déjà, seul le `throw new Error(...)` est à remplacer par
   `return new FlexPayProvider(configService)`).
5. **Configurer l'environnement** : ajouter les clés API dans `.env`
   (jamais commitées) et `PAYMENT_PROVIDER=flexpay` ; documenter les
   nouvelles variables dans `.env.example` (placeholders uniquement).
6. **Tester en sandbox** avec de petits montants réels avant tout passage en
   production, en particulier : succès, échec, timeout, et webhook reçu en
   retard ou dupliqué.
7. **Repasser `NODE_ENV=production`** avec `PAYMENT_PROVIDER=flexpay` sur le
   déploiement réel une fois la sandbox validée.

## 6. Gestion Avancée de l'Historique & Scalabilité 🔮 (Post-MVP)
Objectif : Gérer efficacement un grand nombre de tontines et l'archivage.
- [ ] **Séparation Visuelle** : Onglets "En cours" vs "Terminées" dans l'app mobile.
- [ ] **Pagination API** : Chargement progressif (Lazy Loading) pour les listes longues.
- [ ] **Recherche & Filtres** : Retrouver une tontine par nom ou année.
- [ ] **Archivage Froid** : Export PDF global pour les données de plus de 2 ans.

## 7. Plateforme Web et Visibilité ⚪
- [x] Conception de la structure de la Landing Page.
- [x] Création des fichiers statiques (HTML/CSS) pour la vitrine.
- [x] Configuration du backend pour servir la Landing Page.
- [ ] Rédaction des contenus définitifs (FAQ, Tutoriels).
- [ ] Intégration du logo final sur le site.

## 8. Extension : Portail Web Utilisateur (Dashboard) 🔮 (Post-MVP)
Objectif : Offrir un accès grand écran pour la gestion avancée et l'archivage (Tech: Flutter Web).
- [ ] **Authentification Web** : Connexion sécurisée avec le même compte (Numéro + PIN).
- [ ] **Tableau de Bord** : Vue d'ensemble des tontines (Actives / En attente / Terminées).
- [ ] **Centre de Documents** :
    - [ ] Génération de PDF pour l'historique complet.
    - [ ] Téléchargement des reçus de transaction.
- [ ] **Vue Historique** : Filtrage avancé par année et recherche textuelle.