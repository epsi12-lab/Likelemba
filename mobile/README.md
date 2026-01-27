# Likelemba Mobile (Flutter)

Application mobile de gestion de tontines en RDC avec intégration Mobile Money.

## Prérequis

- Flutter SDK >= 3.0.0
- Dart >= 3.0.0
- Android Studio / VS Code avec extensions Flutter

## Installation

1. **Installer Flutter** (si non installé) :
   ```bash
   sudo snap install flutter
   ```

2. **Vérifier l'installation** :
   ```bash
   flutter doctor
   ```

3. **Installer les dépendances** :
   ```bash
   cd mobile
   flutter pub get
   ```

4. **Lancer l'application** :
   ```bash
   flutter run
   ```

## Structure du Projet

```
lib/
├── main.dart                 # Point d'entrée
├── app.dart                  # Configuration de l'app
├── screens/                  # Écrans de l'application
│   ├── auth/                 # Authentification
│   │   ├── login_screen.dart
│   │   ├── register_screen.dart
│   │   └── otp_screen.dart
│   ├── home/                 # Accueil
│   │   └── home_screen.dart
│   ├── tontine/              # Gestion des tontines
│   │   ├── tontine_list_screen.dart
│   │   ├── tontine_detail_screen.dart
│   │   └── create_tontine_screen.dart
│   └── profile/              # Profil utilisateur
│       └── profile_screen.dart
├── services/                 # Services (API, etc.)
│   └── api_service.dart
├── models/                   # Modèles de données
├── providers/                # Providers Riverpod
├── widgets/                  # Widgets réutilisables
└── utils/                    # Utilitaires
    ├── theme.dart            # Thème de l'app
    └── router.dart           # Configuration des routes
```

## Technologies Utilisées

- **State Management** : Riverpod
- **Navigation** : GoRouter
- **HTTP Client** : Dio
- **Stockage Sécurisé** : flutter_secure_storage
- **UI** : Material 3

## Configuration de l'API

Modifier l'URL de l'API dans `lib/services/api_service.dart` :

```dart
class ApiConfig {
  static const String baseUrl = 'http://votre-api.com';
}
```

## Build

### Android (APK)
```bash
flutter build apk --release
```

### Android (App Bundle)
```bash
flutter build appbundle --release
```

## Fonctionnalités

- ✅ Authentification (Login, Register, OTP)
- ✅ Tableau de bord avec statistiques
- ✅ Gestion des tontines (CRUD)
- ✅ Visualisation des cycles et membres
- ✅ Profil utilisateur avec score de confiance
- ⏳ Paiements Mobile Money
- ⏳ Notifications Push/SMS
