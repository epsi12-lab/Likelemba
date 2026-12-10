# Base de données : mise en place sur Supabase

État au 10 décembre 2026. L'ancienne base Render a été supprimée ; la base
PostgreSQL est désormais hébergée chez Supabase, en attendant le choix de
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

Décision : Free pour la recette et le test en famille, avec la sauvegarde
manuelle décrite plus bas. Passage en Pro avant le lancement en RDC ou dès
qu'un groupe hors famille utilise l'app.

## 2. Créer les deux projets

1. Créer un compte sur [supabase.com](https://supabase.com) et une organisation « Likelemba ».
2. Créer le projet `likelemba-prod` :
   - région **West EU (Paris), `eu-west-3`**. Choisir une région précise et non la région générale « Europe », qui peut inclure Londres ou Zurich, hors UE. La région ne peut plus être changée ensuite ([régions Supabase](https://supabase.com/docs/guides/platform/regions)) ;
   - mot de passe de base généré aléatoirement, stocké dans un gestionnaire de mots de passe, jamais dans le dépôt.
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
| `PAYMENT_PROVIDER` | `mock` |
| `PAYMENT_WEBHOOK_SECRET` | secret aléatoire propre à l'environnement |

Avec `DATABASE_SSL_CA`, le certificat et le nom d'hôte du serveur sont
réellement vérifiés, ce qui équivaut au mode `verify-full` recommandé par
Supabase.

## 5. Premier démarrage

1. Déployer l'API avec les variables ci-dessus : les migrations s'appliquent au démarrage.
2. Vérifier `GET /health` : la réponse doit être `{"status":"ok","database":"up", ...}`.
3. Créer les comptes de test depuis l'application.

Pour appliquer les migrations depuis un poste, sans démarrer l'API :

```bash
cd backend
DATABASE_URL="..." DATABASE_SSL_CA="$(cat prod-ca.crt)" npm run migration:run
```

## 6. Sauvegardes tant que le projet est en Free

Le plan gratuit n'a pas de sauvegarde automatique. Chaque dimanche, et avant
toute migration :

```bash
pg_dump "$DATABASE_URL" --format=custom --no-owner --file="likelemba-$(date +%F).dump"
```

Conserver les fichiers sur un support chiffré, au moins les 4 derniers.
Restauration :

```bash
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" likelemba-AAAA-MM-JJ.dump
```

Une restauration doit être testée au moins une fois sur `likelemba-recette`
avant le test en famille.

## 7. Questions ouvertes

- Hébergement définitif de l'API et de la base (UE, coût, sauvegardes, supervision) : à décider avant le lancement public.
- Le service web Render qui héberge l'API est-il toujours actif ?
