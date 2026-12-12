# Feuille de route de Likelemba

Version du 11 décembre 2026. Les règles métier sont dans [SPECS.md](./SPECS.md), le détail des changements de l'étape 3 dans [docs/evolution/etape-3-inventaire.md](./docs/evolution/etape-3-inventaire.md). Les versions publiées sont consignées dans [CHANGELOG.md](./CHANGELOG.md).

## Étapes 1 et 2 : premier MVP (terminées)

Comptes par téléphone et PIN, tontines, cycles, historique, export PDF, site vitrine, portail web Flutter. Ce MVP reposait sur un paiement intégré par agrégateur Mobile Money et une commission de 2 %, abandonnés à l'étape 3.

## Étape 3 : modèle déclaratif et international

| Lot | Contenu | État |
| --- | --- | --- |
| 3a | Euro, montants en centimes, numéros internationaux, fuseau horaire, délai de grâce | Fait (#15) |
| 3b | Déclarations, validation, contestation, réception, clôture, fils d'échanges et d'activité, retrait de la commission | Fait (#16) |
| 3c | Preuves et photos de profil dans Supabase Storage | Fait (#17) |
| 3d | Ponctualité et échanges de tours | Fait (#18) |
| 3e | Centre de notifications, rappels à l'heure locale, push Firebase | Fait (#19 à #22) |
| 3f | Site public, FAQ, CGU, politique de confidentialité, suppression du compte, page « Mon profil », documents | Fait (#25, #26) |
| 3g | Système de design : palette, typographie, mode clair et sombre, logo, écran d'ouverture, refonte visuelle de l'app et du site | Fait (#27, #28) |
| 3h | Finitions : accueil, détail d'une tontine, tableau du tour et autres écrans ; squelettes, états vides ; audit de cohérence avec l'API | Fait (#29) |
| 3i | Adhésion validée par l'administrateur, relevé PDF complet, déclaration et création refaites, transmission du rôle d'administrateur | Fait (#30 à #32) |

## Version 0.1.0 et pilote

- Publier la version 0.1.0 (branche de release vers `main`, tag) après sauvegarde de la base ; compléter les variables de Render (`TRUST_PROXY`, `PHONE_VERIFICATION`, `NOTIFICATION_PROVIDER`).
- Tester de bout en bout sur téléphone : photo de profil, preuves, notifications push, suppression du compte.
- Pilote avec une équipe de testeurs volontaires entre la France, la Belgique et la RDC, avec le [guide des testeurs](./docs/testing/guide-testeurs.md).
- Faire relire les CGU et la politique de confidentialité par un juriste avant l'ouverture au public ; les mettre à jour si une société reprend l'édition de l'app.

## Publication sur les stores

- Apple Developer (compte individuel) : clé APNs, capacités Xcode, TestFlight.
- Google Play Console (compte personnel) : test fermé d'au moins 12 testeurs pendant 14 jours avant la production (prévoir une quinzaine).
- Clé de signature Android, mise à jour Gradle et AGP.
- Formulaires de données (Data safety, App Privacy) alignés sur la politique de confidentialité ; lien de suppression du compte : `/legal/suppression-compte.html`.

## Étape 4 : historique infalsifiable

- Remplacer les suppressions physiques (tontines, tours) par des statuts.
- Journal d'activité chaîné, pour prouver qu'aucun événement n'a été modifié.
- Pénalité de retard et effet d'une fausse preuve confirmée sur la ponctualité, selon les retours du pilote.

## Plus tard

- Vérification du numéro par SMS ou WhatsApp (`PHONE_VERIFICATION=required`) et réinitialisation du PIN par code.
- Liens d'invitation qui ouvrent directement l'app (App Links et Universal Links).
- Abonnement des organisateurs, prix fixés d'après le pilote.
- Projet Supabase de recette et sauvegardes hebdomadaires de la base.
- Passage à TypeORM 1.x et Nest CLI 12, dans une PR dédiée.
- Autres pays de la diaspora.
