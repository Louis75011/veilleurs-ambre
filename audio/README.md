# Audio — Veilleurs d'Ambre

Musique originale synthétisée (aucun échantillon externe), effets sonores générés en direct par WebAudio (`game/src/systems/audio.ts`).

## Fichiers
- `ambrelune.wav` (port, ~40 s), `marais_sel.wav` (~40 s), `phare_nord.wav` (~40 s), `boss_default.wav` (~30 s) : WAV 22 050 Hz mono 16 bits, bouclables sans clic.
- `tracks.json` : une piste par zone (`TracksFile` dans `game/src/types.ts`).

## Régénérer
```
python tools/gen_music.py              # les 4 morceaux (~2 min, Python 3 sans dépendance)
python tools/gen_music.py boss_default # un seul
python tools/gen_music.py --check      # durée, crête, raccord de boucle, cohérence de tracks.json
```
La graine est fixe : le résultat est identique à chaque exécution. Les compositions sont dans `tools/gen_music.py` (une fonction `track_<zone>` par morceau).

## Brancher ses propres pistes
1. Copier le fichier (`.ogg`, `.mp3` ou `.wav`) dans `audio/`.
2. Éditer l'entrée de la zone dans `tracks.json` :
   ```json
   { "id": "ambrelune", "zone": "ambrelune", "file": "ma_piste.ogg", "loop": true,
     "loopStart": 12.5, "loopEnd": 98.2, "fadeInMs": 1200, "fadeOutMs": 1000, "volume": 0.7 }
   ```
   - `loopStart` / `loopEnd` en secondes (omis : toute la piste boucle).
   - `fadeInMs` / `fadeOutMs` : fondu enchaîné avec l'ancienne / la nouvelle piste.
   - `volume` : 0 à 1, avant le volume général du jeu.
3. Zones reconnues : `ambrelune`, `marais_sel`, `phare_nord`, `boss_default`. Une zone sans piste, ou dont le fichier est absent ou illisible, reste silencieuse : le jeu ne plante jamais.

Attention : relancer `gen_music.py` réécrit les `.wav` du même nom ; ne le faites pas si vous avez remplacé ces fichiers (il ne touche jamais à `tracks.json`).
