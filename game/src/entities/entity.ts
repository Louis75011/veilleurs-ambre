import type { Rect } from "../core/util";
import type { World } from "../world";

export abstract class Entity {
  /** Position des pieds (bas-centre du sprite). */
  x = 0;
  y = 0;
  /** Demi-largeur et hauteur de la boîte de collision aux pieds. */
  hw = 5;
  hh = 6;
  dead = false;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  box(): Rect {
    return { x: this.x - this.hw, y: this.y - this.hh, w: this.hw * 2, h: this.hh };
  }

  abstract update(dt: number, w: World): void;
  abstract draw(g: CanvasRenderingContext2D, w: World): void;
}

/** Objet avec lequel le héros peut interagir (Espace). */
export interface Interactable {
  x: number;
  y: number;
  reach: number;
  interact(w: World): void;
}

export function drawShadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number): void {
  g.fillStyle = "rgba(0,0,0,0.28)";
  g.beginPath();
  g.ellipse(Math.round(x), Math.round(y) - 1, rx, rx * 0.4, 0, 0, Math.PI * 2);
  g.fill();
}
