# Likelemba API

API NestJS de Likelemba : authentification, tontines, cycles et paiements.

## Démarrer en local

Prérequis : Node.js 22 (voir `.nvmrc` à la racine) et Docker.

```bash
cp .env.example .env        # puis adapter les valeurs
docker compose up -d        # PostgreSQL local
npm ci
npm run start:dev           # http://localhost:3000
```

Documentation interactive de l'API : `http://localhost:3000/api/docs`.
État de santé : `http://localhost:3000/health`.

## Commandes utiles

| Commande | Rôle |
| --- | --- |
| `npm run lint` | Lint et correction automatique |
| `npm test` | Tests unitaires |
| `npm run test:cov` | Tests unitaires avec couverture |
| `npm run test:e2e` | Tests de bout en bout (base PostgreSQL requise) |
| `npm run migration:generate -- src/migrations/NomDeLaMigration` | Générer une migration après un changement d'entité |
| `npm run migration:run` | Appliquer les migrations |

## Pour aller plus loin

- Mode opératoire (branches, versions, releases) : [CONTRIBUTING.md](../CONTRIBUTING.md)
- Base de données de production : [docs/operations/base-de-donnees.md](../docs/operations/base-de-donnees.md)
- Sécurité : [SECURITY.md](../SECURITY.md)
