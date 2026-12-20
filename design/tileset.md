# Tileset - index -> nom

Fichier : `assets/tiles/tileset.png` (+ `tileset.json`). Tuiles 16x16, 8 colonnes, lues ligne par ligne (`index = ligne * 8 + colonne`).
Toutes les tuiles sont opaques et raccordables (les motifs bouclent sur les bords).

| index | nom | solide | note |
|---:|---|:---:|---|
| 0 | `water` | oui | eau de port, 1re image d'animation |
| 1 | `water2` | oui | eau, 2e image (alterner a ~2 Hz) |
| 2 | `sand` | non | plage de sel |
| 3 | `grass` | non | herbe |
| 4 | `grass2` | non | herbe, variante |
| 5 | `planks` | non | ponton / sol de bois horizontal |
| 6 | `planks2` | non | planches verticales (passerelles) |
| 7 | `stone` | non | paves de ruelle |
| 8 | `wall` | oui | mur de pierre ardoise |
| 9 | `roof` | oui | toit de tuiles rouille |
| 10 | `door` | non | porte de bois (passable : declencheur de transition) |
| 11 | `marsh` | non | marais de sel (praticable) |
| 12 | `reed` | oui | roseaux sur marais (obstacle) |
| 13 | `lamp` | oui | lampadaire eteint (obstacle) |
| 14 | `lamp_lit` | oui | lampadaire allume : sol eclaire |
| 15 | `crate` | oui | caisse sur ponton (obstacle) |
| 16 | `sand2` | non | sable avec galet et coquillage |
| 17 | `stone2` | non | paves moussus et fissures |
| 18 | `wall_window` | oui | mur avec fenetre eclairee d'ambre |
| 19 | `roof_ridge` | oui | faitage du toit |
| 20 | `marsh2` | non | marais avec bulle de gaz |
| 21 | `grass_flowers` | non | herbe fleurie |
| 22 | `barrel` | oui | tonneau de sel (obstacle) |
| 23 | `signpost` | oui | panneau indicateur (obstacle) |

Noms obligatoires (CLAUDE.md) : water, sand, grass, planks, stone, wall, roof, door, marsh, reed, lamp, crate.
Les autres noms sont des variantes ajoutees (liste complete dans `tileset.json`).
