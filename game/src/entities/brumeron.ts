import { audio } from "../systems/audio";
import { LEVELS, Salle } from "../systems/salle";
import { type Rect, dist, rand } from "../core/util";
import type { World } from "../world";
import { Entity, drawShadow } from "./entity";

type State = "wander" | "chase";

export class Brumeron extends Entity {
  hp = 3;
  /** Identifiant stable (zone:index) pour mémoriser les défaites. */
  key: string;
  slowT = 0;
  private hurtT = 0;
  private state: State = "wander";
  private wx = 0;
  private wy = 0;
  private wanderT = 0;
  private kx = 0;
  private ky = 0;
  private animT = Math.random() * 3;
  private moving = false;
  private touchCd = 0;
  private flip = false;

  constructor(x: number, y: number, key: string) {
    super(x, y);
    this.hp = LEVELS[Salle.difficulty()].brumeron;
    this.key = key;
    this.hw = 6;
    this.hh = 7;
  }

  hurtBox(): Rect {
    return { x: this.x - 8, y: this.y - 20, w: 16, h: 20 };
  }

  hit(dmg: number, fromX: number, fromY: number): void {
    this.hp -= dmg;
    this.hurtT = 0.35;
    const d = Math.hypot(this.x - fromX, this.y - fromY) || 1;
    this.kx = ((this.x - fromX) / d) * 150;
    this.ky = ((this.y - fromY) / d) * 150;
    audio.sfx("hit");
    if (this.hp <= 0) this.dead = true;
  }

  update(dt: number, w: World): void {
    this.animT += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.touchCd = Math.max(0, this.touchCd - dt);

    if (Math.abs(this.kx) + Math.abs(this.ky) > 5) {
      w.move(this, this.kx * dt, this.ky * dt);
      const f = Math.exp(-8 * dt);
      this.kx *= f;
      this.ky *= f;
    }
    if (this.hurtT > 0.15) return; // sonné

    const hero = w.hero;
    const dh = dist(this.x, this.y, hero.x, hero.y);
    // La lumière d'une lanterne allumée tient la Brume à distance.
    const lamp = w.nearestLitLantern(this.x, this.y, 52);

    if (this.state === "wander" && dh < 78 && !lamp && hero.hp > 0) this.state = "chase";
    else if (this.state === "chase" && (dh > 120 || lamp || hero.hp <= 0)) this.state = "wander";

    const slow = this.slowT > 0 ? 0.35 : 1;
    let vx = 0;
    let vy = 0;
    if (lamp) {
      const d = Math.hypot(this.x - lamp.x, this.y - lamp.y) || 1;
      vx = ((this.x - lamp.x) / d) * 40;
      vy = ((this.y - lamp.y) / d) * 40;
    } else if (this.state === "chase") {
      const d = dh || 1;
      vx = ((hero.x - this.x) / d) * 38;
      vy = ((hero.y - this.y) / d) * 38;
    } else {
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = rand(0.8, 2.4);
        if (Math.random() < 0.35) {
          this.wx = 0;
          this.wy = 0;
        } else {
          const a = Math.random() * Math.PI * 2;
          this.wx = Math.cos(a) * 16;
          this.wy = Math.sin(a) * 16;
        }
      }
      vx = this.wx;
      vy = this.wy;
    }
    vx *= slow;
    vy *= slow;
    this.moving = Math.abs(vx) + Math.abs(vy) > 1;
    if (this.moving) {
      const before = { x: this.x, y: this.y };
      w.move(this, vx * dt, vy * dt);
      if (this.state === "wander" && Math.abs(this.x - before.x) + Math.abs(this.y - before.y) < 0.01) this.wanderT = 0;
      if (Math.abs(vx) > 0.5) this.flip = vx < 0;
    }

    // contact = dégâts
    if (this.touchCd <= 0 && hero.hp > 0) {
      const hb = hero.box();
      const eb = { x: this.x - 9, y: this.y - 14, w: 18, h: 14 };
      if (eb.x < hb.x + hb.w && eb.x + eb.w > hb.x && eb.y < hb.y + hb.h && eb.y + eb.h > hb.y) {
        if (hero.hurt(1, this.x, this.y)) this.touchCd = 0.8;
      }
    }
  }

  draw(g: CanvasRenderingContext2D, w: World): void {
    drawShadow(g, this.x, this.y, 8);
    if (this.hurtT > 0 && Math.floor(this.hurtT * 20) % 2 === 0) return;
    const sheet = w.assets.brumeron;
    const anim = this.hurtT > 0 ? "hit" : this.moving ? "walk" : "idle";
    sheet.draw(g, anim, this.animT, this.x, this.y, { flip: this.flip, alpha: this.slowT > 0 ? 0.75 : 1 });
    if (this.slowT > 0) {
      g.fillStyle = "rgba(106,176,224,0.35)";
      g.fillRect(Math.round(this.x) - 8, Math.round(this.y) - 4, 16, 2);
    }
  }
}
