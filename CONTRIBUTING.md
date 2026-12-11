# Mode opératoire du dépôt Likelemba

Ce document décrit comment le code avance de l'idée à la production : branches,
commits, revues, versions, publications et correctifs urgents. Il s'applique à
tous, fondateur compris. Une règle qui gêne se change par une pull request sur
ce fichier, jamais en la contournant.

## 1. Branches

| Branche | Rôle | Part de | Fusionnée dans | Protégée |
| --- | --- | --- | --- | --- |
| `main` | Code en production. Chaque commit est une version taguée `vX.Y.Z`. | | | Oui |
| `develop` | Intégration de la prochaine version. Déployée sur l'environnement de recette. | `main` | `main` via une release | Oui |
| `feature/<sujet>` | Nouvelle fonctionnalité | `develop` | `develop` | Non |
| `fix/<sujet>` | Correction non urgente | `develop` | `develop` | Non |
| `chore/<sujet>`, `docs/<sujet>` | Outillage, CI, documentation | `develop` | `develop` | Non |
| `release/X.Y.Z` | Préparation d'une version : numéro, CHANGELOG, derniers correctifs | `develop` | `main` puis `develop` | Non |
| `hotfix/X.Y.Z` | Correction urgente de la production | `main` | `main` puis `develop` | Non |

Ce modèle reprend celui de Vincent Driessen (« git-flow »). Son auteur le
réserve aux logiciels publiés en versions explicites ; c'est notre cas, car
l'application mobile passe par des versions numérotées sur les stores.

Règles :

1. Personne ne pousse directement sur `main` ou `develop` : tout passe par une pull request.
2. Une branche de travail vit quelques jours, pas des semaines. Un gros sujet se découpe.
3. Une branche est supprimée après sa fusion.

## 2. Commits

Les messages suivent [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/) :

```
type(portée): description à l'impératif

Corps facultatif : le pourquoi, pas le comment.

Refs: #12
```

| Type | Usage | Effet sur la version |
| --- | --- | --- |
| `feat` | Nouvelle fonctionnalité | MINEUR |
| `fix` | Correction de bug | CORRECTIF |
| `feat!` / `fix!` ou pied `BREAKING CHANGE:` | Rupture de compatibilité (API, données) | MAJEUR |
| `docs`, `test`, `refactor`, `chore`, `ci`, `perf` | Le reste | Aucun |

Portées usuelles : `auth`, `tontines`, `cycles`, `payments`, `users`, `mobile`, `ci`, `db`.

## 3. Pull requests et revue

1. Ouvrir la PR vers `develop` (vers `main` seulement pour une release ou un hotfix).
2. Remplir le modèle de PR, lier le ticket.
3. Attendre une CI verte. Aucune exception, même pour une ligne.
4. Revue : tant que l'équipe compte une seule personne, la relecture est faite par Claude dans la PR, puis validée par le fondateur (voir section 9 pour le réglage GitHub). Dès qu'une deuxième personne rejoint le projet, une approbation devient obligatoire.
5. Fusion vers `develop` en « Squash and merge » : un commit conventionnel par PR, avec le titre de la PR.
6. Fusion d'une release ou d'un hotfix vers `main` en « Create a merge commit », pour garder l'historique.

La CI (`.github/workflows/ci.yml`) vérifie : lint, compilation, tests unitaires
avec couverture, migrations sur base vierge, tests de bout en bout sur
PostgreSQL, audit des dépendances, détection de secrets. CodeQL analyse la
sécurité du code. Le job mobile (`flutter analyze`, `flutter test`) est
bloquant ; il utilise la version de Flutter figée dans `ci.yml` (3.38.9), qui
doit rester celle des postes de développement. Monter de version (Flutter,
Gradle, plugin Android) se fait dans une PR dédiée.

## 4. Versions

Le produit suit [SemVer](https://semver.org/lang/fr/) avec un seul numéro
`MAJEUR.MINEUR.CORRECTIF`, partagé par l'API et l'application :

- `backend/package.json` : `"version": "X.Y.Z"` ;
- `mobile/pubspec.yaml` : `version: X.Y.Z+N`, où `N` est le numéro de build, incrémenté à chaque build envoyé aux testeurs ou aux stores, et jamais réutilisé.

Tant que le produit est en `0.y.z`, l'API peut encore changer. La `1.0.0`
marquera le lancement public.

## 5. Publier une version (release)

Exemple pour la version `0.2.0` :

```bash
git switch develop && git pull
git switch -c release/0.2.0
# 1. Mettre à jour les numéros de version (backend/package.json, mobile/pubspec.yaml)
# 2. Dans CHANGELOG.md, déplacer « Non publié » vers « [0.2.0] - AAAA-MM-JJ »
git commit -am "chore(release): 0.2.0"
git push -u origin release/0.2.0
# 3. PR release/0.2.0 -> main, CI verte, fusion par merge commit
git switch main && git pull
git tag -a v0.2.0 -m "Likelemba 0.2.0"
git push origin v0.2.0
gh release create v0.2.0 --title "Likelemba 0.2.0" --notes-file <(sed -n '/## \[0.2.0\]/,/## \[/p' CHANGELOG.md | sed '$d')
# 4. Reporter main dans develop
git switch develop && git merge --no-ff main && git push
```

Seuls des correctifs entrent dans une branche `release/*`, jamais de nouvelle fonctionnalité.

## 6. Corriger la production en urgence (hotfix)

Pour un incident SEV 1 ou SEV 2 (voir le document de fondations, section « Remonter les problèmes ») :

```bash
git switch main && git pull
git switch -c hotfix/0.2.1
# Correctif + test qui reproduit le bug, version passée à 0.2.1, CHANGELOG mis à jour
git commit -am "fix(payments): ..."
git push -u origin hotfix/0.2.1
# PR hotfix/0.2.1 -> main, CI verte, fusion, tag v0.2.1, GitHub Release
# Puis reporter dans develop (ou dans la release en cours s'il y en a une)
git switch develop && git merge --no-ff main && git push
```

Un post-mortem suit tout hotfix lié à un incident visible des utilisateurs.

## 7. Environnements

| Environnement | Branche | Base de données | Usage |
| --- | --- | --- | --- |
| Local | n'importe laquelle | PostgreSQL via `backend/docker-compose.yml` | Développement |
| CI | PR, `develop`, `main` | PostgreSQL éphémère de GitHub Actions | Tests automatiques |
| Recette | `develop` | Projet Supabase `likelemba-recette` | Essais avant publication |
| Production | `main` (tag) | Projet Supabase `likelemba-prod` | Test en famille, puis utilisateurs |

Procédure de mise en place de la base : [docs/operations/base-de-donnees.md](docs/operations/base-de-donnees.md).

## 8. Règles qui ne se discutent pas

1. Aucun secret dans le dépôt : `.env` reste local, les secrets vivent dans l'hébergeur et dans les secrets GitHub.
2. Aucune donnée personnelle réelle dans les tests, les logs, les captures ou les tickets.
3. Tout changement d'entité TypeORM s'accompagne d'une migration (`npm run migration:generate`), testée sur une base vierge.
4. Aucun événement financier ne s'efface : on corrige par un nouvel enregistrement.
5. Toute décision coûteuse à défaire fait l'objet d'un ADR dans `docs/adr/`.

## 9. Configurer GitHub (une fois, par l'administrateur du dépôt)

Réglages appliqués le 10 décembre 2026 sous forme de rulesets
(Settings, Rules, Rulesets, New branch ruleset), un pour `develop` et un pour `main` :

| Règle | `develop` | `main` |
| --- | --- | --- |
| Enforcement status | Active | Active |
| Bypass list | vide | vide |
| Restrict deletions | oui | oui |
| Require a pull request before merging | oui, 0 approbation | oui, 0 approbation |
| Dismiss stale pull request approvals when new commits are pushed | oui | oui |
| Résolution obligatoire des conversations | oui | oui |
| Allowed merge methods | Squash | Merge |
| Require status checks to pass before merging | oui, branche à jour exigée | oui, branche à jour exigée |
| Vérifications exigées | `Back-end (lint, build, tests, audit)`, `Détection de secrets`, `Analyse JavaScript / TypeScript` | idem |
| Block force pushes | oui | oui |

Pourquoi 0 approbation : GitHub interdit à l'auteur d'une pull request de
l'approuver lui-même. Tant que le fondateur est seul, exiger une approbation
bloquerait toute fusion. La relecture reste obligatoire dans les faits
(relecture par Claude, validation par le fondateur), et le nombre passera à 1
dès qu'une deuxième personne rejoindra le projet.

Le job mobile est vert depuis le 11/12/2026 : ajouter `Mobile (analyse, tests)`
aux vérifications exigées des deux rulesets.

Autres réglages :

- Settings, General : branche par défaut `develop` ; seuls « Allow squash merging » et « Allow merge commits » sont autorisés ; « Automatically delete head branches » activé.
- Settings, Advanced Security : Dependabot alerts, Secret Protection (avec push protection si proposée) et Private vulnerability reporting activés.

Vérification : un `git push` direct sur `develop` ou `main` doit être refusé par GitHub.
