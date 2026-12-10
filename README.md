# Likelemba 🇨🇩

**Application de gestion de tontines en République Démocratique du Congo avec intégration Mobile Money.**

Likelemba est une solution numérique de confiance permettant aux communautés congolaises d'organiser, suivre et sécuriser leurs tontines rotatives traditionnelles.

## 🎯 Vision

Digitaliser la gestion des tontines en RDC tout en renforçant la confiance et la transparence entre les membres, grâce à l'intégration des paiements Mobile Money (Orange Money, M-Pesa, Airtel Money).

## 📱 Fonctionnalités

### MVP (Version 1.0)
- ✅ **Gestion des Utilisateurs** : Inscription/Connexion par numéro de téléphone, Profil, Score de confiance.
- ✅ **Gestion des Tontines** : Création, adhésion via code, paramètres personnalisés (montant, fréquence).
- ✅ **Cycles de vie** : Automatisation des tours de table et désignation des bénéficiaires.
- ✅ **Système de Cotisation** : Suivi en temps réel des paiements et relances automatiques.
- ✅ **Sécurité Critique** : Validation de chaque action sensible par **PIN personnel** crypté.
- ✅ **Historique Immuable** : Traçabilité totale et non modifiable des flux financiers.
- ✅ **Architecture de Paiement** : Prêt pour le Mobile Money (Interface abstraite pour FlexPay/PayDunya).
- ✅ **Notifications** : Système simulé de SMS et Push pour les rappels de paiement.

### Modèle de Monétisation
- **Seuil de Gratuité** : Utilisation 100% gratuite pour les petits groupes (≤ 4 membres).
- **Commission Likelemba** : **2% de frais de service** sur le pot final pour les groupes de 5+ membres.
- **Transparence** : Les frais d'agrégateur sont calculés et affichés séparément pour protéger la marge de l'administrateur.

## 🏗️ Architecture

```
Likelemba/
├── backend/          # API NestJS + PostgreSQL
├── mobile/           # Application Flutter (Android)
├── ROADMAP.md        # Feuille de route du projet
├── SPECS.md          # Spécifications techniques
└── README.md         # Ce fichier
```

## 🛠️ Technologies

| Composant | Technologie |
|-----------|-------------|
| Backend | NestJS (Node.js) + TypeScript |
| Base de données | PostgreSQL |
| ORM | TypeORM |
| Mobile | Flutter (Dart) |
| State Management | Riverpod |
| Paiements | FlexPay / PayDunya (Mobile Money) |
| Authentification | JWT + PIN |

## 🚀 Démarrage Rapide

### Backend

```bash
cd backend
cp .env.example .env
# Configurer les variables d'environnement

# Lancer PostgreSQL avec Docker
docker-compose up -d

# Installer les dépendances
npm install

# Lancer en développement
npm run start:dev
```

### Mobile (Flutter)

```bash
cd mobile

# Installer les dépendances
flutter pub get

# Lancer l'application
flutter run
```

## 📊 État d'Avancement

Le projet a franchi toutes les étapes de développement du MVP.

| Phase | Statut | Progression | Détails |
|-------|--------|-------------|---------|
| 1. Fondations | ✅ Terminée | 100% | Spécifications, architecture et CGU. |
| 2. Backend | ✅ Terminée | 100% | Logique métier, cycles et paiements. |
| 3. Mobile | ✅ Terminée | 100% | UI/UX complète et intégration API. |
| 4. Monétisation | ✅ Terminée | 100% | Algorithme des frais et sécurité PIN. |
| 5. Déploiement | 🟢 En cours | 90% | Tests Alpha validés, prêt pour production. |

## 🧪 Tests et Validation

Le système a été validé par une suite de **tests de simulation End-to-End (E2E)** reproduisant un cycle de tontine réel :
1. **Création de 6 membres** avec authentification JWT.
2. **Initialisation d'une tontine** de 100$ par membre.
3. **Collecte des 6 cotisations** (600$ brut).
4. **Calcul automatique des frais** : 12$ de frais d'agrégateur (2$ x 6) + 2$ de commission Likelemba.
5. **Versement du pot net** : 586$ versés au bénéficiaire.
6. **Validation du PIN** obligatoire pour chaque transaction.

Pour lancer les tests :
```bash
cd backend
npm run test:e2e
```

## 📄 Documentation

Likelemba utilise une approche de "Documentation as Code" pour assurer la maintenabilité du projet.

- **Documentation API (Swagger)** : Accessible via `/api/docs` sur le serveur backend. Permet de tester les endpoints en temps réel.
- **Guide Utilisateur & Admin** : [Consulter le guide](./docs/guide/user_guide.md)
- **Conditions Générales d'Utilisation (CGU)** : [Consulter les CGU](./docs/cgu/cgu_v1.md)
- **Spécifications Techniques** : [SPECS.md](./SPECS.md)
- **Feuille de Route** : [ROADMAP.md](./ROADMAP.md)

*Note: Pour une documentation web enrichie, nous recommandons le déploiement du dossier `/docs` avec Docusaurus.*

## 🔒 Sécurité

- Authentification par numéro de téléphone + OTP
- PIN personnel pour les actions sensibles
- Transactions tracées et historisées (immuables)
- Validation des paiements uniquement côté serveur
- Données chiffrées en transit (HTTPS)

## 📜 Conditions d'Utilisation

Likelemba agit en tant que **facilitateur technologique** et non comme une institution financière. Les fonds sont détenus et transférés par des Émetteurs de Monnaie Électronique (EME) agréés par la Banque Centrale du Congo.

Vous pouvez consulter la version complète des [CGU ici](./docs/cgu/cgu_v1.md).

## 🤝 Contribution

Le mode opératoire (branches `main` / `develop`, commits, revues, versions, releases et hotfix) est décrit dans [CONTRIBUTING.md](./CONTRIBUTING.md). Les failles de sécurité se signalent en privé selon [SECURITY.md](./SECURITY.md). Les évolutions sont consignées dans [CHANGELOG.md](./CHANGELOG.md).

## 📞 Contact

Pour toute question concernant le projet Likelemba, veuillez nous contacter.

---

**Likelemba** - *La confiance au cœur de vos tontines* 🌍
