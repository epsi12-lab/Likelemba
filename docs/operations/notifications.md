# Notifications

## Ce qui existe

| Élément | Rôle |
| --- | --- |
| Centre de notifications | Chaque notification est enregistrée pour son destinataire (`GET /notifications`), lue ou non, conservée 90 jours |
| Push | Copie envoyée sur le téléphone par Firebase Cloud Messaging, selon les préférences de la personne |
| Rappels | Traitement horaire ; envoi à partir de 9 h, heure locale de chaque tontine |
| Codes à usage unique | Canal séparé (`NOTIFICATION_PROVIDER`), réservé aux codes SMS ou WhatsApp |

Une panne d'envoi ne fait jamais échouer l'action qui l'a déclenchée : elle est seulement journalisée, sans contenu ni jeton.

## Qui reçoit quoi

| Événement | Destinataires |
| --- | --- |
| Arrivée d'un membre | Administrateur |
| Démarrage, nouveau tour | Tous ; le bénéficiaire reçoit un message à part |
| Versement déclaré ou complété | Administrateur ; le bénéficiaire si c'est l'administrateur qui a versé |
| Validé, refusé, précision demandée | Auteur de la déclaration |
| Contestation | Administrateur et auteur |
| Tous les versements validés | Bénéficiaire (une fois par tour) |
| Réception confirmée | Administrateur |
| Message sur une déclaration | Auteur, administrateur, bénéficiaire, sauf celui qui écrit |
| Échange de tours | Membre sollicité, puis administrateur, puis les deux membres |
| Tontine terminée | Tous |

## Rappels

| Rappel | Quand (heure locale de la tontine) | Destinataires |
| --- | --- | --- |
| J-3, J-1, jour J | à partir de 9 h | Membres sans déclaration en cours (ou refusée, ou en attente de précision) |
| Retard | le lendemain de la fin du délai de grâce | Mêmes membres, et un récapitulatif à l'administrateur |

Chaque rappel est envoyé une seule fois par personne (clé anti-doublon en base), même si le traitement repasse, redémarre ou tourne sur plusieurs instances. Le bénéficiaire du tour n'est jamais relancé.

## Préférences

`GET/PATCH /notifications/settings` : `push_reminders`, `push_activity`. Elles ne coupent que le push ; le centre de notifications reste complet.

## Variables de l'API

| Variable | Valeur |
| --- | --- |
| `PUSH_PROVIDER` | `log` (défaut : aucun envoi réel) ou `fcm` |
| `FIREBASE_SERVICE_ACCOUNT` | Avec `fcm` : le JSON du compte de service Firebase, encodé en base64 |

Avec `PUSH_PROVIDER=fcm` et sans compte de service, l'API refuse de démarrer.

## Mettre en place Firebase

### 1. Projet et apps (console.firebase.google.com)

1. Créer un projet nommé `likelemba`, sans Google Analytics.
2. Ajouter une app Android : nom du paquet `com.likelemba.app`, surnom « Likelemba Android ». L'empreinte SHA-1 n'est pas nécessaire pour les notifications. Le fichier `google-services.json` proposé n'est pas utilisé (voir l'étape 3).
3. Ajouter une app Apple : identifiant du bundle `com.likelemba.app`, surnom « Likelemba iOS ». Le fichier `GoogleService-Info.plist` n'est pas utilisé non plus.

### 2. Clé de l'API (serveur)

1. Project settings, Service accounts, « Generate new private key » : un fichier JSON est téléchargé. Il donne le droit d'envoyer des notifications au nom du projet : c'est un secret.
2. L'encoder en base64 sur une seule ligne :
   - PowerShell : `[Convert]::ToBase64String([IO.File]::ReadAllBytes("cle.json"))`
   - macOS ou Linux : `base64 -i cle.json | tr -d '\n'`
3. Sur Render, ajouter `FIREBASE_SERVICE_ACCOUNT` (la valeur obtenue) et `PUSH_PROVIDER=fcm`.
4. Supprimer le fichier JSON du poste. Ne jamais le mettre dans le dépôt ni le coller dans une conversation.

Pour remplacer la clé : en générer une nouvelle, mettre à jour Render, redéployer, puis supprimer l'ancienne dans Google Cloud (IAM, comptes de service, clés).

### 3. Configuration de l'app (poste de développement)

Les identifiants des apps clientes ne sont pas des secrets : Firebase indique qu'ils peuvent figurer dans le code. On les garde toutefois hors du dépôt, dans un fichier local, pour ne pas mélanger les projets (recette, production) :

1. Copier `mobile/config/firebase.example.json` en `mobile/config/firebase.json` (ignoré par git).
2. Le remplir depuis Project settings, General, « Your apps » :

| Clé | Où la trouver |
| --- | --- |
| `FIREBASE_PROJECT_ID` | Project ID |
| `FIREBASE_MESSAGING_SENDER_ID` | Project number |
| `FIREBASE_ANDROID_API_KEY`, `FIREBASE_ANDROID_APP_ID` | App Android : Web API Key (onglet General du projet) et App ID |
| `FIREBASE_IOS_API_KEY`, `FIREBASE_IOS_APP_ID` | App Apple : mêmes informations |

3. Lancer l'app avec `flutter run --dart-define-from-file=config/firebase.json`. Dans Android Studio : Run, Edit Configurations, champ « Additional run args ».

Sans ce fichier, l'app fonctionne normalement, sans push : le centre de notifications reste complet.

### 4. iPhone (quand le compte Apple Developer sera actif)

1. Sur developer.apple.com, Keys : créer une clé avec « Apple Push Notifications service (APNs) » et la télécharger (fichier `.p8`, téléchargeable une seule fois).
2. Dans Firebase, Project settings, Cloud Messaging, app Apple : déposer la clé avec son Key ID et le Team ID.
3. Dans Xcode, cible Runner, Signing & Capabilities : ajouter « Push Notifications » et « Background Modes » (case « Remote notifications »).

L'app exige iOS 15 au minimum, comme Firebase.

## Ce que fait l'app

- Inscription par identifiant d'installation Firebase (FID) : mode exigé par firebase_messaging 17, activé dans `AndroidManifest.xml` (`firebase_messaging_installation_id_enabled`) et `Info.plist` (`FirebaseMessagingInstallationIdEnabled`). L'API envoie à ces identifiants par le champ `fids` de FCM.

- Après connexion, elle demande l'autorisation (Android 13 et plus, iOS), envoie le jeton de l'appareil à l'API et le renouvelle quand Firebase le change.
- App ouverte : un bandeau en bas de l'écran, avec « Voir » pour ouvrir la tontine ; le compteur de la cloche se met à jour.
- Notification touchée (app en arrière-plan ou fermée) : ouverture de la tontine concernée.
- À la déconnexion : jeton retiré de l'API puis supprimé de l'appareil.
