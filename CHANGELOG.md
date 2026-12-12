# Journal des modifications

Toutes les modifications notables du produit sont consignées ici.

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le
projet respecte le [versionnage sémantique](https://semver.org/lang/fr/).
Catégories : Ajouté, Modifié, Obsolète, Retiré, Corrigé, Sécurité.

## [Non publié]

### Sécurité

- Analyse du code par Semgrep à chaque PR et chaque semaine (`semgrep.yml`), utilisable sur un dépôt privé ; CodeQL ne tourne plus que si le dépôt est public.
- Base de données : l'API refuse de démarrer en production sans `DATABASE_SSL_CA` ; le mode TLS sans vérification du certificat est supprimé.
- Back-office : l'étiquette d'authentification AES-GCM des secrets de double authentification doit faire 16 octets (une étiquette tronquée est refusée).
- Actions GitHub épinglées par SHA de commit ; Dependabot attend 7 jours après la sortie d'une version avant de la proposer.
- Contact sécurité publié sur le site dans `/.well-known/security.txt` (RFC 9116) ; `SECURITY.md` donne l'e-mail et le WhatsApp du support à la place du signalement privé GitHub, réservé aux dépôts publics.

### Documentation

- Procédure de passage du dépôt en privé : `docs/operations/depot-prive.md`.
- Décisions d'architecture rédigées dans `docs/adr/` (ADR 0001 à 0008 proposées, 0009 acceptée : back-office d'exploitation), avec un modèle et un index.

### Ajouté

- Back-office d'exploitation (ADR-0009), premier palier, à l'adresse `/backoffice/` : comptes d'équipe créés en ligne de commande (`npm run staff:create`, mot de passe saisi sans affichage), mot de passe et double authentification TOTP (secret chiffré AES-256-GCM avec `BACKOFFICE_ENCRYPTION_KEY`), sessions de 30 minutes, blocage après 5 échecs. Indicateurs, recherche d'un compte par numéro complet, déblocage, code de réinitialisation du PIN (demande reçue du numéro du compte, à confirmer), vue en lecture seule d'une tontine, journal des actions avec motif (rôle administrateur). Numéros toujours masqués. Migration `Backoffice`.
- App : « Code PIN oublié » mène au support par WhatsApp depuis le numéro du compte, puis à la saisie du code reçu (« J'ai un code du support ») ; l'envoi par SMS reste désactivé jusqu'à la vérification des numéros.

### Modifié

- Politique de confidentialité : accès de l'équipe aux données pour le support, tracé et limité.
- Numéro du support (téléphone et WhatsApp) : +33 7 49 19 98 94, dans l'app et sur le site.
- Site : pied de page refait en colonnes verticales (Likelemba, Légal, Contact avec lien WhatsApp), précédé pendant la phase pilote d'un bandeau « Rejoindre le pilote » ; ce bandeau sera retiré à l'ouverture au public.

### Ajouté

- Saisons : l'administrateur d'une tontine terminée la relance (`POST /tontines/:id/relaunch`). La saison suivante est une nouvelle tontine reliée à la précédente (`season`, `series_id`, `previous_id`), avec les mêmes réglages modifiables avant le démarrage et un nouveau code ; une saison ne se relance qu'une fois. Chaque membre resté jusqu'au bout reçoit une invitation et répond « Je participe » ou « Je ne participe pas » (`GET /tontines/season-invitations/mine`, `POST /tontines/season-invitations/:id/accept|decline`) ; il reprend son rang en ordre fixe. Sans réponse au démarrage, l'invitation expire. L'administrateur suit les réponses (`GET /tontines/:id/season-invitations`) ; `GET /tontines/:id` indique les saisons voisines et si la relance est possible. App : « Relancer une nouvelle saison », invitations sur l'accueil, pastille « Saison N », lien vers l'historique de la saison précédente.
- Ordre de passage choisi par l'administrateur (`PUT /tontines/:id/order`) : en ordre fixe et avant le démarrage, il range les autres membres et garde le dernier tour ; les demandes d'échange en attente sont annulées. App : « Organiser l'ordre » dans la liste des membres, par glisser-déposer.
- Relevé PDF de la tontine : page « Vue d'ensemble » avec les membres en lignes, les tours en colonnes et l'état de chaque versement (validé, en cours, non déclaré, bénéficiaire).
- App : relevé PDF d'une tontine, pour chaque membre depuis les réglages : chaque tour avec son bénéficiaire, sa cagnotte et le versement de chacun, les totaux validés, les tours clôturés et ce qui reste à verser.

### Modifié

- Relevé PDF de la tontine réservé à l'administrateur (document de référence en cas de litige, qui ne doit pas circuler entre membres).
- App : le bandeau d'une notification reçue app ouverte disparaît seul après 5 secondes ; elle reste dans le centre de notifications.
- App : ouvrir le centre de notifications vaut lecture ; le compteur de la cloche retombe à zéro, et les nouvelles restent signalées pendant la visite. Le bouton « Tout marquer comme lu » disparaît.

### Corrigé

- App : « Quitter la tontine », « Supprimer la tontine » et « Régénérer le code » n'aboutissaient pas ou n'affichaient aucun message, la feuille des réglages étant déjà fermée au retour du serveur.
- Une tontine terminée ne se modifie plus (API et app).

### Sécurité

- Un membre qui a déjà reçu la cagnotte ne peut plus quitter une tontine en cours : il doit encore sa part aux tours suivants.

## [0.1.0] - 2026-12-12

Première version déployée pour le pilote en famille. Les données de l'ancienne
version sont converties au démarrage par les migrations (sauvegarde de la base
indispensable avant la mise en production).

### Ajouté

- Transmission du rôle d'administrateur (`POST /tontines/:id/transfer-admin`, confirmée par le PIN), en attente comme en cours de tontine. En ordre fixe, l'ancien et le nouvel administrateur échangent leur place (l'administrateur passe en dernier) ; les autres gardent la leur. Le nouvel administrateur et les autres membres sont prévenus ; l'événement apparaît dans le fil d'activité. App : « Confier l'administration » sur la fiche d'un membre.
- App (3h) : « Déclarer mon versement » refait. Rappel du montant, du bénéficiaire et de l'échéance ; moyen de paiement et date en un toucher (« Aujourd'hui », « Hier », « Autre date ») ; aide à la référence selon le moyen choisi ; preuves expliquées.
- App (3h) : création d'une tontine refaite. Aperçu de la cagnotte pendant la saisie, fuseau horaire proposé d'après l'indicatif du numéro, explication de l'ordre fixe et du tirage au sort conforme aux règles réelles ; après création, ouverture directe de la tontine et de son code d'invitation.
- Demandes d'adhésion : saisir un code d'invitation crée une demande que l'administrateur accepte ou refuse (`POST /tontines/join` renvoie `PENDING`, `GET /tontines/:id/join-requests`, `POST /tontines/join-requests/:id/accept|decline`, `GET /tontines/join-requests/mine`). L'administrateur est prévenu de chaque demande, la personne de la décision. Les demandes sans réponse expirent au démarrage. App : section « Demandes d'adhésion » pour l'administrateur, avec la ponctualité de chacun ; « Demandes envoyées » sur l'accueil.
- API : chaque tontine de `GET /tontines` indique où en est l'utilisateur dans le tour en cours (`my_turn` : rôle, statut de sa déclaration, échéance, montant, cagnotte, versements validés, réception confirmée, nombre de décisions qui l'attendent).
- App (3h) : accueil refait, avec une salutation selon l'heure et le prénom, le résumé de la journée, les totaux « À verser », « En attente » et « À recevoir » par devise, et « Mes tours en cours » triés par urgence.
- App (3h) : détail d'une tontine refait. La cagnotte s'affiche avec un anneau de progression et la bénéficiaire en or ; une carte « action du moment » propose déclarer, compléter, confirmer la réception ou clôturer ; chaque versement a sa pastille de statut. Pour une tontine en préparation, le code d'invitation est affiché.
- App (3h) : squelettes de chargement, états vides et messages d'erreur avec « Réessayer » sur tous les écrans ; retours tactiles sur les actions importantes.
- App : modification du montant, de la fréquence et du délai de grâce tant que la tontine n'a pas démarré (déjà permis par l'API).
- App : recours « Vous ne recevez pas de code ? » sur les écrans de PIN oublié.
- Identité visuelle : nouveau logo (quatre membres et le bénéficiaire en or), palette gris ardoise, vert profond et or, police Plus Jakarta Sans. Icônes Android (adaptative, monochrome pour Android 13), iOS et web ; petite icône des notifications push.
- App : mode sombre, qui suit le téléphone par défaut ; choix « Apparence » dans le profil (comme le téléphone, clair, sombre).
- App : écran de démarrage aux couleurs de la marque (Android et iOS) et trois écrans de présentation au premier lancement.
- Site : nouvelles couleurs, police et logo, mode sombre automatique selon l'appareil.
- Suppression du compte par son titulaire (`DELETE /users/me`, confirmée par le PIN), exigée par Google Play et l'App Store. Refusée tant que l'utilisateur participe à une tontine en attente ou en cours ; ensuite le compte est anonymisé (« Compte supprimé », numéro libéré, sessions révoquées) et sa photo, les preuves de ses déclarations, ses notifications et ses appareils sont supprimés.
- Chiffres du profil calculés par l'API (`stats` dans `GET /users/me` : tontines en cours, tontines terminées, tours reçus).
- App : « Supprimer mon compte » dans le profil ; aide avec liens vers le guide et la FAQ ; lien vers la politique de confidentialité.
- Site : politique de confidentialité, page de suppression du compte ; guide des testeurs du pilote.
- App : notifications push (Firebase Cloud Messaging) sur Android et iOS. Autorisation demandée après connexion, jeton envoyé à l'API, bandeau quand l'app est ouverte, ouverture de la tontine concernée au toucher, désinscription de l'appareil à la déconnexion. Configuration hors du dépôt (`config/firebase.json`) ; sans elle, l'app fonctionne sans push.
- Centre de notifications (`GET /notifications`, lecture d'une ou de toutes, compteur de non lues), alimenté par tous les événements des tontines : arrivée d'un membre, démarrage et nouveau tour, versement à valider, validé, refusé, précision demandée, contestation, tous les versements validés, réception confirmée, messages, échanges de tours, fin de tontine.
- Rappels J-3, J-1, jour J et retard à 9 h, heure locale de chaque tontine, seulement pour les membres qui n'ont pas déclaré, un seul envoi par rappel.
- Push par Firebase Cloud Messaging (`PUSH_PROVIDER=fcm`), jetons d'appareil (`/notifications/devices`) et préférences (`/notifications/settings`).
- App : centre de notifications relié à l'API (ouverture de la tontine concernée, tout marquer comme lu), pastille du nombre de non lues, préférences d'envoi réelles (rappels, activité) à la place de réglages factices.
- Ponctualité de chaque membre, visible par tout le groupe : part des 12 derniers versements validés payés au plus tard à la fin du délai de grâce (`reliability` : `on_time`, `total`, `rate`, null pour un nouveau membre), dans le profil, la liste des membres et le tableau du tour.
- Ordre de passage explicite (`rotation` dans `GET /tontines/:id`) : tours passés, en cours, à venir.
- Échanges de tours (`/tontines/:id/swaps`, `/swaps/:id/accept|decline|cancel|approve|reject`) : accord du membre sollicité puis de l'administrateur, ordre fixe seulement, tours pas encore commencés, administrateur exclu.
- App : ponctualité dans le profil, l'accueil et la liste des membres ; liste des membres dans l'ordre de passage ; proposer, accepter, approuver ou refuser un échange de tours ; textes du fil d'activité pour les preuves et les échanges.
- Preuves jointes aux déclarations (`POST/GET /declarations/:id/proofs`, `DELETE /declarations/:id/proofs/:proofId`) : 3 photos au plus, stockées dans Supabase Storage (dossier privé), lisibles par les membres via des liens de 10 minutes.
- Vraie photo de profil (`PUT/DELETE /users/me/avatar`, `GET /users/:id/avatar`), visible seulement par la personne et les membres de ses tontines.
- Traitement des images par l'API : format vérifié d'après le contenu, conversion en WebP, réduction, suppression des métadonnées (dont la position GPS).
- App : preuves jointes en déclarant (galerie ou appareil photo), consultables en plein écran ; photo de profil réelle, avec retrait possible.
- Registre déclaratif : chaque membre déclare son versement (`POST /cycles/:id/declarations` : moyen, date, référence, note). Le montant et la devise sont ceux de la tontine.
- Validation des versements (`POST /declarations/:id/validate`, `/refuse`, `/request-info`) par l'administrateur ; les versements de l'administrateur sont validés par le bénéficiaire du tour.
- Contestation d'un versement validé par le bénéficiaire (`/dispute`), tranchée par l'administrateur.
- Confirmation de réception par le bénéficiaire (`POST /cycles/:id/confirm-receipt`) puis clôture du tour par l'administrateur (`POST /cycles/:id/close`), qui lance le tour suivant.
- Tableau du tour (`GET /cycles/:id/board`), file « à valider » (`GET /declarations/to-review`), historique personnel (`GET /declarations/mine`).
- Fil d'échanges par déclaration (`/declarations/:id/comments`) et fil d'activité par tontine (`GET /tontines/:id/activity`).
- Devise EUR, à côté de USD et CDF.
- Numéros de téléphone internationaux au format E.164, pour les pays listés dans `SUPPORTED_PHONE_COUNTRIES` (par défaut RDC, France, Belgique). Les écritures locales (`00…`, espaces, `+` manquant) sont normalisées.
- Fuseau horaire par tontine (`timezone`, obligatoire à la création) : l'échéance de chaque tour tombe à 18 h heure locale, changements d'heure compris.
- Délai de grâce par tontine (`grace_days`, 0 à 3 jours, 3 par défaut) et dates `due_at` et `grace_until` sur chaque tour.
- Vérification du numéro de téléphone par code à l'inscription (`POST /auth/verify-phone`, `POST /auth/resend-verification`), activable par `PHONE_VERIFICATION=required`.
- Module de notifications avec interface de prestataire (`NOTIFICATION_PROVIDER`), prêt pour un envoi SMS ou WhatsApp réel.
- Indicateur `must_change_pin` à la connexion pour les comptes qui ont encore un PIN à 4 chiffres.
- Mode opératoire du dépôt (`CONTRIBUTING.md`) : branches, commits, revues, versions, releases et hotfix.
- Protection des branches `develop` et `main` par rulesets GitHub, documentée dans `CONTRIBUTING.md`.
- Politique de sécurité (`SECURITY.md`) et signalement privé des failles.
- Intégration continue GitHub Actions : lint, compilation, tests unitaires et de bout en bout sur PostgreSQL, migrations sur base vierge, audit des dépendances, détection de secrets.
- Analyse CodeQL et mises à jour Dependabot vers `develop`.
- Modèles de pull request et de tickets.
- Point de santé `GET /health` (API et base de données) pour l'hébergeur et la supervision.
- Configuration TLS vérifiée de la base (`DATABASE_SSL_CA`) et procédure Supabase (`docs/operations/base-de-donnees.md`).

### Modifié

- App : relevé PDF de mes versements refait aux couleurs de la marque : en-tête ardoise avec la période et le nombre de versements, totaux validés et en attente par devise, statuts en pastilles, versements refusés barrés et exclus des totaux, police Plus Jakarta Sans, pages numérotées.
- App : thème entièrement revu (boutons, cartes, champs, onglets, dialogues) ; couleurs de statut et de ponctualité lisibles en mode clair comme en mode sombre ; plus aucune couleur écrite en dur dans les écrans, hors visionneuse de preuves et code QR.
- Site public réécrit pour le modèle déclaratif (accueil, FAQ, guide, CGU, à propos) : aucun argent détenu, preuves, ponctualité, gratuit pendant le pilote, RDC et diaspora.
- README, SPECS et ROADMAP réécrits pour le modèle déclaratif.
- **Rupture** : identifiant définitif de l'app `com.likelemba.app` (au lieu de `com.example.likelemba`) ; une version de test déjà installée doit être désinstallée.
- App iOS : version minimale iOS 15 (exigence de Firebase).
- Le contrôle des tours en retard passe de minuit (heure du serveur) à toutes les heures.
- Un tour passe en retard à la fin du délai de grâce, plus à l'échéance.
- Quitter une tontine en cours exige un versement validé pour le tour en cours.

- **Rupture** : la création d'une tontine exige `timezone` ; le montant accepte au plus 2 décimales et 10 000 000 au maximum.
- Les montants sont stockés en unités mineures entières (`contribution_minor`, centimes) ; l'API continue d'exposer `amount_per_member` sous forme de chaîne.
- Fuseau et délai de grâce sont figés une fois la tontine démarrée.
- CI : version de Flutter figée (3.38.9) et job mobile désormais bloquant.
- **Rupture** : un nouveau PIN (inscription, changement, réinitialisation) doit contenir exactement 6 chiffres, sans chiffres identiques ni suite. Les PIN à 4 chiffres existants restent acceptés à la connexion.
- **Rupture** : `PATCH /users/update-pin` renvoie un nouveau jeton ; les autres sessions sont déconnectées.
- **Rupture** : une tontine ne se rejoint plus que par son code d'invitation, et seulement avant son démarrage.
- **Rupture** : les requêtes contenant des champs inconnus sont refusées (400) sur toutes les routes ; les corps de requête sont validés par des DTO.
- Les tests de bout en bout utilisent exactement la configuration de production (`configureApp`).
- Configuration de base de données unique pour l'application et le CLI de migration.
- Durée de vie des jetons lue depuis `JWT_EXPIRATION` (7 jours par défaut, comme avant).
- Node.js 22 requis ; suppression du correctif de compatibilité Node 18.
- `@nestjs/cli` déplacé en dépendance de développement.
- Versions alignées sur `0.1.0` (API et application).

### Retiré

- App : service de notifications locales jamais appelé (`services/notifications/notification_service.dart`).
- Anciennes CGU et anciens guides (`docs/cgu`, `docs/guide/user_guide.md`, manuels LaTeX, copies servies dans `backend/public/docs`) et script `update_css.sh`.
- **Rupture** : `trust_score`, fixé à 100 et jamais mis à jour, remplacé par `reliability`.
- **Rupture** : `profile_photo_url`, qui acceptait n'importe quel lien (risque de pistage des membres) et n'était jamais réellement rempli par l'app.
- **Rupture** : commission Likelemba de 2 % et `GET /payments/estimate-fees`.
- **Rupture** : le module de paiement intégré (`/payments/*`) est désactivé par défaut (`PAYMENT_MODE=declarative`).
- Variables `COMMISSION_RATE` et `FREE_MEMBER_THRESHOLD` du modèle `.env.example` : elles n'étaient lues nulle part (constat C13 de l'audit).

### Corrigé

- Données de l'ancienne version réparées à la mise à jour : numéros saisis au format national congolais (« 0812… ») passés en +243, sans quoi leurs titulaires ne pouvaient plus se connecter ; tours de l'ancien circuit de collecte non clôturés rouverts pour qu'on puisse y déclarer ; membres sans position numérotés dans leur ordre d'arrivée.
- App : la date d'un versement pouvait être refusée à tort ; le calendrier suit maintenant la règle de l'API (jusqu'à 90 jours avant le début du tour).
- App : création d'une tontine alignée sur l'API (nom de 2 à 80 caractères, description limitée à 500, espaces retirés).
- App : le relevé PDF tenait sur une seule page et échouait au-delà d'une vingtaine de versements ; il ne reprenait que les 100 plus récents. Il couvre désormais toute la période, sur autant de pages que nécessaire.
- App : l'historique indique quand seuls les 100 versements les plus récents sont affichés.
- App : le message « Demande d'adhésion envoyée » s'affichait alors que la personne était déjà membre ; il correspond maintenant à une vraie demande.
- App : « À verser » comptait encore un versement déjà déclaré ou validé, et « À recevoir » une cagnotte déjà reçue.
- App : un membre à qui l'on demandait une précision n'avait pas de bouton pour compléter sa déclaration.
- App : « En retard » s'affichait pour tout le tour après le délai de grâce, même quand tous les versements étaient faits ; il n'apparaît plus que s'il manque un versement.
- App : le menu d'une tontine proposait d'inviter dans une tontine déjà démarrée, de la supprimer une fois terminée, ou de la quitter une fois terminée, ce que l'API refuse ; il contenait aussi une entrée « Gérer les membres » sans effet. Le menu suit désormais les règles de l'API.
- App : le nom « likelemba » manquait sous le logo de l'écran de démarrage et de la première page de présentation.
- App : fréquence et ordre de passage affichés en français (« Mensuelle », « Ordre fixe ») au lieu des codes de l'API.
- App : barre de l'écran d'inscription illisible (texte blanc sur fond blanc) ; indicateur de chargement invisible dans les boutons désactivés.
- App : les chiffres du profil affichaient toujours 0 (champs absents de l'API).
- App : le lien du message d'invitation menait à une page inexistante (`/download`).
- App : à la déconnexion ou à la suppression du compte, l'appareil cesse de recevoir les notifications même si l'API refuse la désinscription.
- App : les champs du PIN n'acceptent que des chiffres ; un lien qui ne s'ouvre pas affiche un message au lieu de lever une erreur.
- Sécurité : versions corrigées de `brace-expansion`, `glob` et `minimatch` (dépendances indirectes de TypeORM, Jest et Nest CLI), dont une alerte de gravité élevée ; `glob` et `minimatch` sont imposés par `overrides` tant que TypeORM 0.3 en réclame une version vulnérable.
- Push : l'inscription de l'appareil échouait (« API disabled ») ; activation de l'inscription par identifiant d'installation Firebase sur Android et iOS, et envoi par le champ `fids` côté API.
- App iOS : textes d'autorisation de la galerie et de l'appareil photo, sans lesquels l'app se fermait à l'ouverture de la galerie.
- Application mobile : 30 remarques de `flutter analyze` corrigées (résultats ignorés, contexte utilisé après un appel asynchrone, API dépréciées) ; test par défaut cassé remplacé par 17 tests unitaires.
- Limitation de débit par client derrière le proxy de l'hébergeur (`TRUST_PROXY`).
- Erreurs de lint bloquantes ; formatage Prettier appliqué au back-end.
- Test de bout en bout par défaut qui visait une route inexistante.

### Sécurité

- Un code d'invitation ne fait plus entrer directement dans une tontine : il faut l'accord de l'administrateur.
- Codes d'invitation plus longs (`LIK-XXXX-XXXX`, environ 1 100 milliards de possibilités, sans caractères ambigus) ; saisie tolérante (minuscules, sans tirets). Les anciens codes restent valables jusqu'à leur expiration.
- Essais de code limités à 5 par minute et par compte, en plus de la limite par adresse IP.
- Le numéro de téléphone n'est plus transmis aux autres membres (relations membres, bénéficiaire, auteurs, activité) : il n'est chargé que pour son titulaire et pour la connexion.
- Le code de réinitialisation n'est plus écrit dans les journaux ; les numéros y sont masqués (constat C3).
- Blocage progressif après des échecs de PIN : 15 min, 1 h, puis 24 h ; le compteur ne repart plus à zéro au déblocage (C4).
- Codes à usage unique limités à 5 essais et 60 s minimum entre deux envois au même numéro (C4).
- Révocation des jetons au changement ou à la réinitialisation du PIN (`token_version`, C11).
- Même message et même temps de réponse pour un numéro inconnu et un PIN faux (anti-énumération).
- Les colonnes internes de sécurité (tentatives, blocage, codes, version de jeton) ne sont plus renvoyées par l'API (C15 en partie).
- Tirage au sort des bénéficiaires et codes d'invitation générés avec un aléa cryptographique (`crypto.randomInt`) au lieu de `Math.random` (alerte CodeQL).
- Dépendances mises à jour : de 34 vulnérabilités en production (dont 2 critiques) à 3 de gravité moyenne.
- `backend_logs.txt` et `.idea/` retirés du suivi Git.

[Non publié]: https://github.com/epsi12-lab/Likelemba/compare/v0.1.0...develop
[0.1.0]: https://github.com/epsi12-lab/Likelemba/releases/tag/v0.1.0
