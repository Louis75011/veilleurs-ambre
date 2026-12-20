// Contrat partagé entre moteur, données narratives, audio et art.
// Toute modification doit rester rétro-compatible (ajouts seulement).

export type Lang = "fr" | "es";

/** Une réplique affichée dans la boîte de dialogue. */
export interface DialogueLine {
  speaker: string; // "hero" | "fox" | "gaspard" | "narrator" | ...
  text: string;
  portrait?: string;
}

export interface DialogueChoice {
  text: string;
  next: string; // id d'un autre nœud
  requires?: string[]; // flags requis
  set?: string[]; // flags posés si choisi
}

/** Un nœud de dialogue : répliques, puis choix OU nœud suivant OU fin. */
export interface DialogueNode {
  id: string;
  lines: DialogueLine[];
  choices?: DialogueChoice[];
  next?: string;
  requires?: string[];
  set?: string[]; // flags posés à la fin du nœud
}

/** Contenu de game/src/data/dialogues_<lang>.json. Mêmes ids dans toutes les langues. */
export interface DialogueFile {
  meta: { lang: Lang; version: number };
  dialogues: Record<string, DialogueNode>;
}

/** audio/tracks.json */
export interface TrackDef {
  id: string;
  zone: string; // "ambrelune" | "marais_sel" | "phare_nord" | "boss_default"
  file: string; // relatif à audio/ (.wav | .ogg | .mp3) ; peut être absent du disque
  loop: boolean;
  loopStart?: number; // secondes
  loopEnd?: number; // secondes
  fadeInMs: number;
  fadeOutMs: number;
  volume: number; // 0..1
}
export interface TracksFile {
  version: 1;
  fallback: "silence";
  tracks: TrackDef[];
}

/** Spritesheet : PNG + JSON du même nom dans assets/. */
export interface AnimDef {
  frames: number[]; // indices de cellules, ligne par ligne
  fps: number;
  loop: boolean;
}
export interface SpriteSheetDef {
  id: string;
  file: string; // relatif à assets/
  frameW: number;
  frameH: number;
  animations: Record<string, AnimDef>; // ex. "idle_down", "walk_left", "attack_up"
}

/** assets/tiles/tileset.json */
export interface TileDef {
  index: number;
  solid: boolean;
}
export interface TileSetDef {
  tileSize: number;
  columns: number;
  tiles: Record<string, TileDef>;
}
