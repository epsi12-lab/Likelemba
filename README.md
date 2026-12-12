# Likelemba

**Le registre de confiance des tontines entre proches, en RDC et dans la diaspora.**

Likelemba aide une famille ou un groupe d'amis à organiser une tontine rotative : chacun verse sa cotisation au bénéficiaire du tour par ses moyens habituels, la déclare dans l'app avec une preuve, l'administrateur la valide, le bénéficiaire confirme la réception, et le tour suivant commence. L'application ne reçoit, ne détient et ne transfère jamais d'argent.

Le produit est en **phase pilote** (version 0.1.0 en préparation), testé par une équipe pilote de volontaires entre la France, la Belgique et la RDC.

## Fonctionnalités

- Compte par numéro de téléphone (RDC, France, Belgique) et code PIN à 6 chiffres, avec blocage progressif après des essais erronés.
- Tontines en euro, dollar ou franc congolais, quotidiennes, hebdomadaires ou mensuelles, à l'heure locale du groupe, avec un délai de grâce de 0 à 3 jours.
- Ordre de passage fixe ou tiré au sort ; échange de tours avec l'accord des deux membres et de l'administrateur.
- Déclaration des versements avec jusqu'à 3 preuves photo, validation, demande de précision, refus, contestation, confirmation de réception et clôture du tour.
- Ponctualité de chaque membre (part des 12 derniers versements faits à temps), visible du groupe.
- Fil d'échanges par déclaration et fil d'activité par tontine.
- Notifications push et centre de notifications ; rappels trois jours avant, la veille, le jour J et en cas de retard.
- Historique personnel exportable en PDF ; photo de profil ; suppression du compte depuis l'app.

Les règles métier détaillées sont dans [SPECS.md](./SPECS.md).

## Architecture

```
Likelemba/
├── backend/          API NestJS + PostgreSQL, et site public (backend/public)
├── mobile/           Application Flutter (Android, iOS, web)
├── docs/             Exploitation, évolution, tests
├── SPECS.md          Règles métier et architecture
├── ROADMAP.md        Plan d'étapes
└── CHANGELOG.md      Journal des modifications
```

| Composant | Technologie |
| --- | --- |
| API | NestJS 11, TypeScript, TypeORM 0.3 |
| Base de données | PostgreSQL (Supabase, région Paris) |
| Fichiers (preuves, photos) | Supabase Storage, dossiers privés |
| Notifications push | Firebase Cloud Messaging |
| Application | Flutter 3.38, Riverpod, GoRouter, Dio |
| Hébergement de l'API | Render (Francfort) |

## Démarrage

### API

```bash
cd backend
cp .env.example .env      # puis renseigner les variables
npm install
npm run migration:run
npm run start:dev
```

Sans les variables Supabase, l'API utilise un stockage en mémoire en développement et en test. Les variables de production sont décrites dans `docs/operations/`.

### Application

```bash
cd mobile
flutter pub get
flutter run --dart-define-from-file=config/firebase.json
```

`config/firebase.json` n'est pas versionné ; le modèle est `config/firebase.example.json`. Sans ce fichier, l'app fonctionne sans notifications push.

## Tests

```bash
cd backend
npm test            # tests unitaires
npm run test:e2e    # parcours complets sur une base PostgreSQL de test
```

```bash
cd mobile
flutter analyze
flutter test
```

La CI GitHub lance ces contrôles à chaque pull request, avec la vérification des migrations, `npm audit`, gitleaks et CodeQL.

## Documentation

- Site public, servi par l'API : [accueil](./backend/public/index.html), [guide](./backend/public/legal/guide.html), [FAQ](./backend/public/legal/faq.html), [CGU](./backend/public/legal/cgu.html), [confidentialité](./backend/public/legal/confidentialite.html), [suppression du compte](./backend/public/legal/suppression-compte.html).
- Exploitation : [base de données](./docs/operations/base-de-donnees.md), [stockage](./docs/operations/stockage.md), [notifications](./docs/operations/notifications.md).
- Pilote : [guide des testeurs](./docs/testing/guide-testeurs.md), [tests sur téléphone](./docs/guide/physical_device_testing.md).
- Évolution : [inventaire de l'étape 3](./docs/evolution/etape-3-inventaire.md).
- Documentation de l'API (Swagger) : `/api/docs` sur le serveur.

## Contribution et sécurité

Le mode opératoire (branches `develop` et `main`, commits, revues, versions) est décrit dans [CONTRIBUTING.md](./CONTRIBUTING.md). Les failles se signalent en privé selon [SECURITY.md](./SECURITY.md).

## Contact

likelemba.rdc@gmail.com
