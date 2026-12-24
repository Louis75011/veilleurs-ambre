import { TILE } from "../core/util";

/** Noms de tuiles du contrat (jamais d'indices). */
export type TileName = "water" | "sand" | "grass" | "planks" | "stone" | "wall" | "roof" | "door" | "marsh" | "reed" | "lamp" | "crate";

export type PickupKind = "salt" | "ash" | "moss" | "amber";

export interface ExitDef {
  x: number; // tuiles
  y: number;
  w: number;
  h: number;
  to: string; // zone cible
  spawn: string; // nom de spawn dans la zone cible
}

export interface LanternDef {
  id: string;
  x: number; // tuile
  y: number;
  lit: boolean; // allumée dès le départ
  restorable: boolean; // lanterne de l'intrigue, à raviver à la résine
  flag?: string; // flag posé quand elle est ravivée (défaut : lamp_lit)
  role?: "arena" | "great"; // phare : lanternes du combat (à la perche) et Grande Lanterne
}

/** Mur de Brume (en tuiles) qui barre la route tant que le flag `until` n'est pas posé. */
export interface BarrierDef {
  x: number;
  y: number;
  w: number;
  h: number;
  until: string;
}

export interface MapDef {
  id: string;
  width: number; // tuiles
  height: number;
  tiles: TileName[][];
  spawns: Record<string, { x: number; y: number }>; // tuiles
  exits: ExitDef[];
  lanterns: LanternDef[];
  npcs: Array<{ id: "gaspard"; x: number; y: number }>;
  enemies: Array<{ x: number; y: number }>;
  pickups: Array<{ kind: PickupKind; x: number; y: number }>;
  darkness: number; // 0..1 opacité de la nuit
  fog: number; // 0..1 densité de brume
  tint: string; // couleur de la nuit
  walkSpeed: Record<string, number>; // multiplicateur par tuile
  barriers?: BarrierDef[];
  /** Arène du boss (tuiles) et sa case d'apparition. */
  arena?: { x: number; y: number; w: number; h: number; boss: { x: number; y: number } };
}

export class MapBuilder {
  readonly tiles: TileName[][];

  constructor(
    readonly w: number,
    readonly h: number,
    fill: TileName,
  ) {
    this.tiles = Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
  }

  set(x: number, y: number, t: TileName): this {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) (this.tiles[y] as TileName[])[x] = t;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, t: TileName): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, t);
    return this;
  }

  /** Maison : 2 rangées de toit, 2 de mur, porte au centre de la dernière rangée. */
  house(x: number, y: number, w: number): { doorX: number; doorY: number } {
    this.rect(x, y, w, 2, "roof");
    this.rect(x, y + 2, w, 2, "wall");
    const doorX = x + Math.floor(w / 2);
    const doorY = y + 3;
    this.set(doorX, doorY, "door");
    return { doorX, doorY };
  }

  scatter(tile: TileName, cells: Array<[number, number]>): this {
    for (const [x, y] of cells) this.set(x, y, tile);
    return this;
  }

  /** Bordure d'un rectangle (épaisseur 1). */
  border(t: TileName): this {
    this.rect(0, 0, this.w, 1, t);
    this.rect(0, this.h - 1, this.w, 1, t);
    this.rect(0, 0, 1, this.h, t);
    this.rect(this.w - 1, 0, 1, this.h, t);
    return this;
  }
}

/** Centre d'une tuile en pixels, pieds posés en bas de tuile. */
export const tileCenter = (tx: number, ty: number): { x: number; y: number } => ({
  x: tx * TILE + TILE / 2,
  y: ty * TILE + TILE - 2,
});
