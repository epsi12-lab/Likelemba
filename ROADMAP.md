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

## 6. Gestion Avancée de l'Historique & Scalabilité ✅ (Terminée)
Objectif : Gérer efficacement un grand nombre de tontines et l'archivage.
- [x] **Séparation Visuelle** : Onglets "En cours" vs "Terminées" dans l'app mobile.
- [x] **Pagination API** : Chargement progressif (Lazy Loading) pour les listes longues.
- [x] **Recherche & Filtres** : Retrouver une tontine par nom ou année.
- [x] **Archivage Froid** : Export PDF filtré par année pour les données anciennes.

## 7. Plateforme Web et Visibilité ⚪
- [x] Conception de la structure de la Landing Page.
- [x] Création des fichiers statiques (HTML/CSS) pour la vitrine.
- [x] Configuration du backend pour servir la Landing Page.
- [x] Rédaction du contenu FAQ (relu et corrigé pour coller au comportement réel de l'app).
- [ ] Tutoriels (vidéo/texte) : volontairement reportés — à faire une fois une version stable disponible pour être testée et filmée/documentée.
- [x] Intégration du logo final sur le site (favicon + image de partage social ajoutés).

## 8. Extension : Portail Web Utilisateur (Dashboard) ✅ (Terminée)
Objectif : Offrir un accès grand écran pour la gestion avancée et l'archivage (Tech: Flutter Web).
Réalisé en adaptant l'app Flutter existante (déjà compatible web) plutôt qu'en
créant un projet séparé : mêmes écrans et mêmes providers, shell de
navigation qui bascule vers une NavigationRail + contenu centré à partir de
800px de large. CORS activé côté backend pour permettre l'appel API depuis
une origine web différente.
- [x] **Authentification Web** : Connexion sécurisée avec le même compte (Numéro + PIN) — même écran de login que le mobile.
- [x] **Tableau de Bord** : Vue d'ensemble des tontines (Actives / En attente / Terminées) via les onglets de la phase 6.
- [x] **Centre de Documents** :
    - [x] Génération de PDF pour l'historique (complet ou filtré par année).
    - [x] Téléchargement des reçus de transaction (déjà en place, bug de compilation corrigé au passage).
- [x] **Vue Historique** : Filtrage avancé par année et recherche textuelle.

Non vérifié visuellement (pas d'outil d'inspection navigateur disponible) :
build web et analyse statique propres, mais un passage manuel dans un vrai
navigateur reste à faire avant mise en avant publique du portail.