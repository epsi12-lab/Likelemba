# Architecture

## Vue d'ensemble

```
Application Flutter ──HTTPS──▶ API NestJS (Render, Francfort)
                                  │
                                  ├──▶ PostgreSQL (Supabase, Paris)
                                  ├──▶ Supabase Storage : preuves et photos (privés)
                                  └──▶ Firebase Cloud Messaging : notifications push
```

## Dépôt

| Dossier | Contenu |
| --- | --- |
| `backend/` | API NestJS 11, TypeORM 0.3, migrations dans `src/migrations`, tests e2e dans `test/` |
| `backend/public/` | Site public (accueil, FAQ, guide, CGU, confidentialité), servi par l'API |
| `mobile/` | Application Flutter (Riverpod 3, GoRouter, Dio) |
| `mobile/branding/` | Logo et générateur des icônes |
| `docs/` | Exploitation, tests, documents de référence, source de ce wiki |

## API : modules

`auth`, `users`, `tontines` (dont adhésions, ordre, saisons), `cycles`, `declarations`, `swaps`, `reliability` (ponctualité), `activity` (fil d'activité), `notifications` (centre, rappels, push), `storage`, `payments` (ancien module, désactivé).

Points à retenir :
- Chaque entité doit être déclarée dans `backend/src/config/database.config.ts`.
- En production (`NODE_ENV=production`), le schéma n'évolue que par migrations, appliquées au démarrage.
- Les montants sont stockés en centimes (`contribution_minor`).

## Application : repères

- `lib/services/api_service.dart` : appels à l'API et adresse du serveur.
- `lib/utils/theme.dart` et `lib/widgets/ui.dart` : système de design (palette ardoise, vert, or ; police Plus Jakarta Sans ; modes clair et sombre).
- `lib/services/pdf_service.dart` : relevés PDF.
- La configuration Firebase (`config/firebase.json`) n'est jamais versionnée.
