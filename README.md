# Veilleurs d'Ambre

**Jouer en ligne : https://veilleurs-ambre.vercel.app**

Action-aventure 2D vue de dessus, jouable dans le navigateur. Jeu **original** : histoire, personnages, pixel-art et musique créés de zéro (TypeScript + HTML5 Canvas + Vite).

## Lancer le jeu

**Prérequis :** [Node.js](https://nodejs.org) 22 ou plus récent.

**Windows : double-clic** sur `Lancer Veilleurs d'Ambre.bat`. La première fois, il installe les dépendances, puis lance le jeu et ouvre `http://localhost:5173`. Gardez la fenêtre noire ouverte pendant que vous jouez.

**En ligne de commande** (PowerShell, macOS ou Linux) :

```bash
cd game
npm install
npm run dev
```

Puis ouvrez <http://localhost:5173>.

> Sous Windows, utilisez PowerShell et pas WSL : les modules installés par npm sont propres au système où l'on exécute `npm install`.

Autres commandes (dans `game/`) :

```bash
npm run typecheck   # vérification TypeScript
npm run build       # version de production dans game/dist
```

`F9` en jeu efface la sauvegarde (flags) et recharge.

## Contrôles

| Action | Touches |
|---|---|
| Se déplacer | ZQSD, WASD ou flèches (manette : stick / croix) |
| Agir, parler, avancer un dialogue, frapper à la perche | Espace ou Entrée (manette : A) |
| Anneau d'alchimie (temps ralenti à 10 %) | Maj ou E (manette : X) |
| Dans l'anneau : choisir / valider / fermer | direction ou souris / Espace ou clic / E, Maj ou Échap |
| Compagnon : attendre / suivre | F (manette : Y) |
| Langue FR / ES | L |
| Plein écran | F10 (manette : clic du stick gauche) |
| Pause, volumes, difficulté, commandes, records | Échap (manette : Start) |
| Écran-titre : retour à la salle de jeux | G, clic sur le bouton (manette : Select) |

Au toucher : croix à gauche, boutons AGIR, ANNEAU et RENARDE à droite. La difficulté règle les cœurs d'Orso (7, 5 ou 3) et la résistance des Brumerons.

La manette est codée mais n'a pas encore été testée.

## Le jeu

Ambrelune est un port de sel dont les **lanternes d'ambre** tiennent la **Brume** à distance. Les lanternes faiblissent.

**Orso Valdane**, 47 ans, ancien allumeur de réverbères, reprend sa perche. Il est accompagné de **Brindille**, une renarde à la queue-lanterne. Le passeur **Gaspard** en sait plus qu'il n'en dit.

Une courte aventure complète, avec sa fin. Vous pouvez :
- traverser trois zones : le port d'**Ambrelune**, le **marais de sel** et le **Phare Nord** ;
- raviver les lanternes du port et des roselières pour écarter le mur de Brume, chasser des **Brumerons** (volutes de brume) à la perche ;
- parler à Gaspard, avec des choix qui ramifient la conversation ;
- laisser Brindille flairer les indices, attendre ou attaquer ;
- fabriquer des résines avec l'**anneau d'alchimie** ;
- affronter **le Souffleur**, qui boit la flamme des lanternes, puis rallumer la Grande Lanterne.

### Le Souffleur

Tant qu'une lanterne brûle sur l'esplanade, la perche le blesse. S'il les a toutes bues, rallumez-en une à la perche (Espace). La résine de lumière l'éblouit, la résine de lenteur le ralentit, la résine de garde protège Orso. Si Orso tombe, le combat reprend au pied du phare.

Après la fin, F (Y à la manette) sur l'écran-titre efface la progression et recommence.

### Alchimie

Ingrédients : sel, cendre, mousse, ambre (à ramasser, et butin des Brumerons). Choisissez deux ingrédients dans l'anneau, ou directement une résine si vous avez de quoi la faire.

| Résine | Recette | Effet |
|---|---|---|
| `resin_light` | sel + ambre | allume ou ravive une lanterne proche |
| `resin_slow` | cendre + mousse | ralentit les ennemis proches |
| `resin_ward` | sel + cendre | bouclier court |

### Histoire et écriture

La bible de l'univers et le séquencier de l'acte 1 sont dans [`story/`](story/). Les dialogues sont en français et en espagnol (`game/src/data/dialogues_fr.json`, `dialogues_es.json`). Contrôle de cohérence : `node story/validate.mjs`.

## Structure

```
assets/      sprites, tuiles, interface (PNG + JSON), servis sous /assets/
audio/       4 musiques originales (.wav) + tracks.json, servis sous /audio/
design/      direction artistique, aperçu des assets
story/       bible, script de l'acte 1, validateur de dialogues
tools/       gen_art.py (pixel-art), gen_music.py (musique)
game/src/
  core/      rendu, entrées, chargement d'assets, flags, textes
  entities/  héros, renarde, Brumeron, PNJ, objets, lanterne
  maps/      ambrelune, marais_sel, phare_nord
  systems/   dialogues, anneau, HUD, inventaire, audio
  data/      dialogues FR / ES
```

Principes : si un asset manque, le jeu affiche un placeholder coloré avec son nom ; un dialogue absent s'affiche `[?id]` ; une piste audio absente donne le silence. `CLAUDE.md` détaille les contrats d'ids (zones, tuiles, sprites, dialogues).

## Régénérer l'art et la musique

Les assets sont produits par script, de façon reproductible :

```bash
python tools/gen_art.py            # nécessite Pillow (pip install pillow)
python tools/gen_music.py          # bibliothèque standard uniquement
python tools/gen_music.py --check  # mesures sur les WAV
```

Vous pouvez remplacer une musique par votre propre fichier `.ogg` ou `.mp3` en l'ajoutant dans `audio/` et en modifiant `audio/tracks.json` (voir `audio/README.md`).

## Installation comme application (PWA)

Le jeu est installable depuis Chrome ou Edge (icône d'installation dans la barre d'adresse) et se recharge hors connexion une fois visité : le service worker (`game/public/sw.js`) préfère la version en ligne et garde le reste en cache. Version affichée sur l'écran-titre, plein écran avec F10.

## Mise en ligne

Le dépôt est déployé sur Vercel avec `vercel.json` (racine du dépôt) : installation `cd game && npm install`, compilation `cd game && npm run build`, sortie `game/dist`. Chaque `git push` sur `main` redéploie. Contrôle de l'adresse publiée :

```bash
node tools/en_ligne.mjs https://veilleurs-ambre.vercel.app
```

`tools/captures.mjs` (serveur de développement requis) et `tools/images.mjs` refont les captures, la bannière de partage et les photos du portail.

## Licence

MIT, Louis Rouanet (arx-systema.fr). Voir `LICENSE`.

## Limites connues

- Histoire resserrée : les actes 2 et 3 de la bible (Zélie, Aurèle, Octavie) ne sont pas développés.
- Le combat du Souffleur n'a été essayé que par des contrôles automatiques : son équilibrage reste à juger manette en main.
- Les musiques et effets sonores ont été vérifiés par mesures, pas à l'oreille.
- Dans le navigateur intégré d'une application de bureau, le jeu tournait à environ 10 images par seconde : à vérifier dans un vrai navigateur.
- Sprites : la direction « droite » est le miroir de « gauche ».
- Avec TypeScript 7, `npm run typecheck` peut échouer si le chemin du projet est très long (plus de ~190 caractères).
