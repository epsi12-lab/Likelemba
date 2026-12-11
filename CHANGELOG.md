# Journal des modifications

Toutes les modifications notables du produit sont consignées ici.

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le
projet respecte le [versionnage sémantique](https://semver.org/lang/fr/).
Catégories : Ajouté, Modifié, Obsolète, Retiré, Corrigé, Sécurité.

## [Non publié]

### Ajouté

- Devise EUR, à côté de USD et CDF.
- Numéros de téléphone internationaux au format E.164, pour les pays listés dans `SUPPORTED_PHONE_COUNTRIES` (par défaut RDC, France, Belgique). Les écritures locales (`00…`, espaces, `+` manquant) sont normalisées.
- Fuseau horaire par tontine (`timezone`, obligatoire à la création) : l'échéance de chaque tour tombe à 18 h heure locale, changements d'heure compris.
- Délai de grâce par tontine (`grace_days`, 0 à 3 jours, 3 par défaut) et dates `due_at` et `grace_until` sur chaque tour.
- Vérification du numéro de téléphone par code à l'inscription (`POST /auth/verify-phone`, `POST /auth/resend-verification`), activable par `PHONE_VERIFICATION=required`.
- Module de notifications avec interface de prestataire (`NOTIFICATION_PROVIDER`), prêt pour un envoi SMS ou WhatsApp réel.
- Indicateur `must_change_pin` à la connexion pour les comptes qui ont encore un PIN à 4 chiffres.
- Mode opératoire du dépôt (`CONTRIBUTING.md`) : branches, commits, revues, versions, releases et hotfix.
- Protection des branches `develop` et `main` par rulesets GitHub, documentée dans `CONTRIBUTING.md`.
- Politique de sécurité (`SECURITY.md`) et signalement privé des failles.
- Intégration continue GitHub Actions : lint, compilation, tests unitaires et de bout en bout sur PostgreSQL, migrations sur base vierge, audit des dépendances, détection de secrets.
- Analyse CodeQL et mises à jour Dependabot vers `develop`.
- Modèles de pull request et de tickets.
- Point de santé `GET /health` (API et base de données) pour l'hébergeur et la supervision.
- Configuration TLS vérifiée de la base (`DATABASE_SSL_CA`) et procédure Supabase (`docs/operations/base-de-donnees.md`).

### Modifié

- **Rupture** : la création d'une tontine exige `timezone` ; le montant accepte au plus 2 décimales et 10 000 000 au maximum.
- Les montants sont stockés en unités mineures entières (`contribution_minor`, centimes) ; l'API continue d'exposer `amount_per_member` sous forme de chaîne.
- Fuseau et délai de grâce sont figés une fois la tontine démarrée.
- CI : version de Flutter figée (3.38.9) et job mobile désormais bloquant.
- **Rupture** : un nouveau PIN (inscription, changement, réinitialisation) doit contenir exactement 6 chiffres, sans chiffres identiques ni suite. Les PIN à 4 chiffres existants restent acceptés à la connexion.
- **Rupture** : `PATCH /users/update-pin` renvoie un nouveau jeton ; les autres sessions sont déconnectées.
- **Rupture** : une tontine ne se rejoint plus que par son code d'invitation, et seulement avant son démarrage.
- **Rupture** : les requêtes contenant des champs inconnus sont refusées (400) sur toutes les routes ; les corps de requête sont validés par des DTO.
- Les tests de bout en bout utilisent exactement la configuration de production (`configureApp`).
- Configuration de base de données unique pour l'application et le CLI de migration.
- Durée de vie des jetons lue depuis `JWT_EXPIRATION` (7 jours par défaut, comme avant).
- Node.js 22 requis ; suppression du correctif de compatibilité Node 18.
- `@nestjs/cli` déplacé en dépendance de développement.
- Versions alignées sur `0.1.0` (API et application).

### Retiré

- Variables `COMMISSION_RATE` et `FREE_MEMBER_THRESHOLD` du modèle `.env.example` : elles n'étaient lues nulle part (constat C13 de l'audit).

### Corrigé

- Application mobile : 30 remarques de `flutter analyze` corrigées (résultats ignorés, contexte utilisé après un appel asynchrone, API dépréciées) ; test par défaut cassé remplacé par 17 tests unitaires.
- Limitation de débit par client derrière le proxy de l'hébergeur (`TRUST_PROXY`).
- Erreurs de lint bloquantes ; formatage Prettier appliqué au back-end.
- Test de bout en bout par défaut qui visait une route inexistante.

### Sécurité

- Le code de réinitialisation n'est plus écrit dans les journaux ; les numéros y sont masqués (constat C3).
- Blocage progressif après des échecs de PIN : 15 min, 1 h, puis 24 h ; le compteur ne repart plus à zéro au déblocage (C4).
- Codes à usage unique limités à 5 essais et 60 s minimum entre deux envois au même numéro (C4).
- Révocation des jetons au changement ou à la réinitialisation du PIN (`token_version`, C11).
- Même message et même temps de réponse pour un numéro inconnu et un PIN faux (anti-énumération).
- Les colonnes internes de sécurité (tentatives, blocage, codes, version de jeton) ne sont plus renvoyées par l'API (C15 en partie).
- Tirage au sort des bénéficiaires et codes d'invitation générés avec un aléa cryptographique (`crypto.randomInt`) au lieu de `Math.random` (alerte CodeQL).
- Dépendances mises à jour : de 34 vulnérabilités en production (dont 2 critiques) à 3 de gravité moyenne.
- `backend_logs.txt` et `.idea/` retirés du suivi Git.
