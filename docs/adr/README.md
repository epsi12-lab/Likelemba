# Décisions d'architecture (ADR)

Chaque fichier consigne une décision importante : son contexte, la décision, ses conséquences et les options écartées. Une décision ne se modifie pas après coup : si elle change, une nouvelle ADR la remplace et l'ancienne passe en « Remplacée par ADR-NNNN ».

| N° | Décision | Statut |
| --- | --- | --- |
| [0001](0001-monolithe-modulaire.md) | Monolithe modulaire dans un dépôt unique | Proposée, déjà appliquée |
| [0002](0002-journal-chaine.md) | Journal d'événements chaîné pour l'historique | Proposée, à construire |
| [0003](0003-postgresql.md) | PostgreSQL comme base de données | Proposée, déjà appliquée |
| [0004](0004-application-flutter.md) | Application Flutter, état Riverpod, hors ligne à venir | Proposée, en partie appliquée |
| [0005](0005-hebergement-ue.md) | Hébergement et sauvegardes dans l'Union européenne | Proposée, déjà appliquée |
| [0006](0006-mode-declaratif.md) | Mode déclaratif : Likelemba ne détient pas l'argent | Proposée, déjà appliquée |
| [0007](0007-nestjs-typeorm.md) | API NestJS et TypeORM | Proposée, déjà appliquée |
| [0008](0008-ia-rag.md) | IA : modèle existant, RAG et outils aux droits limités | Proposée, à construire |
| [0009](0009-back-office.md) | Back-office d'exploitation séparé de l'app | Proposée, à discuter |

Statuts : Proposée, Acceptée, Rejetée, Remplacée. « Déjà appliquée » signale qu'une décision proposée correspond au code actuel et n'attend qu'une validation formelle.

Modèle : copier [`modele.md`](modele.md), numéroter à la suite, ouvrir une PR.
