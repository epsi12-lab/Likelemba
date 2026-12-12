# Passage du dépôt en privé

Décision du 12/12/2026 : le dépôt `epsi12-lab/Likelemba` repasse en privé,
avec l'offre GitHub Pro du compte propriétaire.

## Ce que change le passage en privé

| Fonction | Dépôt public (Free) | Dépôt privé avec GitHub Pro |
| --- | --- | --- |
| Règles de protection des branches (rulesets) | oui | oui |
| Wiki | oui | oui, visible des seuls collaborateurs |
| CodeQL (analyse de code) | oui | non : il faut GitHub Code Security, offres Team ou Enterprise |
| Semgrep (analyse de code, en ligne de commande) | oui | oui |
| gitleaks (recherche de secrets, job de la CI) | oui | oui |
| Minutes GitHub Actions | gratuites | 3 000 par mois incluses |
| Signalement privé de faille par GitHub | oui | non : contact dans `SECURITY.md` et `/.well-known/security.txt` |

Le job CodeQL vérifie la visibilité du dépôt et se désactive tout seul en
privé ; il se réactive si le dépôt redevient public. Semgrep tourne dans tous
les cas.

## Étapes, dans l'ordre

1. Fusionner la PR qui ajoute Semgrep et rend CodeQL conditionnel, puis la
   mise en production develop → main correspondante.
2. Souscrire GitHub Pro sur le compte propriétaire (paramètres du compte,
   rubrique facturation).
3. Passer le dépôt en privé (paramètres du dépôt, zone « Danger Zone »,
   changement de visibilité).
4. Vérifier que les règles de protection de `develop` et `main` sont toujours
   actives, et y remplacer la vérification CodeQL requise par « Analyse
   Semgrep » si CodeQL y figurait.
5. Vérifier que l'application GitHub de Claude a toujours accès au dépôt
   (paramètres du compte GitHub, applications installées : tous les dépôts,
   ou Likelemba dans la liste).
6. Vérifier que le workflow Wiki publie toujours (relancer le dernier, ou
   attendre la prochaine fusion dans develop).
7. Lancer une fois, depuis un poste de confiance, l'analyse de tout
   l'historique : `gitleaks git --log-opts="--all" --redact .`. Tout secret
   trouvé doit être changé sur-le-champ, même si le dépôt est devenu privé.

## Ce qui ne change pas

Les secrets ne sont jamais dans le dépôt : ils restent dans Render, Supabase
et Firebase. Le passage en privé ne remplace aucune des protections de l'API
(authentification, droits, limitation de débit).
