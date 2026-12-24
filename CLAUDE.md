# Veilleurs d'Ambre — action-aventure 2D top-down (TypeScript + Canvas + Vite)

Jeu **original** : nom, personnages, art, histoire, musique, tout est créé de zéro. Aucun asset, texte ni personnage d'un jeu existant. Le jeu reprend seulement des mécaniques génériques du genre : héros plus âgé, animal compagnon, anneau radial d'alchimie, dialogues FR/ES.

## Pitch
Ambrelune est un port de sel dont les lanternes d'ambre tiennent la **Brume** à distance. Les lanternes faiblissent. **Orso Valdane**, 47 ans, ancien allumeur de réverbères à la retraite, reprend sa perche. Il est accompagné de **Brindille**, une renarde à la queue-lanterne. Il fabrique des **résines** (alchimie) en mélangeant sel, cendre, mousse et ambre.

## Règles
- Le moteur charge `assets/<chemin>` ; si le fichier manque, il dessine un **placeholder** (rectangle coloré + nom) et le jeu reste jouable.
- Le son manquant → silence propre, jamais d'exception.
- Contrat partagé : `game/src/types.ts` (ajouts seulement, jamais de rupture).
- FR et ES : mêmes ids de dialogue, mêmes clés, dans les deux fichiers.
- Chaque agent ne touche QUE les fichiers de son périmètre.
- Pas de dépendance npm hors `vite` et `typescript`.
- `game/public/{intro,socle,tactile}.js` sont des copies des fichiers communs de la salle de jeux (`salle-de-jeux-louis/commun/`) : ne pas les modifier ici. Le pont est `game/src/systems/salle.ts`.

## Périmètres (propriétaires de fichiers)
| Axe | Fichiers possédés |
|---|---|
| Moteur | `game/` sauf `src/data/**`, `src/systems/audio.ts` ; `game/vite.config.ts`, `game/index.html`, `README.md` |
| Narration | `game/src/data/**`, `story/**` |
| Art / design | `assets/**`, `design/**`, `tools/gen_art.py` |
| Audio | `audio/**`, `game/src/systems/audio.ts`, `tools/gen_music.py` |

## Contrats d'ids (à respecter à la lettre)

### Zones (`zone`)
`ambrelune` (port), `marais_sel` (lanterne des roselières, mur de Brume), `phare_nord` (boss et fin).

### Tuiles (`assets/tiles/tileset.png` + `tileset.json`, tuiles 16×16)
`tileset.json` : `{ "tileSize":16, "columns":N, "tiles": { "<nom>": { "index":i, "solid":bool } } }`.
Noms obligatoires : `water`(solide), `sand`, `grass`, `planks`, `stone`, `wall`(solide), `roof`(solide), `door`, `marsh`, `reed`(solide), `lamp`(solide), `crate`(solide).

### Sprites (PNG + JSON `SpriteSheetDef` du même nom, cellules lues ligne par ligne)
| id | fichier | frame | animations obligatoires |
|---|---|---|---|
| hero | `assets/hero/hero.png/.json` | 24×32 | `idle_{down,up,left,right}`, `walk_{down,up,left,right}` (4 img), `attack_{down,up,left,right}` |
| fox | `assets/companion/fox.png/.json` | 24×20 | `idle_*`, `walk_*`, `sniff`, `attack_*` |
| brumeron | `assets/enemies/brumeron.png/.json` | 24×24 | `idle`, `walk`, `hit` |
| npc_gaspard | `assets/npc/gaspard.png/.json` | 24×32 | `idle` |
| ring_icons | `assets/ui/ring.png/.json` | 24×24 | `sel`, `salt`, `ash`, `moss`, `amber`, `resin_light`, `resin_slow`, `resin_ward` |

### Dialogues (`dialogues_fr.json`, `dialogues_es.json`)
Ids obligatoires : `intro_hero` (réveil, pose le flag `intro_done`), `npc_gaspard_intro`, `npc_gaspard_after` (requiert `met_gaspard`), `fox_sniff`, `fox_wait`, `brumeron_first` (première rencontre), `ring_tutorial`, `zone_marais_sel_enter`, `lamp_weak`, `lamp_restored`.
Flags : `intro_done`, `met_gaspard`, `seen_brumeron`, `lamp_lit`.

### Audio (`audio/tracks.json`, `TracksFile`)
Zones : `ambrelune`, `marais_sel`, `phare_nord`, `boss_default`. Fichiers `.wav|.ogg|.mp3` dans `audio/`, générés par `tools/gen_music.py` (synthèse originale).

## Lancer
```
cd game && npm install && npm run dev
```
