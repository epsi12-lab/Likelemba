# Règles métier

Ces règles sont appliquées par l'API ; l'application les reprend pour n'afficher que les actions possibles. En cas d'écart, c'est l'API qui fait foi.

## Rôles

- **Administrateur** : crée la tontine (ou la reçoit par transmission), accepte les membres, valide les versements, clôture les tours. Il peut confier son rôle à un autre membre, avec son code PIN.
- **Membre** : déclare ses versements, confirme la réception de la cagnotte quand c'est son tour.

## Cycle de vie

1. **En préparation** (`PENDING`). L'administrateur partage un code `LIK-XXXX-XXXX`, valable 7 jours et régénérable. Saisir le code crée une **demande d'adhésion** que l'administrateur accepte ou refuse (5 essais de code par minute et par compte). Montant, devise (EUR, USD, CDF), fréquence, fuseau horaire et délai de grâce (0 à 3 jours) restent modifiables.
2. **En cours** (`ACTIVE`), après le démarrage par l'administrateur (au moins 2 membres). Les demandes d'adhésion et invitations sans réponse expirent. Seuls le nom et la description restent modifiables.
3. **Terminée** (`COMPLETED`), quand chaque membre a reçu la cagnotte. Plus rien n'est modifiable ; l'historique reste consultable et l'administrateur peut lancer une nouvelle saison.

## Ordre de passage

- **Ordre fixe** : par ordre d'arrivée, l'administrateur toujours en dernier (celui qui organise reçoit après tout le monde). Avant le démarrage, l'administrateur peut ranger les autres membres. Deux membres peuvent échanger leurs tours (accord des deux, puis de l'administrateur) tant que ces tours n'ont pas commencé.
- **Tirage au sort** : le bénéficiaire de chaque tour est tiré parmi ceux qui n'ont pas encore reçu.

## Un tour

- Échéance à 18 h, heure du fuseau de la tontine, puis délai de grâce.
- Chaque membre sauf le bénéficiaire verse la cotisation : cagnotte = cotisation × (membres − 1).
- Le membre **déclare** son versement (moyen, date, référence, jusqu'à 3 preuves). La date ne peut être ni future ni antérieure de plus de 90 jours au début du tour.
- L'administrateur **valide**, **refuse** ou **demande une précision**. La déclaration de l'administrateur est validée par le bénéficiaire. Le bénéficiaire peut **contester** un versement validé ; l'administrateur tranche.
- Une fois tous les versements validés, le bénéficiaire **confirme la réception**, puis l'administrateur **clôture** le tour ; le suivant démarre aussitôt.

## Quitter, retirer, supprimer

- Avant le démarrage, un membre part librement.
- L'administrateur peut retirer un membre tant qu'aucun tour n'est clôturé.
- En cours, un membre ne peut partir que si son versement du tour est validé, s'il n'est pas le bénéficiaire du tour et **s'il n'a pas encore reçu la cagnotte** (sinon il doit encore sa part aux tours suivants). Il reste au moins 2 membres.
- L'administrateur ne quitte pas sa tontine : il transmet d'abord son rôle.
- Une tontine ayant un versement validé ne se supprime plus (historique immuable).

## Saisons

- L'administrateur d'une tontine terminée la **relance** : la saison suivante est une nouvelle tontine reliée à la précédente (même série), avec les mêmes réglages et un nouveau code. Une saison ne se relance qu'une fois.
- Chaque membre resté jusqu'au bout reçoit une invitation : **Je participe** ou **Je ne participe pas**. Il reprend son rang en ordre fixe. Sans réponse au démarrage, l'invitation expire. De nouveaux membres peuvent entrer avec le code.

## Relevés

- **Relevé de mes versements** : chaque membre, toutes tontines confondues.
- **Relevé de la tontine** : réservé à l'administrateur (document de référence en cas de litige). Vue d'ensemble membres × tours, puis le détail de chaque tour.

## Comptes

- Inscription par numéro de téléphone international et code PIN (6 chiffres). La vérification du numéro par SMS n'est pas encore active.
- PIN oublié : tant que la vérification par SMS n'est pas active, le support remet un code à usage unique, seulement si la demande arrive depuis le numéro du compte.
- Le numéro d'un membre n'est jamais transmis aux autres membres.
- Suppression du compte par son titulaire, refusée tant qu'il participe à une tontine en préparation ou en cours ; le compte est ensuite anonymisé.
