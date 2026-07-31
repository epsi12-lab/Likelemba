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

#### C. Validation du numéro de téléphone ✅ (Fait)

`mobile/lib/utils/phone_validator.dart` applique désormais un vrai format
RDC (`+243` + 9 chiffres) côté client, sur les trois écrans concernés
(connexion, inscription, demande de réinitialisation du PIN).

#### D. Éléments d'UI déjà en place mais désactivés en attendant A/B

Trouvés en auditant la cohérence des écrans : ces éléments d'interface
existent déjà mais ne font rien tant que A (SMS/WhatsApp) ou un service de
stockage de fichiers ne sont pas branchés. Pas de valeur à les construire
avant, ils sont donc rattachés ici plutôt que traités isolément :

- **Interrupteurs SMS/Push** (`NotificationSettingsDialog`, profil) : état
  purement local, non persisté, se réinitialise à chaque ouverture.
  Persister une vraie préférence n'a de sens qu'une fois qu'il existe un
  canal réel à activer/désactiver.
- **Écran "Notifications"** (cloche, accueil) : liste vide en dur. À
  concevoir en même temps que A/B — soit comme flux d'évènements internes
  (cotisation reçue, retard...), soit comme miroir des envois SMS/push
  réels, selon ce qui sera décidé à ce moment-là.
- **Upload de photo de profil réel** (`_pickAndUploadImage`, profil) :
  actuellement, la photo choisie par l'utilisateur est ignorée et une URL
  factice (`ui-avatars.com/...&name=User`) est enregistrée à la place —
  l'app affiche "Photo mise à jour" sans avoir rien uploadé. Nécessite un
  service de stockage de fichiers (S3, Cloudinary, ou équivalent) + un
  endpoint backend multipart pour recevoir l'upload ; compte externe à
  ouvrir, comme pour FlexPay/Africa's Talking/Firebase.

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