# Contribuer

## Branches et PR

- `develop` est la branche par défaut, `main` la production. Toute modification passe par une PR vers `develop`, fusionnée en squash.
- Une PR à la fois : on attend la fusion avant d'ouvrir la suivante.
- Mise en production : PR `develop` → `main`, fusionnée avec **« Create a merge commit »**.
- La CI vérifie l'API (lint, build, tests unitaires et e2e, audit), l'application (analyse, tests), les secrets (gitleaks) et la sécurité du code (CodeQL).

## Tests de l'API en local

```bash
cd backend
# PostgreSQL local, base likelemba_test avec l'extension uuid-ossp
export NODE_ENV=test DB_HOST=localhost DB_PORT=5432 DB_USERNAME=likelemba \
       DB_PASSWORD=likelemba DB_NAME=likelemba_test JWT_SECRET=secret-de-test
npx typeorm-ts-node-commonjs -d src/data-source.ts migration:run
npx jest --config ./test/jest-e2e.json --runInBand --forceExit
npx jest
```

Recréer la base avant de relancer les tests e2e. Chaque suite e2e utilise sa **propre plage de numéros fictifs** (`+336NN…`) : en partager une provoque des échecs selon l'ordre d'exécution.

Vérifier qu'une migration correspond aux entités :

```bash
npx typeorm-ts-node-commonjs -d src/data-source.ts migration:generate src/migrations/X --dryrun
```

## Conventions

- Textes de l'application et messages d'erreur en français.
- Jamais de données personnelles réelles dans les tests ou les journaux : noms et numéros fictifs.
- Jamais de secret dans le dépôt (`.env`, `config/firebase.json`, clés).
- Toute évolution notable est consignée dans `CHANGELOG.md`.
