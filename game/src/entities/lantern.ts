import { flags } from "../core/flags";
import { TILE } from "../core/util";
import { audio } from "../systems/audio";
import type { World } from "../world";
import type { Interactable } from "./entity";

/** Lanterne d'ambre posée sur une tuile `lamp`. Seule la lanterne « restorable » porte l'intrigue. */
export class Lantern implements Interactable {
  /** Point d'interaction / de lumière (au pied du poteau). */
  x: number;
  y: number;
  reach = 28;
  lit: boolean;
  private t = Math.random() * 10;
  private flare = 0;

  constructor(
    readonly id: string,
    tx: number,
    ty: number,
    lit: boolean,
    readonly restorable: boolean,
  ) {
    this.x = tx * TILE + TILE / 2;
    this.y = ty * TILE + TILE - 1;
    this.lit = lit;
  }

  /** Allume / ravive la lanterne. */
  light(): void {
    this.lit = true;
    this.flare = 1.5;
    audio.sfx("lamp");
    if (this.restorable) flags.add("lamp_lit");
  }

  interact(w: World): void {
    if (!this.restorable) {
      audio.sfx("lamp");
      return;
    }
    if (!this.lit) w.game.say("lamp_weak");
    else audio.sfx("lamp");
  }

  update(dt: number): void {
    this.t += dt;
    this.flare = Math.max(0, this.flare - dt);
  }

  /** Rayon de lumière pour l'obscurité ambiante. */
  get lightRadius(): number {
    if (!this.lit) return this.restorable ? 14 + Math.sin(this.t * 7) * 2 : 0;
    return 78 + Math.sin(this.t * 3) * 3 + this.flare * 30;
  }

  /** Halo chaud + état faible (dessiné au-dessus de la tuile). */
  draw(g: CanvasRenderingContext2D): void {
    const cx = Math.round(this.x);
    const cy = Math.round(this.y) - 11;
    if (this.lit) {
      g.save();
      g.globalCompositeOperation = "lighter";
      const r = 20 + Math.sin(this.t * 5) * 1.5 + this.flare * 12;
      const grad = g.createRadialGradient(cx, cy, 1, cx, cy, r);
      grad.addColorStop(0, "rgba(255,200,110,0.55)");
      grad.addColorStop(1, "rgba(255,160,60,0)");
      g.fillStyle = grad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.restore();
    } else if (this.restorable) {
      // flamme mourante : on assombrit le globe et on laisse une braise vacillante
      g.fillStyle = "rgba(10,12,30,0.65)";
      g.fillRect(cx - 4, cy - 5, 8, 8);
      const a = 0.35 + 0.3 * Math.abs(Math.sin(this.t * 5.3));
      g.fillStyle = `rgba(255,150,60,${a})`;
      g.fillRect(cx - 1, cy - 1, 2, 2);
    }
  }
}
