# Base de données : mise en place sur Supabase

État au 10 décembre 2026. L'ancienne base Render a été supprimée ; la base
PostgreSQL de production est désormais hébergée chez Supabase (projet
`likelemba-prod`, Paris), l'API restant sur Render, en attendant le choix de
l'hébergement définitif.

Likelemba n'utilise que le PostgreSQL de Supabase (ni Supabase Auth, ni son
API REST, ni son stockage). Changer d'hébergeur revient donc à exporter la
base avec `pg_dump`, la restaurer ailleurs et changer `DATABASE_URL`.

## 1. Ce qu'offre chaque formule

Source : [tarifs Supabase](https://supabase.com/pricing), consultés le 10/12/2026.

| | Free | Pro |
| --- | --- | --- |
| Prix | 0 | à partir de 25 $ / mois |
| Taille de base | 500 Mo par projet | plus large |
| Projets actifs | 2 | 1 inclus, puis à partir de 10 $ / mois |
| Mise en pause | après une semaine d'inactivité | jamais |
| Sauvegardes automatiques | aucune | quotidiennes, conservées 7 jours |

Décision : Free pour la recette et le pilote, avec la sauvegarde manuelle
décrite plus bas. Passage en Pro avant l'ouverture au public ou le lancement
en RDC.

## 2. Créer les deux projets

1. Créer un compte sur [supabase.com](https://supabase.com) et une organisation « Likelemba ».
2. Créer le projet `likelemba-prod` :
   - région **West EU (Paris), `eu-west-3`**. Choisir une région précise et non la région générale « Europe », qui peut inclure Londres ou Zurich, hors UE. La région ne peut plus être changée ensuite ([régions Supabase](https://supabase.com/docs/guides/platform/regions)) ;
   - mot de passe de base généré aléatoirement, stocké dans un gestionnaire de mots de passe, jamais dans le dépôt.
   - section Data access : décocher « Enable Data API » et « Grant API access to new tables automatically », cocher « Enable RLS on new tables automatically ». L'API Likelemba se connecte directement à PostgreSQL ; laisser la Data API active exposerait les tables (dont `users`) par une seconde porte d'entrée.
3. Créer de la même façon `likelemba-recette`.
4. Dans Database Settings, section SSL Configuration, activer « Enforce SSL on incoming connections » et télécharger le certificat CA ([documentation](https://supabase.com/docs/guides/platform/ssl-enforcement)).

## 3. Chaîne de connexion à utiliser

L'API est un serveur Node qui tourne en continu. La connexion directe de
Supabase passe par IPv6 par défaut ; on utilise donc le **pooler partagé en
mode session, port 5432**, accessible en IPv4 et compatible avec les requêtes
préparées de TypeORM ([modes de connexion](https://supabase.com/docs/guides/database/connecting-to-postgres)).

Copier la chaîne depuis le bouton **Connect** du projet, onglet « Session pooler ». Elle a la forme :

```
postgresql://postgres.<PROJECT-REF>:<MOT_DE_PASSE>@<HÔTE-DU-POOLER>:5432/postgres
```

Ne pas ajouter `sslmode` dans l'URL : le TLS est réglé par `DATABASE_SSL_CA`.

Remplacer `[YOUR-PASSWORD]`, crochets compris, par le mot de passe. Celui-ci
doit être composé uniquement de lettres et de chiffres : un caractère comme
`/`, `@`, `#`, `?` ou `%` casse l'URL et l'API s'arrête au démarrage avec
`TypeError: Invalid URL` (incident du 10/12/2026). À défaut, encoder ces
caractères (`/` devient `%2F`, `@` devient `%40`, `#` devient `%23`,
`?` devient `%3F`, `%` devient `%25`).

Pour vérifier une URI sans l'envoyer nulle part : dans un onglet vide du
navigateur, console (F12), `new URL("<l'URI>")` doit renvoyer un objet et non
une erreur.

| Erreur au démarrage | Cause |
| --- | --- |
| `TypeError: Invalid URL` | URI mal formée (crochets, caractère spécial, espace, guillemets) |
| `getaddrinfo ENOTFOUND` | Nom de serveur inexistant (ex. ancienne base Render supprimée) |
| `ETIMEDOUT` / `ECONNREFUSED` | Serveur injoignable (ex. connexion directe IPv6 depuis un hébergeur IPv4) |
| `password authentication failed` | Mot de passe incorrect |

## 4. Variables d'environnement de l'API

À définir dans l'hébergeur de l'API (jamais dans le dépôt) :

| Variable | Valeur |
| --- | --- |
| `NODE_ENV` | `production` (applique les migrations au démarrage, désactive `synchronize`) |
| `DATABASE_URL` | la chaîne du pooler en mode session |
| `DATABASE_SSL_CA` | le contenu du certificat téléchargé (sauts de ligne remplacés par `\n` si l'hébergeur n'accepte qu'une ligne) |
| `TRUST_PROXY` | `1` derrière Render ou tout hébergeur avec un proxy en façade |
| `JWT_SECRET` | secret aléatoire propre à l'environnement |
| `JWT_EXPIRATION` | `7d` pour l'instant |
| `PHONE_VERIFICATION` | `disabled` tant qu'aucun prestataire SMS ou WhatsApp n'est branché, puis `required` |
| `NOTIFICATION_PROVIDER` | `mock` |
| `PAYMENT_PROVIDER` | `mock` |
| `PAYMENT_WEBHOOK_SECRET` | secret aléatoire propre à l'environnement |

Avec `DATABASE_SSL_CA`, le certificat et le nom d'hôte du serveur sont
réellement vérifiés, ce qui équivaut au mode `verify-full` recommandé par
Supabase. Cette variable est obligatoire en production : sans elle, l'API
refuse de démarrer, au lieu d'ouvrir une connexion chiffrée sans vérification.

## 5. Premier démarrage

1. Déployer l'API avec les variables ci-dessus : les migrations s'appliquent au démarrage.
   Commandes du service Render :
   - Build Command : `cd backend && npm ci --include=dev && npm run build`. Avec
     `NODE_ENV=production`, npm n'installe pas les dépendances de développement,
     dont l'outil de compilation `nest` ; sans `--include=dev`, le build échoue
     sur `nest: not found` (incident du 11/12/2026, Render garde alors l'ancienne
     version en ligne) ;
   - Start Command : `cd backend && npm run start:prod`.
2. Vérifier `GET /health` : la réponse doit être `{"status":"ok","database":"up", ...}`.
   Les migrations ne s'affichent pas dans les journaux (pas de journal SQL en
   production) : les vérifier dans le SQL Editor avec
   `select name from migrations order by timestamp;`, la dernière ligne devant
   être la migration la plus récente du dépôt.
3. Créer les comptes de test depuis l'application.

Pour appliquer les migrations depuis un poste, sans démarrer l'API :

```bash
cd backend
DATABASE_URL="..." DATABASE_SSL_CA="$(cat prod-ca.crt)" npm run migration:run
```

## 6. Sauvegardes tant que le projet est en Free

Le plan gratuit n'a pas de sauvegarde automatique. Chaque dimanche, et avant
toute migration (donc avant chaque mise en production), depuis le terminal
d'un poste et non depuis le SQL Editor de Supabase.

`pg_dump` doit être de la même version majeure que le serveur, ou plus
récente, sinon il s'arrête sur « server version mismatch ». Vérifier la
version dans le SQL Editor (`show server_version;`), puis installer le client
correspondant depuis le dépôt officiel PostgreSQL (Ubuntu 24.04 fournit la
version 16) :

```bash
sudo apt install -y postgresql-common
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh
sudo apt install -y postgresql-client-17
```

Charger la connexion sans que le mot de passe apparaisse à l'écran ni dans
l'historique, puis sauvegarder :

```bash
read -rs DB_PASS   # coller le mot de passe de la base, puis Entrée
export DATABASE_URL="postgresql://postgres.<PROJECT-REF>:${DB_PASS}@<HÔTE-DU-POOLER>:5432/postgres"
/usr/lib/postgresql/17/bin/psql "$DATABASE_URL" -c "select 1"
/usr/lib/postgresql/17/bin/pg_dump "$DATABASE_URL" --format=custom --no-owner --file="likelemba-$(date +%F).dump"
/usr/lib/postgresql/17/bin/pg_restore --list likelemba-*.dump | grep "TABLE DATA public"
unset DATABASE_URL DB_PASS
```

La liste doit contenir les tables de l'application (`users`, `tontines`,
`memberships`, `cycles`, `migrations`…). Le fichier contient aussi les
schémas internes de Supabase (`auth`, `storage`, `realtime`, `vault`) : c'est
normal. Il contient des numéros de téléphone : le conserver sur un support
chiffré, au moins les 4 derniers.

Restauration, limitée aux tables de l'application pour ne pas toucher aux
schémas gérés par Supabase :

```bash
/usr/lib/postgresql/17/bin/pg_restore --clean --if-exists --no-owner --schema=public --dbname="$DATABASE_URL" likelemba-AAAA-MM-JJ.dump
```

Les fichiers du stockage (preuves, photos) ne sont pas dans ce fichier : ils
restent dans Supabase Storage, que cette sauvegarde ne couvre pas.

Une restauration doit être testée au moins une fois sur `likelemba-recette`
avant le lancement de l'équipe pilote.

## 7. Questions ouvertes

- Hébergement définitif de l'API et de la base (UE, coût, sauvegardes, supervision) : à décider avant le lancement public.
- Ajouter `TRUST_PROXY=1` sur Render dès que la version 0.1.0 est en production.
