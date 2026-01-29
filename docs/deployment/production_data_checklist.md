# Checklist des Données Réelles pour le Déploiement Production - Likelemba

Ce document recense tous les éléments actuellement fictifs ou temporaires dans le code qui doivent être remplacés par des données réelles avant le lancement de la phase Beta et le déploiement en production.

## 1. Informations de Contact et Support
Ces informations seront visibles sur la vitrine web et dans l'application mobile.

| État | Élément | Valeur Actuelle (Fictive) | Valeur Réelle à Fournir |
| :---: | :--- | :--- | :--- |
| [x] | **Email de Support** | `support@likelemba.cd` | `likelemba.rdc@gmail.com` |
| [x] | **Téléphone de Contact** | `+243 812 345 678` | `+243815012462` |
| [ ] | **Lien WhatsApp** | `#` | |
| [ ] | **Lien Facebook** | `#` | |
| [ ] | **Lien Instagram** | `#` | |

## 2. Identité Numérique (Hébergement et URLs)
Ces URLs doivent être configurées une fois le serveur en ligne.

| État | Élément | Valeur Actuelle | Valeur de Production (Exemple) |
| :---: | :--- | :--- | :--- |
| [ ] | **Nom de Domaine** | `localhost` | `likelemba.cd` |
| [x] | **URL API (Backend)** | `http://192.168.1.103:3000` | `https://likelemba-7au3.onrender.com` |
| [x] | **URL Vitrine Web** | `http://localhost:3000` | `https://likelemba-7au3.onrender.com` |
| [ ] | **Lien APK (Android)** | `/downloads/likelemba-v1.apk` | URL finale de téléchargement direct |
| [ ] | **Lien Play Store** | `https://play.google.com/store/...` | URL après publication sur le store |

## 3. Configuration des Paiements (Mobile Money)
Données fournies par votre agrégateur (FlexPay ou PayDunya). **NE JAMAIS PARTAGER CES CLÉS SUR GIT.**

| État | Élément | Source | Rôle |
| :---: | :--- | :--- | :--- |
| [ ] | **Merchant ID** | Agrégateur | Identifiant unique de votre compte marchand. |
| [ ] | **API Key / Secret** | Agrégateur | Clé pour autoriser les transactions depuis le serveur. |
| [ ] | **Webhook Secret** | Agrégateur | Pour valider que les notifications viennent bien de l'agrégateur. |
| [ ] | **Mode (Test/Prod)** | Backend | Passer de `mock` à `flexpay` ou `paydunya`. |

## 4. Sécurité du Backend (.env)
Ces variables doivent être générées de manière sécurisée pour la production.

| État | Variable | Description | Action |
| :---: | :--- | :--- | :--- |
| [ ] | **JWT_SECRET** | Chaîne secrète pour les tokens de connexion. | Générer une chaîne aléatoire longue. |
| [ ] | **DB_PASSWORD** | Mot de passe de la base PostgreSQL. | Utiliser un mot de passe complexe. |
| [ ] | **SSL_CERT** | Certificat de sécurité HTTPS. | Généralement fourni par l'hébergeur (Render/Railway). |

## 5. Contenus Légaux et Institutionnels
Textes à valider pour la conformité en RDC.

| État | Document | État Actuel | Action Requise |
| :---: | :--- | :--- | :--- |
| [ ] | **Entité Légale** | Nom générique | Préciser le nom de l'entreprise/ONG officielle. |
| [ ] | **CGU** | Version Beta v1 | Valider les clauses de responsabilité. |
| [ ] | **Vidéo Tutorielle** | Placeholder | Produire et héberger une courte vidéo (YouTube/Vimeo). |
| [ ] | **Logo Final** | SVG/PNG actuels | Confirmer que les fichiers sont les versions définitives. |

## 6. Métadonnées de l'Application (Android)
Paramètres techniques pour la publication.

| État | Élément | Valeur Actuelle | Recommandation |
| :---: | :--- | :--- | :--- |
| [ ] | **Application ID** | `com.example.likelemba` | `com.likelemba.app` (doit être unique) |
| [ ] | **Version Code** | `1` | Incrémenter à chaque mise à jour. |
| [ ] | **Upload Key** | `debug.keystore` | **Créer une clé de signature de production** (Crucial). |

---
**Note :** Une fois ces informations rassemblées, nous pourrons configurer les environnements de production sans risque d'erreur.