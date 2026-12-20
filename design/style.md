# Veilleurs d'Ambre - direction artistique

Tout l'art est **original**, dessiné de zéro par code (`tools/gen_art.py`), sans imitation d'un jeu existant.
Relancer `python tools/gen_art.py` régénère *exactement* les mêmes fichiers (script déterministe, Pillow).

## Intention

Ambrelune est un port de sel de nuit. Les lanternes d'ambre sont la seule chaleur du monde : tout ce qui est
chaud (ambre, rouille, bois) est **vivant, habité, humain** ; tout ce qui est froid (bleu-vert de sel, ardoise,
brume lavande) est **le monde, la nuit, la Brume**. La lumière d'ambre doit toujours se lire comme une source :
halo translucide autour des lanternes et de la queue de Brindille, sol éclairé par les lampadaires allumés.

Lisibilité à 320x180 : silhouettes simples et larges, tête volontairement grosse (personnages ~3 têtes de haut),
perche à lanterne qui dépasse de la silhouette du héros (c'est sa "signature" visuelle), queue-lanterne qui
dépasse de celle de la renarde.

## Règles de dessin

- **Palette fixe de 41 couleurs nommées** (liste ci-dessous) ; aucune couleur hors palette dans les PNG
  (hors transparences de halo/ombre, qui sont ces mêmes couleurs avec alpha).
- **Contours sombres colorés, jamais de noir pur** : le contour automatique prend la teinte de la matière voisine
  (brun pour peau/bois/ambre/manteau, bleu-vert sombre pour le sel/eau, vert sombre pour la mousse, prune-ardoise pour le reste).
- Éclairage depuis la lanterne (côté de la perche) : lumières chaudes à gauche du héros, ombres à droite.
- Ombre portée : ellipse translucide ardoise sous les pieds (alpha 80-90).
- Halo d'ambre : 2 anneaux translucides (alpha 64 puis 26) autour des lanternes ; traînée de coup : arc translucide lavande pâle.
- Pas d'anti-aliasing, pas de dégradé continu : aplats + 2 à 3 nuances par matière, dithering léger pour le sol éclairé.
- Tuiles **opaques et raccordables** (les motifs bouclent sur les bords) ; objets (roseau, lampadaire, caisse...) cuits sur leur sol.

## Palette (41 couleurs)

| Famille | Noms (clair -> sombre) | Hex |
|---|---|---|
| Contours | `ol_slate` `ol_brown` `ol_teal` `ol_green` | #1d1a30 #3a2019 #0f2f3a #15301f |
| Ambre | `amber_core` `amber_hi` `amber` `amber_dk` `amber_deep` | #fff2c2 #ffd479 #f2a93b #c26d1f #7a3a1a |
| Sel / marais | `teal_hi` `teal` `teal_dk` `teal_deep` | #8fd8c0 #3f9b8f #276a73 #17414f |
| Ardoise de nuit | `slate_hi` `slate` `slate_dk` | #5a6a8a #3b4766 #262e4b |
| Brume lavande | `mist_hi` `mist` `mist_dk` | #f0ecff #cfc8ee #9d96c8 |
| Peau | `skin_hi` `skin` `skin_dk` | #f2c9a0 #d99e78 #a8694f |
| Cheveux poivre et sel | `hair_hi` `hair` `hair_dk` | #ddd8e0 #8f899c #4a4560 |
| Manteau / toits (rouille) | `coat_hi` `coat` `coat_dk` | #b0643a #8a4a2c #5a3626 |
| Bois | `wood_hi` `wood` | #c08a55 #8c5b38 |
| Mousse / herbe | `moss_hi` `moss` `moss_dk` | #8fbf6a #5f9a58 #3a6a45 |
| Sable | `sand_hi` `sand` `sand_dk` | #f0dfae #d8c088 #a98f5c |
| Pierre | `stone_hi` `stone` `stone_dk` | #a4abc0 #7b829c #565d78 |
| Coeur | `red` `red_dk` | #d9455a #8f2a45 |

## Personnages

| Id | Fichier | Frame | Description |
|---|---|---|---|
| `hero` | `assets/hero/hero.png` | 24x32 | **Orso Valdane**, 47 ans : cheveux et barbe courte poivre et sel, long manteau rouille à liseré d'ambre, écharpe bleu-vert, bottes ; sa **perche à lanterne** est tenue côté gauche de l'écran vers le bas, devant lui de profil. |
| `fox` | `assets/companion/fox.png` | 24x20 | **Brindille**, renarde : pelage ambre, poitrail crème, pattes sombres ; la **queue-lanterne** passe du pelage à l'ambre lumineux puis à un coeur incandescent avec halo. |
| `brumeron` | `assets/enemies/brumeron.png` | 24x24 | Volute de brume lavande, queue effilée, deux volutes latérales, **deux yeux pâles** dans des orbites sombres ; flash blanc + étincelles d'ambre quand il est touché. |
| `npc_gaspard` | `assets/npc/gaspard.png` | 24x32 | **Gaspard le passeur** : chapeau de paille, grande barbe blanche, pipe, ciré bleu-vert, corde en ceinture, perche de passeur avec crochet de fer. |

### Disposition des planches (lecture ligne par ligne)

- `hero.png` : 9 colonnes x 4 lignes (down, up, left, right). Colonnes : `0-1` idle, `2-5` walk, `6-8` attack.
  `idle_*` 2 fps boucle, `walk_*` 8 fps boucle, `attack_*` 12 fps sans boucle (armement, frappe avec traînée, retour).
- `fox.png` : mêmes 4 lignes de 9, + 5e ligne de reniflage : `sniff` / `sniff_down` (36-38), `sniff_left` (39-41), `sniff_right` (42-44).
- `brumeron.png` : 5 colonnes ; `idle` 0-3, `walk` 4-7, `hit` 8-9.
- `gaspard.png` : 2 images (respiration) ; `ring.png` : 8 icônes ; `hud.png` : `heart_full`, `heart_empty`, `heart_half`.
- La direction `right` est le miroir exact de `left` (la perche passe donc à droite de l'écran).

## Tuiles

24 tuiles 16x16 (voir `design/tileset.md`) : sol (sable, herbe, planches, pavés, marais), eau en deux images
(`water` / `water2`, à alterner ~2 Hz), bâtiment (mur, fenêtre éclairée, toit, faîtage, porte) et objets solides
(roseau, lampadaire éteint/allumé, caisse, tonneau, panneau).

## Interface

- `ring.png` : médaillons 24x24 sur disque d'ardoise, liseré de couleur par famille : sel (bleu-vert), cendre (gris),
  mousse (vert), ambre (ambre), `resin_light` (goutte + rayons), `resin_slow` (sablier de sel), `resin_ward` (bouclier lavande).
  `sel` est le **curseur de sélection** : anneau d'ambre au centre transparent, à poser par-dessus une icône.
- `hud.png` : coeurs 16x16 plein / vide / moitié.

## Fichiers

`tools/gen_art.py` écrit `assets/**` et `design/preview.png` (planche de contact x3 avec scène 320x180),
`design/preview_scene.png` (la scène seule) et `design/tileset.md`. Il valide aussi que chaque animation
référence des cellules existantes et non vides, que les coins de chaque cellule sont transparents, que les
animations obligatoires de `CLAUDE.md` sont présentes et qu'aucune couleur opaque ne sort de la palette.
