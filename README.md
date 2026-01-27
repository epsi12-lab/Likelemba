# Likelemba 🇨🇩

**Application de gestion de tontines en République Démocratique du Congo avec intégration Mobile Money.**

Likelemba est une solution numérique de confiance permettant aux communautés congolaises d'organiser, suivre et sécuriser leurs tontines rotatives traditionnelles.

## 🎯 Vision

Digitaliser la gestion des tontines en RDC tout en renforçant la confiance et la transparence entre les membres, grâce à l'intégration des paiements Mobile Money (Orange Money, M-Pesa, Airtel Money).

## 📱 Fonctionnalités

### MVP (Version 1.0)
- ✅ Création et gestion de tontines rotatives
- ✅ Gestion des membres par numéro de téléphone
- ✅ Suivi des cotisations et des tours de redistribution
- ✅ Score de confiance pour chaque membre
- ✅ Historique transparent et non modifiable
- ⏳ Paiement des cotisations via Mobile Money
- ⏳ Notifications SMS (rappels, confirmations)

### Modèle de Monétisation
- **Gratuit** pour les groupes de 5 membres ou moins
- **2% de commission** sur les redistributions pour les groupes de 6+ membres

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

| Phase | Statut | Progression |
|-------|--------|-------------|
| 1. Fondations | ✅ Terminée | 100% |
| 2. Backend | ✅ Terminée | 100% |
| 3. Mobile | 🟢 En cours | 90% |
| 4. Monétisation | ⚪ À faire | 0% |
| 5. Déploiement | ⚪ À faire | 0% |

## 📄 Documentation

- [ROADMAP.md](./ROADMAP.md) - Feuille de route détaillée
- [SPECS.md](./SPECS.md) - Spécifications techniques et métier
- [backend/README.md](./backend/README.md) - Documentation du backend
- [mobile/README.md](./mobile/README.md) - Documentation de l'app mobile

## 🔒 Sécurité

- Authentification par numéro de téléphone + OTP
- PIN personnel pour les actions sensibles
- Transactions tracées et historisées (immuables)
- Validation des paiements uniquement côté serveur
- Données chiffrées en transit (HTTPS)

## 📜 Conditions d'Utilisation

Likelemba agit en tant que **facilitateur technologique** et non comme une institution financière. Les fonds sont détenus et transférés par des Émetteurs de Monnaie Électronique (EME) agréés par la Banque Centrale du Congo.

## 🤝 Contribution

Ce projet est actuellement en développement actif. Les contributions seront ouvertes après le lancement du MVP.

## 📞 Contact

Pour toute question concernant le projet Likelemba, veuillez nous contacter.

---

**Likelemba** - *La confiance au cœur de vos tontines* 🌍
