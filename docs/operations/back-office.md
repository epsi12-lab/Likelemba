# Back-office d'exploitation

Outil web réservé à l'équipe Likelemba (ADR-0009), servi par l'API à l'adresse `/backoffice/`. Premier palier : indicateurs, recherche d'un compte par numéro complet, déblocage, code de réinitialisation du PIN, vue en lecture seule d'une tontine, journal.

## Principes

- Comptes d'équipe distincts des comptes membres, créés uniquement en ligne de commande.
- Mot de passe et code de double authentification (application de type Google Authenticator, Aegis, 1Password) à chaque connexion ; un code ne sert qu'une fois.
- Session de 30 minutes ; compte d'équipe bloqué 15 minutes après 5 échecs ; 10 essais de connexion par minute et par adresse.
- Jetons d'équipe signés avec une clé distincte : ils ne donnent aucun accès à l'app, et un jeton de membre n'ouvre pas le back-office.
- Lecture seule par défaut ; numéros toujours masqués ; chaque consultation et chaque action enregistrée avec son auteur et, pour les actions, un motif.
- Rôles : `SUPPORT` (tout sauf le journal) et `ADMIN` (plus le journal).

## Mise en place (une fois)

1. Générer la clé du back-office sur un poste de confiance :
   ```bash
   openssl rand -base64 32
   ```
2. Dans Render, ajouter la variable `BACKOFFICE_ENCRYPTION_KEY` avec cette valeur, puis redéployer. Conserver la clé dans le coffre de mots de passe : la perdre rend illisibles les secrets de double authentification (il faudrait recréer les comptes d'équipe).
3. Créer le premier compte, depuis le dossier `backend` d'un poste de confiance, avec la connexion à la base de production chargée sans affichage (comme pour la sauvegarde) :
   ```bash
   read -rs DB_PASS
   export NODE_ENV=production DATABASE_URL="postgresql://postgres.<PROJECT-REF>:${DB_PASS}@<HÔTE-DU-POOLER>:5432/postgres"
   read -rs BACKOFFICE_ENCRYPTION_KEY && export BACKOFFICE_ENCRYPTION_KEY
   npm run staff:create -- --email <e-mail> --name "<Prénom Nom>" --role ADMIN
   unset DATABASE_URL DB_PASS BACKOFFICE_ENCRYPTION_KEY
   ```
   La commande demande le mot de passe deux fois, sans l'afficher (12 caractères au moins, à ranger dans le coffre). Elle affiche ensuite une seule fois le secret de double authentification : l'enregistrer dans l'application d'authentification (lien `otpauth://` ou saisie manuelle), puis fermer le terminal.

## Réinitialiser un PIN oublié

Règle validée le 12/12/2026 : tant que les numéros ne sont pas vérifiés par SMS, un code n'est remis que si **la demande vient du numéro du compte**.

1. Le membre écrit au support sur WhatsApp (ou par SMS) depuis le numéro de son compte ; l'app prépare ce message (« Code PIN oublié », puis « Écrire sur WhatsApp »).
2. Dans le back-office, onglet Comptes : rechercher ce numéro, exactement celui d'où vient le message.
3. « Code de réinitialisation du PIN » : cocher que la demande vient du numéro du compte, indiquer le motif, générer.
4. Envoyer le code **sur le même fil**, jamais ailleurs. Il est valable quelques minutes et ne sert qu'une fois.
5. Le membre ouvre « Code PIN oublié », saisit son numéro, touche « J'ai un code du support », entre le code et choisit un nouveau PIN. Ses autres sessions sont fermées.

Refuser toute demande venant d'un autre numéro, même au nom du membre : c'est la parade contre l'usurpation de compte.

## Débloquer un compte

Après plusieurs PIN erronés, un compte est bloqué de 15 minutes à 24 heures. Si le membre connaît son PIN mais ne peut pas attendre : onglet Comptes, « Débloquer », avec un motif. Le PIN ne change pas.

## Contrôle

- Le journal (rôle `ADMIN`) liste connexions, échecs, recherches, consultations et actions. Le relire chaque semaine, en même temps que la sauvegarde.
- Un compte d'équipe qui quitte le projet : renseigner `disabled_at` en base (une action dédiée viendra au palier suivant).
