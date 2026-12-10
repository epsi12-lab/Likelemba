# Journal des modifications

Toutes les modifications notables du produit sont consignées ici.

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le
projet respecte le [versionnage sémantique](https://semver.org/lang/fr/).
Catégories : Ajouté, Modifié, Obsolète, Retiré, Corrigé, Sécurité.

## [Non publié]

### Ajouté

- Mode opératoire du dépôt (`CONTRIBUTING.md`) : branches, commits, revues, versions, releases et hotfix.
- Protection des branches `develop` et `main` par rulesets GitHub, documentée dans `CONTRIBUTING.md`.
- Politique de sécurité (`SECURITY.md`) et signalement privé des failles.
- Intégration continue GitHub Actions : lint, compilation, tests unitaires et de bout en bout sur PostgreSQL, migrations sur base vierge, audit des dépendances, détection de secrets.
- Analyse CodeQL et mises à jour Dependabot vers `develop`.
- Modèles de pull request et de tickets.
- Point de santé `GET /health` (API et base de données) pour l'hébergeur et la supervision.
- Configuration TLS vérifiée de la base (`DATABASE_SSL_CA`) et procédure Supabase (`docs/operations/base-de-donnees.md`).

### Modifié

- Configuration de base de données unique pour l'application et le CLI de migration.
- Durée de vie des jetons lue depuis `JWT_EXPIRATION` (7 jours par défaut, comme avant).
- Node.js 22 requis ; suppression du correctif de compatibilité Node 18.
- `@nestjs/cli` déplacé en dépendance de développement.
- Versions alignées sur `0.1.0` (API et application).

### Retiré

- Variables `COMMISSION_RATE` et `FREE_MEMBER_THRESHOLD` du modèle `.env.example` : elles n'étaient lues nulle part (constat C13 de l'audit).

### Corrigé

- Limitation de débit par client derrière le proxy de l'hébergeur (`TRUST_PROXY`).
- Erreurs de lint bloquantes ; formatage Prettier appliqué au back-end.
- Test de bout en bout par défaut qui visait une route inexistante.

### Sécurité

- Tirage au sort des bénéficiaires et codes d'invitation générés avec un aléa cryptographique (`crypto.randomInt`) au lieu de `Math.random` (alerte CodeQL).
- Dépendances mises à jour : de 34 vulnérabilités en production (dont 2 critiques) à 3 de gravité moyenne.
- `backend_logs.txt` et `.idea/` retirés du suivi Git.
