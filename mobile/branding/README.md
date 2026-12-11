# Identité visuelle de Likelemba

Validée le 11 décembre 2026 (lot 3g).

## Logo

Quatre points blancs et un point or plus grand, disposés en cercle : les membres de la tontine et celui qui reçoit le tour. Pas d'anneau. Le mot « likelemba » est en Plus Jakarta Sans SemiBold, en minuscules, converti en contours dans les SVG.

| Fichier (`svg/`) | Usage |
| --- | --- |
| `logo_mark.svg` | Points verts et or, sur fond clair |
| `logo_mark_white.svg` | Points blancs et or, sur fond foncé (en-têtes, mode sombre) |
| `logo_full.svg`, `logo_full_white.svg` | Points et nom |
| `logo_icon.svg` | Icône arrondie sur fond vert (favicon) |
| `icon_square.svg` | Icône carrée sans transparence (iOS, stores) |
| `icon_rounded.svg` | Icône arrondie (Android avant 8, web) |
| `logo_stacked.svg`, `logo_stacked_white.svg` | Points au-dessus du nom : écrans de démarrage, première page de présentation |
| `splash_branding.svg` | Nom seul, en bas de l'écran de démarrage d'Android 12 et plus (image de marque, 200 × 80 dp) |
| `splash_mark.svg` | Points seuls (icône centrale du démarrage d'Android 12 et plus) |

## Couleurs

| Nom | Clair | Sombre | Rôle |
| --- | --- | --- | --- |
| Vert profond | `#1F5C3F` | `#7FB89A` | Actions principales, icône |
| Or | `#C9A227` | `#D9B84A` | Bénéficiaire, administrateur, accents |
| Gris ardoise | `#4A524E` | `#2A2F2C` | En-têtes, écran de démarrage |
| Fond | `#F5F5F2` | `#121413` | Pages |
| Texte | `#1F2420` | `#E6E8E4` | Texte principal |

Les couleurs de statut (validé, en attente, à préciser, contesté) sont dans `lib/utils/theme.dart` (`AppColors`). Dans les écrans, passer toujours par le thème (`Theme.of(context).colorScheme`, `context.appColors`), jamais par une couleur écrite en dur.

## Police

Plus Jakarta Sans (licence SIL OFL 1.1), intégrée à l'app (`assets/fonts`) et au site (`backend/public/fonts`, en WOFF2).

## Regénérer

```bash
pip install fonttools
python3 mobile/branding/generer_logo.py      # SVG dans branding/svg
```

Les images (icônes Android, iOS, web, écrans de démarrage) se produisent ensuite avec `rsvg-convert` à partir de ces SVG. L'icône adaptative Android, l'icône de notification et l'écran de démarrage d'Android 12 sont des fichiers vectoriels XML dans `android/app/src/main/res/drawable`. Ne pas lancer `flutter_launcher_icons`, qui les écraserait.
