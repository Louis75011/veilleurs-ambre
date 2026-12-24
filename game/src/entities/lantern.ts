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
    /** Flag posé quand une lanterne de l'intrigue est ravivée. */
    readonly flag = "lamp_lit",
    readonly role: "arena" | "great" | null = null,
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
    if (this.restorable) flags.add(this.flag);
  }

  /** Le combat du phare : la Brume boit la flamme. */
  snuff(): void {
    this.lit = false;
  }

  interact(w: World): void {
    // À la perche : les lanternes du combat se rallument sans résine.
    if (this.role === "arena") {
      if (!this.lit) this.light();
      return;
    }
    if (this.role === "great") {
      w.game.onGreatLantern(this);
      return;
    }
    if (!this.restorable) {
      audio.sfx("lamp");
      return;
    }
    if (!this.lit) w.game.say(this.flag === "lamp_lit" ? "lamp_weak" : "marsh_lamp_weak");
    else audio.sfx("lamp");
  }

  update(dt: number): void {
    this.t += dt;
    this.flare = Math.max(0, this.flare - dt);
  }

  /** Rayon de lumière pour l'obscurité ambiante. */
  get lightRadius(): number {
    if (!this.lit) return this.restorable || this.role ? 14 + Math.sin(this.t * 7) * 2 : 0;
    if (this.role === "great") return 170 + Math.sin(this.t * 2) * 5 + this.flare * 60;
    return 78 + Math.sin(this.t * 3) * 3 + this.flare * 30;
  }

  /** Deux faisceaux qui tournent lentement : le phare a repris son service. */
  private drawBeams(g: CanvasRenderingContext2D, cx: number, cy: number): void {
    for (let i = 0; i < 2; i++) {
      const a = this.t * 0.5 + i * Math.PI;
      const grad = g.createRadialGradient(cx, cy, 6, cx, cy, 190);
      grad.addColorStop(0, "rgba(255,225,150,0.4)");
      grad.addColorStop(1, "rgba(255,190,90,0)");
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, 190, a - 0.14, a + 0.14);
      g.fill();
    }
  }

  /** Halo chaud + état faible (dessiné au-dessus de la tuile). */
  draw(g: CanvasRenderingContext2D): void {
    const cx = Math.round(this.x);
    const cy = Math.round(this.y) - 11;
    if (this.lit) {
      g.save();
      g.globalCompositeOperation = "lighter";
      if (this.role === "great") this.drawBeams(g, cx, cy);
      const r = (this.role === "great" ? 38 : 20) + Math.sin(this.t * 5) * 1.5 + this.flare * 12;
      const grad = g.createRadialGradient(cx, cy, 1, cx, cy, r);
      grad.addColorStop(0, "rgba(255,200,110,0.55)");
      grad.addColorStop(1, "rgba(255,160,60,0)");
      g.fillStyle = grad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.restore();
    } else if (this.restorable || this.role) {
      // flamme mourante : on assombrit le globe et on laisse une braise vacillante
      g.fillStyle = "rgba(10,12,30,0.65)";
      g.fillRect(cx - 4, cy - 5, 8, 8);
      const a = 0.35 + 0.3 * Math.abs(Math.sin(this.t * 5.3));
      g.fillStyle = `rgba(255,150,60,${a})`;
      g.fillRect(cx - 1, cy - 1, 2, 2);
    }
  }
}
