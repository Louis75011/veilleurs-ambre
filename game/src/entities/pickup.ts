import { audio } from "../systems/audio";
import type { Ingredient } from "../systems/inventory";
import { name } from "../core/strings";
import { dist } from "../core/util";
import type { World } from "../world";
import { Entity } from "./entity";

const COLORS: Record<Ingredient, string> = {
  salt: "#e8e8f0",
  ash: "#8a8a90",
  moss: "#5aa05a",
  amber: "#e8a93a",
};

export class Pickup extends Entity {
  /** Clé persistante (zone:index) ; vide pour les butins d'ennemis. */
  key: string;
  revealed = false;
  private t = Math.random() * 6;
  private life = Infinity;

  constructor(
    x: number,
    y: number,
    readonly kind: Ingredient,
    key = "",
    life = Infinity,
  ) {
    super(x, y);
    this.key = key;
    this.life = life;
  }

  update(dt: number, w: World): void {
    this.t += dt;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
    const h = w.hero;
    if (h.hp > 0 && dist(this.x, this.y, h.x, h.y) < 12) {
      this.dead = true;
      w.inv.add(this.kind, 1);
      audio.sfx("ring_select");
      w.game.toast(`+1 ${name(this.kind)}`, COLORS[this.kind]);
      w.game.onPickup(this.kind);
    }
  }

  draw(g: CanvasRenderingContext2D, w: World): void {
    if (this.life < 2 && Math.floor(this.life * 8) % 2 === 0) return;
    const bob = Math.sin(this.t * 3) * 1.5;
    const cx = Math.round(this.x);
    const cy = Math.round(this.y - 7 + bob);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.beginPath();
    g.ellipse(cx, Math.round(this.y), 4, 1.6, 0, 0, Math.PI * 2);
    g.fill();
    if (this.revealed) {
      const a = 0.35 + 0.25 * Math.sin(this.t * 6);
      g.fillStyle = `rgba(255,230,140,${a})`;
      g.beginPath();
      g.arc(cx, cy, 8, 0, Math.PI * 2);
      g.fill();
    }
    w.assets.icons.draw(g, this.kind, this.t, cx, cy, { anchor: "center", size: 12 });
  }
}
