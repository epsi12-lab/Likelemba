# Stockage des fichiers (Supabase Storage)

Les preuves de versement et les photos de profil sont rangées dans Supabase Storage, dans le même projet que la base (`likelemba-prod`, région Paris). Ce document décrit la configuration attendue et la façon de la vérifier ou de la reconstruire.

## Principe

L'application mobile n'écrit jamais directement dans Supabase. Elle envoie l'image à l'API, qui :

1. vérifie le vrai format d'après le contenu (JPEG, PNG ou WebP ; 8 Mo au plus) ;
2. applique l'orientation, réduit l'image (1600 px pour une preuve, carré de 512 px pour une photo de profil) et la convertit en WebP ;
3. ne recopie aucune métadonnée : position GPS, modèle du téléphone et date de prise de vue disparaissent ;
4. range le fichier dans un dossier privé avec la clé secrète du projet.

Lecture :

| Fichier | Qui peut le voir | Comment |
| --- | --- | --- |
| Preuve | Les membres de la tontine | Lien signé valable 10 minutes (`GET /declarations/:id/proofs`) |
| Photo de profil | La personne et ceux qui partagent une tontine avec elle | Relayée par l'API (`GET /users/:id/avatar`), 404 pour tout autre demandeur |

## Configuration dans Supabase

| Dossier (bucket) | Public | Taille max. | Types acceptés | Chemins |
| --- | --- | --- | --- | --- |
| `preuves` | non | 5 Mo | `image/webp` | `tontines/<tontine>/<déclaration>/<id>.webp` |
| `avatars` | non | 2 Mo | `image/webp` | `users/<utilisateur>/<avatar_key>.webp` |

Aucune règle (policy) n'est créée sur ces dossiers : sans règle, aucun accès n'est possible avec la clé publique. La clé secrète utilisée par l'API n'est pas soumise aux règles.

Clé : une clé secrète dédiée nommée `likelemba_api` (Project Settings, API Keys). Une clé par service permet d'en remplacer une sans toucher aux autres.

## Variables de l'API (Render)

| Variable | Valeur |
| --- | --- |
| `SUPABASE_URL` | `https://<référence du projet>.supabase.co` |
| `SUPABASE_SECRET_KEY` | la clé `likelemba_api` (`sb_secret_…`) |

En production, l'API refuse de démarrer si l'une des deux manque. En développement et dans les tests, les fichiers restent en mémoire.

## Remplacer la clé (fuite ou départ d'une personne)

1. Créer une nouvelle clé secrète dans Supabase.
2. La mettre dans `SUPABASE_SECRET_KEY` sur Render et redéployer.
3. Vérifier qu'une preuve s'affiche dans l'app.
4. Supprimer l'ancienne clé dans Supabase.

## Projet de recette

Le projet `likelemba-recette` reçoit les mêmes dossiers, les mêmes réglages et sa propre clé.

## Panne

Si Supabase Storage ne répond pas, l'API renvoie 503 « Stockage des photos indisponible » ; les déclarations sans photo continuent de fonctionner. Un fichier qui n'a pas pu être supprimé est signalé dans les journaux (« à supprimer manuellement »), sans son chemin.
