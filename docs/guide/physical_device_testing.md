# Guide de Test sur Appareil Physique - Likelemba

Ce document explique comment tester l'application mobile Likelemba sur un vrai smartphone Android connecté à votre environnement de développement local.

## 1. Pré-requis
- Un smartphone Android.
- Un câble USB de bonne qualité.
- Le smartphone et le PC de développement doivent être connectés au **même réseau Wi-Fi**.

## 2. Configuration du Backend
Le backend doit accepter les connexions provenant du réseau local.
- L'adresse IP locale actuelle de votre PC est : `192.168.1.103`
- Vérifiez que votre pare-feu autorise les connexions entrantes sur le port `3000`.

## 3. Configuration de l'Application Mobile
Dans le fichier `mobile/lib/services/api_service.dart`, assurez-vous que `baseUrl` pointe vers l'IP de votre PC :
```dart
static const String baseUrl = 'http://192.168.1.103:3000';
```
*(C'est déjà configuré normalement).*

## 4. Lancement des tests

### Étape 1 : Lancer le Backend
```bash
cd backend
npm run start:dev
```

### Étape 2 : Connecter le téléphone
1. Activez le **Mode Développeur** sur votre téléphone Android.
2. Activez le **Débogage USB**.
3. Branchez le téléphone au PC.
4. Vérifiez la détection :
   ```bash
   flutter devices
   ```

### Étape 3 : Lancer l'application
```bash
cd mobile
flutter run
```

## 5. Points de vérification
- **Connexion** : L'application doit afficher l'écran de login sans erreur de connexion initiale.
- **Images** : Les logos (SVG/PNG) doivent s'afficher correctement.
- **Performance** : Vérifiez si les "Skipped frames" observés sur l'émulateur persistent (ils devraient diminuer).
- **Flux complet** : Testez la création d'un compte, la création d'une tontine et une simulation de paiement.

## 6. En cas de problème de connexion (Connection Timeout)
1. Vérifiez que vous pouvez accéder à `http://192.168.1.103:3000/api/docs` depuis le navigateur du téléphone.
2. Si cela ne fonctionne pas, c'est probablement le pare-feu du PC ou l'isolation du réseau Wi-Fi.
