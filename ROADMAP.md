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
- [x] Système de notifications SMS/Push (Simulation) — *note : `NotificationService`
      (mobile) n'est en réalité jamais appelé nulle part dans l'app ; c'est un
      squelette de simulation, pas du câblage fonctionnel. Voir section 5ter
      pour la vraie implémentation.*

## 4. Monétisation et Sécurité ✅ (Terminée)
- [x] Implémentation du seuil de gratuité (< 5 membres).
- [x] Logique de commission (2%) sur les redistributions.
- [x] Validation serveur et PIN personnel pour actions sensibles.

## 5. Tests et Déploiement ⚪
- [x] Tests Alpha (cycles fictifs avec MockProvider).
- [ ] Intégration agrégateur réel (FlexPay/PayDunya) — voir procédure détaillée ci-dessous.
- [x] Déploiement Cloud (Render) — en production.
- [ ] Notifications réelles (SMS/WhatsApp + Push) — voir procédure détaillée ci-dessous, compte à créer.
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

### 5ter. Procédure d'intégration des notifications réelles (SMS / WhatsApp / Push)

État actuel : aucun envoi réel n'existe nulle part.
- Le backend génère un vrai OTP (`AuthService.requestResetPin`,
  `backend/src/modules/auth/auth.service.ts`) mais se contente de le logger
  (`this.logger.log(...)`), avec un repère `// TODO: brancher un vrai envoi
  SMS` déjà en place.
- Les rappels de cotisation et alertes de retard
  (`CyclesService.checkDelayedCycles` / `sendPaymentReminders`,
  `backend/src/modules/cycles/cycles.service.ts`, déclenchés par un cron
  quotidien) passent par `simulateNotification()`, qui logue aussi sans
  jamais rien envoyer.
- Côté mobile, `NotificationService`
  (`mobile/lib/services/notifications/notification_service.dart`) est du
  code mort : ses méthodes (`sendSMS`, `sendPushNotification`,
  `sendContributionReminder`, `sendPaymentConfirmation`,
  `sendPayoutNotification`) ne sont appelées par aucun écran. Elles donnent
  toutefois une bonne base fonctionnelle de ce qu'il faut couvrir.
- Aucun mécanisme de push n'existe (pas de `firebase_messaging` dans
  `pubspec.yaml`, pas de colonne pour stocker un token d'appareil).

Décision prise : explorer **WhatsApp Business Platform** (catégorie
"Authentication" pour l'OTP, forte pénétration en RDC) plutôt que du SMS
classique, via un prestataire (Twilio ou 360dialog pressentis) plutôt que
l'API Cloud Meta en direct. Compte encore à créer.

#### A. Notifications transactionnelles (SMS et/ou WhatsApp)

Suivre le même pattern Strategy que les paiements (`IPaymentProvider`) :

1. **Créer l'interface** `backend/src/common/interfaces/notification-provider.interface.ts`
   avec `sendOtp(phoneNumber, code)`, `sendContributionReminder(...)`,
   `sendPaymentConfirmation(...)`, `sendPayoutNotification(...)` — reprendre
   la signature des méthodes déjà écrites dans le `NotificationService`
   mobile (mort) comme spécification de départ.
2. **Créer un `NotificationsModule` backend** (n'existe pas encore) qui
   centralise ces envois, avec un `MockNotificationProvider` (logs, déjà le
   comportement actuel) comme implémentation de référence pour les tests.
3. **Une fois le compte choisi ouvert** (Twilio/360dialog pour WhatsApp, ou
   Africa's Talking pour du SMS pur) : créer le provider concret
   correspondant, l'enregistrer via un `NOTIFICATION_PROVIDER=mock|whatsapp|sms`
   dans `.env`, même mécanique de factory que `payments.module.ts`.
4. **Point d'attention WhatsApp spécifique** : les messages business-initiés
   (OTP, rappels, confirmations) exigent des **templates pré-approuvés par
   Meta** — à soumettre via Meta Business Manager avant tout envoi en
   production ; l'approbation peut prendre plusieurs jours. Prévoir ce délai
   avant la date de lancement visée.
5. **Brancher aux points d'intégration existants** :
   `AuthService.requestResetPin` (remplacer le simple log par un vrai
   envoi), `CyclesService.simulateNotification` (idem), et ajouter l'appel
   après succès de `PaymentsService.initiateContribution` /
   `initiatePayout` (actuellement aucune confirmation n'est envoyée à la
   fin d'un paiement réussi — trou fonctionnel à combler en même temps).
6. **Nouveau point manquant, trouvé lors de l'audit des écrans** :
   `CyclesService.createInitialCycle` (démarrage d'une tontine) n'appelle
   `simulateNotification` pour personne — contrairement aux rappels J-1/Jour
   J et au retard, même le log de simulation est absent pour "la tontine
   vient de démarrer, c'est votre tour dans X temps". À ajouter en même
   temps que le reste (un appel à `simulateNotification` pour chaque membre
   avec le nom du bénéficiaire du premier cycle suffit en attendant le vrai
   canal SMS/WhatsApp/Push).

#### B. Notifications push (Firebase Cloud Messaging)

1. Créer un projet Firebase, ajouter `firebase_messaging` à
   `mobile/pubspec.yaml`, configurer `google-services.json` (Android) /
   `GoogleService-Info.plist` (iOS).
2. Ajouter une colonne `fcm_token: string | null` sur `User`
   (`backend/src/common/entities/user.entity.ts`) + un endpoint
   `PATCH /users/me/fcm-token` pour l'enregistrer après connexion.
3. Backend : ajouter le SDK Admin Firebase, appeler l'envoi push aux mêmes
   points d'intégration que les notifications transactionnelles (A.5).
4. Mobile : demander la permission de notification au premier lancement,
   écouter les messages foreground/background, remplacer le
   `NotificationService` mort par l'écoute FCM réelle.

#### C. Validation du numéro de téléphone (indépendant, pas de compte externe requis)

Le backend valide déjà correctement (`@IsPhoneNumber('CD')` sur
`RegisterDto`). Côté mobile, `register_screen.dart` et les écrans
similaires ne vérifient que `longueur >= 9`, sans validation de format —
un numéro invalide n'est rejeté qu'au retour du serveur. À corriger avec un
vrai validateur de format RDC côté client (retour immédiat à la saisie),
indépendamment du choix SMS/WhatsApp ci-dessus.

#### E. Lien d'invitation cliquable (deep link)

Aujourd'hui, "le lien" partagé (`TontineSettingsSheet` → Partager) n'est
qu'une URL de téléchargement générique (`/download`) ; seul le **code**
(`LIK-XXXX`) sert réellement à rejoindre une tontine, saisi à la main ou
via QR code. Un vrai lien cliquable qui ouvrirait l'app directement sur la
confirmation d'adhésion demande de l'App/Universal Links (déclaration
`assetlinks.json` sur le domaine Render + entitlements iOS, intent filters
Android) — infrastructure à part entière qu'il faut tester sur de vrais
appareils, pas seulement une histoire de compte externe. À traiter comme un
chantier dédié une fois le reste stabilisé ; en attendant, le code +
l'écran de confirmation d'adhésion (aperçu du nom/montant avant de
rejoindre, ajouté suite à cet audit) couvrent le besoin de sécurité/clarté.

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