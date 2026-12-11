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

## Mettre en place Firebase (étape 3e-2)

1. Créer le projet Firebase (console.firebase.google.com), sans Google Analytics.
2. Ajouter l'app Android avec l'identifiant définitif de l'app.
3. Pour iOS : une clé APNs du compte Apple Developer, déposée dans Firebase (Project settings, Cloud Messaging).
4. Project settings, Service accounts : générer une clé privée (fichier JSON). L'encoder en base64 et la mettre dans `FIREBASE_SERVICE_ACCOUNT` sur Render, puis `PUSH_PROVIDER=fcm`. Supprimer le fichier du poste ensuite.
5. Remplacer la clé : en générer une nouvelle, mettre à jour Render, redéployer, puis supprimer l'ancienne dans Google Cloud (IAM, comptes de service).
