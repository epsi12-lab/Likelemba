# Plan Budgétaire de Déploiement - Likelemba

Ce document présente l'estimation des coûts pour le déploiement et la mise en production de la plateforme Likelemba (Backend, Web et Mobile).

## 1. Infrastructure et Hébergement (Render)

Render est choisi pour sa simplicité et sa fiabilité pour les applications NestJS/PostgreSQL.

| Composant | Service Render | Coût / Mois | Justification |
| :--- | :--- | :--- | :--- |
| **Backend API** | Web Service (Starter) | **7.00 $** | Instance 512MB RAM. Nécessaire pour éviter le "spin-down" (mise en veille) afin de recevoir les Webhooks Mobile Money en tout temps. |
| **Base de Données** | Managed PostgreSQL | **7.00 $** | Instance Starter (1GB RAM). Inclus les sauvegardes automatiques. |
| **Vitrine Web** | Static Site | **Gratuit** | Hébergement gratuit pour les fichiers HTML/CSS/JS. |
| **Certificat SSL** | HTTPS Natif | **Inclus** | Indispensable pour la sécurisation des échanges financiers. |
| **TOTAL MENSUEL** | | **14.00 $** | **~13.00 €** |

## 2. Identité Numérique (Nom de Domaine .cd)

Le domaine `.cd` est essentiel pour l'ancrage local en République Démocratique du Congo.

| Élément | Fournisseur (Exemples) | Coût / An | Note |
| :--- | :--- | :--- | :--- |
| **Nom de domaine .cd** | Gandi, Orange RDC, Revendeurs | **~65.00 $** | Le prix varie entre 55$ et 80$ selon le registrar. |

## 3. Distribution Mobile (Stores)

| Plateforme | Type de frais | Coût | Fréquence |
| :--- | :--- | :--- | :--- |
| **Google Play Store** | Frais de développeur | **25.00 $** | Une seule fois (à vie). |
| **Apple App Store** | Apple Developer Program | **99.00 $** | Annuel (à prévoir pour la phase 2 iOS). |

## 4. Services Tiers (Coûts variables)

Ces coûts dépendent de l'utilisation réelle de l'application.

| Service | Type de frais | Estimation |
| :--- | :--- | :--- |
| **Agrégateur (FlexPay/PayDunya)** | Commission transactionnelle | **1% à 3%** | Souvent déduit du montant versé. |
| **SMS OTP (Twilio/Vonage)** | Coût par SMS (RDC) | **~0.05 $** | Pour la vérification des comptes à l'inscription. |
| **Stockage Cloud (Cloudinary)** | Images de profil | **Gratuit** | Plan gratuit suffisant pour le lancement. |

## 5. Résumé du Budget de Lancement (Année 1)

| Poste de dépense | Setup Initial | Récurrent (Annuel) |
| :--- | :--- | :--- |
| Hébergement Render | 0.00 $ | 168.00 $ |
| Domaine .cd | 0.00 $ | 65.00 $ |
| Google Play Console | 25.00 $ | 0.00 $ |
| Provision SMS (Beta) | 10.00 $ | Selon usage |
| **TOTAL ESTIMÉ** | **35.00 $** | **233.00 $** |

---
**Note :** Pour la phase de Beta fermée, il est possible de commencer sur le plan gratuit de Render pour tester, mais le passage au plan **Starter** est impératif dès l'arrivée des premiers utilisateurs réels pour garantir la stabilité des transactions.