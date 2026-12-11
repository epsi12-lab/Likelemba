# Spécifications de Likelemba

Version du 11 décembre 2026, modèle déclaratif (étape 3). Le détail du passage depuis l'ancien modèle à paiement intégré est dans [docs/evolution/etape-3-inventaire.md](./docs/evolution/etape-3-inventaire.md).

## 1. Principe

Likelemba est un registre partagé. L'argent circule directement entre les membres, par leurs moyens habituels (Mobile Money, virement, espèces). L'application enregistre les engagements, les déclarations et leurs preuves, fait valider, rappelle les échéances et rend la ponctualité visible. Elle ne reçoit, ne détient et ne transfère jamais d'argent.

Pendant le pilote, aucun frais n'est affiché ni facturé. Le revenu prévu ensuite est un abonnement des organisateurs, jamais une commission sur les tontines.

## 2. Comptes

- Identifiant : numéro de téléphone au format E.164, pour les pays de `SUPPORTED_PHONE_COUNTRIES` (par défaut RDC, France, Belgique).
- Code PIN de 6 chiffres, ni chiffres identiques ni suite croissante ou décroissante. Les PIN à 4 chiffres d'avant cette règle restent acceptés à la connexion avec `must_change_pin`.
- Blocage progressif : 15 minutes après 3 échecs, 1 heure après 6, 24 heures après 9 et au-delà.
- Changer ou réinitialiser le PIN révoque toutes les autres sessions (`token_version`).
- Vérification du numéro par code, activable (`PHONE_VERIFICATION=required`) quand un fournisseur SMS ou WhatsApp sera branché.
- Le numéro n'est transmis qu'à son titulaire (profil, connexion), jamais aux autres membres.
- Photo de profil facultative, visible seulement de la personne et des membres de ses tontines.
- Suppression du compte par son titulaire (`DELETE /users/me`, confirmée par le PIN), refusée tant qu'il participe à une tontine en attente ou en cours. Le compte est anonymisé : nom remplacé par « Compte supprimé », numéro libéré, PIN inutilisable, sessions révoquées ; photo, preuves de ses déclarations, notifications et appareils supprimés. Ses versements dans les tontines terminées restent dans l'historique du groupe.

## 3. Tontines

- Paramètres : nom, cotisation par membre (en centimes), devise (EUR, USD, CDF), fréquence (quotidienne, hebdomadaire, mensuelle), ordre de passage (fixe ou tirage au sort), fuseau horaire IANA, délai de grâce de 0 à 3 jours (3 par défaut).
- Adhésion par code d'invitation ou QR code. L'administrateur est le créateur.
- Ordre fixe : ordre d'arrivée, l'administrateur passe en dernier.
- Échéance de chaque tour à 18 h, heure locale de la tontine ; fin du délai de grâce `grace_until`.
- Le bénéficiaire ne cotise pas pour son tour : cagnotte = cotisation × (N − 1).
- Quitter : possible avant le démarrage ; ensuite seulement si le versement du tour en cours est validé et qu'on n'en est pas le bénéficiaire. L'administrateur ne quitte pas sa tontine ; il peut la supprimer tant qu'aucun versement n'a été validé.

## 4. Déroulement d'un tour

1. Chaque membre, sauf le bénéficiaire, déclare son versement : moyen, date de paiement, référence, note, jusqu'à 3 preuves photo.
2. L'administrateur valide, demande une précision ou refuse avec un motif. Les versements de l'administrateur sont validés par le bénéficiaire du tour.
3. Le bénéficiaire peut contester un versement validé qu'il n'a pas reçu ; l'administrateur tranche. Une contestation ouverte bloque la clôture.
4. Quand tout est validé, le bénéficiaire confirme la réception.
5. L'administrateur clôt le tour ; le suivant démarre. Après le dernier tour, la tontine est terminée.

États d'une déclaration : déclarée, à préciser, validée, refusée, contestée.

## 5. Ponctualité

Pour chaque membre : part de ses 12 derniers versements validés dont la date de paiement déclarée est au plus tard la fin du délai de grâce. Affichée « X % à l'heure sur N versements », « Nouveau » sans historique. Un versement refusé ne compte pas. Visible des membres des tontines partagées. Aucune modification manuelle.

## 6. Échanges de tours

En ordre fixe seulement, entre deux membres dont les tours n'ont pas commencé, administrateur exclu : demande, acceptation par le membre sollicité, approbation par l'administrateur.

## 7. Notifications

- Centre de notifications dans l'app, alimenté par tous les événements des tontines.
- Push par Firebase Cloud Messaging, avec préférences « rappels » et « activité ».
- Rappels à 9 h, heure locale de la tontine : trois jours avant, la veille, le jour J, puis le lendemain de la fin du délai de grâce en cas de retard. Seuls les membres sans déclaration active les reçoivent, une fois par rappel.

## 8. Fichiers

Preuves et photos de profil dans Supabase Storage (région Paris), dossiers privés `preuves` (5 Mo) et `avatars` (2 Mo). L'API vérifie le format d'après le contenu, convertit en WebP, réduit l'image et retire les métadonnées (position GPS comprise). Les membres y accèdent par des liens de 10 minutes.

## 9. Architecture

- API NestJS 11 et TypeORM 0.3 sur PostgreSQL (Supabase, pooler de session), hébergée sur Render (Francfort). Montants en unités mineures (`contribution_minor`), dates d'échéance calculées avec luxon.
- Application Flutter (Android, iOS, web) : Riverpod, GoRouter, Dio, stockage sécurisé du jeton.
- Site public statique servi par l'API depuis `backend/public`.
- Module de paiement intégré conservé mais désactivé (`PAYMENT_MODE=declarative` par défaut).

Endpoints : voir Swagger sur `/api/docs`.
