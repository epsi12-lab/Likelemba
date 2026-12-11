# Étape 3 : inventaire des changements

Version du 11 décembre 2026. Ce document recense tout ce qui change entre
l'ancien modèle (paiement intégré par agrégateur, commission de 2 %) et le
nouveau (registre déclaratif, preuves validées par l'administrateur). Chaque
ligne est reprise dans une pull request ; la colonne PR indique laquelle.

## 1. Le modèle en une phrase

| | Ancien modèle | Nouveau modèle |
| --- | --- | --- |
| Argent | Passe par un agrégateur Mobile Money piloté par l'app | Ne passe jamais par Likelemba : chacun paie par ses moyens habituels |
| Cotisation | « Payer ma cotisation » déclenche un paiement | « Déclarer mon versement » avec une preuve (capture, reçu) |
| Validation | Webhook de l'agrégateur | L'administrateur valide ; ses propres versements sont validés par le bénéficiaire du tour |
| Fin de tour | L'admin déclenche le versement du pot | Le bénéficiaire confirme la réception, l'administrateur clôt le tour |
| Revenu | 2 % prélevés sur le pot (groupes de 5+) | Aucun pendant le pilote ; abonnement ou pass par cycle ensuite (prix mesurés au pilote) |
| Zone | RDC (USD, CDF, numéros +243) | International : EUR, USD, CDF ; France, Belgique, RDC d'abord |
| Score | Démarre à 100, rien ne le fait varier | « X % à l'heure sur N versements », calculé, visible du groupe |

## 2. Règles métier décidées (11/12/2026)

1. Pas de trésorier : l'administrateur valide les déclarations.
2. L'administrateur ne valide pas ses propres versements : le bénéficiaire du tour les valide, l'administrateur confirme ensuite la clôture en tant que gestionnaire.
3. Le bénéficiaire ne cotise pas pour son propre tour : cagnotte = cotisation × (N − 1).
4. Délai de grâce : de 0 à 3 jours, 3 par défaut. Pas de pénalité financière pour l'instant (à décider après les retours du pilote).
5. Score visible par tout le groupe. C'est la date de paiement déclarée qui compte, pas la date de validation. Une preuve refusée ne pénalise pas ; une fausse preuve confirmée par un litige pénalise fortement. Aucune modification manuelle.
6. Pas de messagerie générale : un fil d'échanges attaché à chaque déclaration, et un fil d'activité par tontine.
7. Échange de tours : accord des deux membres, puis approbation de l'administrateur ; seulement des tours pas encore commencés, entre membres qui n'ont pas encore reçu.
8. Aucun frais affiché ni facturé pendant le pilote.

## 3. API et base de données

| Élément | Aujourd'hui | Cible | PR |
| --- | --- | --- | --- |
| Devises | `USD`, `CDF` | `EUR`, `USD`, `CDF` | 3a |
| Montants | `numeric(12,2)` manipulés en nombres flottants | Entiers en centimes en base, conversion stricte (2 décimales max) à l'entrée et à la sortie | 3a |
| Numéros | `IsPhoneNumber('CD')`, formats mélangés (`243…`, `+243…`) | Format international E.164 normalisé (`+243…`, `+33…`, `+32…`), liste de pays autorisés configurable | 3a |
| Fuseau horaire | Heure du serveur (échéance à 18 h serveur) | Fuseau IANA par tontine (`Europe/Paris`, `Africa/Kinshasa`…), échéances calculées à l'heure locale | 3a |
| Délai de grâce | Absent | `grace_days` par tontine (0 à 3) | 3a |
| Cotisation | `POST /payments/contribute` (agrégateur) | `POST /cycles/:id/declarations` : montant, moyen, référence, date du paiement, preuve | 3b |
| États d'une cotisation | `PENDING`, `SUCCESS`, `FAILED` | `DÉCLARÉE`, `À PRÉCISER`, `VALIDÉE`, `REFUSÉE`, `CONTESTÉE` | 3b |
| Validation | Webhook | `POST /declarations/:id/validate`, `/refuse`, `/request-info` ; règle « admin validé par le bénéficiaire » | 3b |
| Fin de tour | `POST /payments/payout` (agrégateur) | `POST /cycles/:id/confirm-receipt` (bénéficiaire), puis `POST /cycles/:id/close` (admin) | 3b |
| Commission 2 % | Calculée au versement, transaction `FEE` | Supprimée du parcours ; module paiement conservé mais désactivé | 3b |
| Module paiement | Fournisseur simulé actif | Désactivé par défaut (`PAYMENT_MODE=declarative`) ; réactivable pays par pays plus tard | 3b |
| Preuves | Absentes | Table `proofs` + stockage objet chiffré dans l'UE, accès membres seulement, suppression après le cycle + délai | 3c |
| Fil d'échanges | Absent | Table `declaration_comments` | 3b |
| Fil d'activité | Absent | Table `activity_events` (base du futur journal chaîné de l'étape 4) | 3b |
| Score | `trust_score` fixe à 100 | Calculé à partir des déclarations validées (12 dernières), exposé avec le nombre de versements | 3d |
| Échange de tours | Absent | Table `turn_swaps` : demande, acceptation, approbation | 3d |
| Notifications | Journalisées seulement | Push FCM + table `notifications` (centre de notifications) + jetons d'appareil | 3e |
| Rappels | Cron à minuit heure serveur, J-1 et Jour J, retard envoyé au seul bénéficiaire | Rappels J-3, J-1, Jour J et retard, à l'heure locale de la tontine, envoyés aux membres concernés | 3e |
| Suppressions physiques | Tontines, cycles, transactions supprimables | Remplacées par des statuts (étape 4, préparée ici) | 4 |

## 4. Application mobile

| Écran ou élément | Aujourd'hui | Cible | PR |
| --- | --- | --- | --- |
| Saisie du numéro | `+243` imposé | Choix du pays (RDC, France, Belgique) + numéro, validation par pays | 3a |
| Création de tontine | Devise USD/CDF, pas de fuseau ni de grâce | Devise EUR/USD/CDF, délai de grâce, fuseau pris de l'appareil | 3a |
| Affichage des montants | `$` ou `CDF` | Format selon la devise et la langue (`50,00 €`, `$50.00`, `50 000 CDF`) | 3a |
| Détail d'une tontine | « Payer ma cotisation », « Verser le pot au bénéficiaire » | « Déclarer mon versement », file « À valider » pour l'admin, « Confirmer la réception » pour le bénéficiaire, « Clôturer le tour » | 3b |
| Dialogue « Paiement réussi » et reçu PDF | Reçu de transaction | Reçu de déclaration validée, puis relevé de cycle | 3b |
| Estimation des frais | `GET /payments/estimate-fees` | Retirée | 3b |
| Accueil | Cartes « À payer », « À recevoir », action « Payer » | « À déclarer », « À valider » (admin), « Prochain tour » | 3b |
| Preuve | Absente | Photo (appareil ou galerie), compressée, métadonnées retirées | 3c |
| Profil et membres | Score sur 100 avec libellés | « 92 % à l'heure sur 12 versements », « Nouveau » sans historique | 3d |
| Échange de tours | Absent | Demande, acceptation, approbation | 3d |
| Notifications | Écran local, `NotificationService` jamais appelé (code mort) | Centre de notifications relié à l'API, push, préférences | 3e |
| Design | Thème Material par défaut, couleurs vert/orange/bleu codées en dur | Système de design : palette, typographie, composants, contrastes accessibles, états vides, chargements et erreurs soignés | 3g |
| Textes | Mélange de tons, quelques anglicismes | Textes relus et homogènes, prêts pour la traduction | 3g |

## 5. Site web et portail

| Élément | Aujourd'hui | Cible | PR |
| --- | --- | --- | --- |
| Page d'accueil | « Tontine moderne en RDC », paiement M-Pesa/Orange/Airtel dans l'app, redistribution automatique en 24 h, 2 % de commission | Diaspora et RDC, registre de confiance, preuves, score, aucun argent détenu, pas de tarif affiché pendant le pilote | 3f |
| FAQ | Frais 2 %, agrégateurs, retrait du pot par Mobile Money | Réécrite pour le mode déclaratif | 3f |
| CGU | Facilitateur technique avec EME, commission 2 %, frais opérateurs | Réécrites : registre, responsabilité des membres, preuves, données personnelles ; relecture juridique avant lancement public | 3f |
| Politique de confidentialité | Absente | Nouvelle : données collectées (numéro, nom, preuves), durées de conservation, droits RGPD, hébergement UE | 3f |
| À propos | Centré RDC | Mis à jour | 3f |
| Portail web (Flutter Web) | Mêmes écrans que l'app | Suit automatiquement l'app ; vérification visuelle dans un navigateur | 3g |
| Design du site | CSS maison | Aligné sur le système de design de l'app | 3g |

## 6. Documents du dépôt

| Document | État | Action | PR |
| --- | --- | --- | --- |
| `README.md` | Décrit le modèle Mobile Money et un avancement « 100 % » | Réécrit : modèle déclaratif, état réel, liens vers les documents de fondation | 3f |
| `SPECS.md` | Spécifications de l'ancien modèle | Remplacé par le cahier des charges du MVP et ce document | 3f |
| `ROADMAP.md` | Feuille de route de l'ancien modèle | Remplacée par le plan d'étapes | 3f |
| `docs/guide/user_guide.md`, `USER_MANUAL.tex`, `docs/testing/tester_guide.tex` | Parcours de paiement intégré | Retirés : guide d'utilisation sur le site, `docs/testing/guide-testeurs.md` pour le pilote | 3f |
| `docs/cgu/cgu_v1.md` | Ancien modèle | Retiré : les CGU sont sur le site (`backend/public/legal/cgu.html`) | 3f |
| Suppression du compte | Absente | `DELETE /users/me` et entrée « Supprimer mon compte » dans le profil, page web dédiée (exigé par Google Play et l'App Store) | 3f |

## 7. Ordre des pull requests

| PR | Contenu | Dépend de |
| --- | --- | --- |
| 3a | Devises, centimes, numéros internationaux, fuseau, délai de grâce | |
| 3b | Déclarations, validation, confirmation de réception, clôture, fil d'échanges et d'activité, retrait de la commission | 3a |
| 3c | Stockage des preuves | 3b |
| 3d | Score et échange de tours | 3b |
| 3e | Notifications push, centre de notifications, rappels à l'heure locale | 3b |
| 3f | Site web, FAQ, CGU, confidentialité, documents | 3b |
| 3g | Système de design et refonte visuelle de l'app et du site | peut démarrer en parallèle, après validation de la direction visuelle |

## 8. Décisions encore ouvertes

- Stockage des preuves : tranché, Supabase Storage (3c).
- Direction visuelle : tranchée le 11/12/2026, voir `mobile/branding/README.md`.
- Pays autorisés au lancement : RDC, France, Belgique ; autres pays de la diaspora à ajouter ?
- Pénalité de retard : à décider après le pilote.
