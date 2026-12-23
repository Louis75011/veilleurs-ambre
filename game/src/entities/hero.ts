import { audio } from "../systems/audio";
import { type Dir, type Rect, dirFromVec, dirVec, overlap } from "../core/util";
import type { World } from "../world";
import { Entity, drawShadow } from "./entity";

const SPEED = 70;
const ATTACK_TIME = 0.32;
const HIT_FROM = 0.08;
const HIT_TO = 0.22;

export class Hero extends Entity {
  hp = 5;
  /** Cœurs, réglés par la difficulté (systems/salle.ts). */
  maxHp = 5;
  facing: Dir = "down";
  invuln = 0;
  shield = 0;
  attackT = -1;
  private attackHit = new Set<object>();
  private animT = 0;
  private moving = false;
  private kx = 0;
  private ky = 0;
  private stepT = 0;
  /** Temps sans bouger (pensées du héros). */
  idleT = 0;

  constructor(x: number, y: number) {
    super(x, y);
    this.hw = 5;
    this.hh = 6;
  }

  get attacking(): boolean {
    return this.attackT >= 0;
  }

  startAttack(): void {
    if (this.attacking) return;
    this.attackT = 0;
    this.attackHit.clear();
    this.idleT = 0;
    audio.sfx("step");
  }

  /** Dégâts reçus. Retourne vrai si touché. */
  hurt(dmg: number, fromX: number, fromY: number): boolean {
    if (this.invuln > 0 || this.shield > 0 || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - dmg);
    this.invuln = 1.2;
    const d = Math.hypot(this.x - fromX, this.y - fromY) || 1;
    this.kx = ((this.x - fromX) / d) * 130;
    this.ky = ((this.y - fromY) / d) * 130;
    this.attackT = -1;
    audio.sfx("hit");
    return true;
  }

  attackRect(): Rect {
    const v = dirVec(this.facing);
    return { x: this.x + v.x * 15 - 11, y: this.y - 12 + v.y * 12 - 10, w: 22, h: 20 };
  }

  reset(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.hp = this.maxHp;
    this.invuln = 1.5;
    this.shield = 0;
    this.attackT = -1;
    this.kx = 0;
    this.ky = 0;
  }

  update(dt: number, w: World): void {
    this.animT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.shield = Math.max(0, this.shield - dt);

    // recul
    if (Math.abs(this.kx) + Math.abs(this.ky) > 5) {
      w.move(this, this.kx * dt, this.ky * dt);
      const f = Math.exp(-9 * dt);
      this.kx *= f;
      this.ky *= f;
    } else {
      this.kx = 0;
      this.ky = 0;
    }

    const c = w.controls;
    if (this.attacking) {
      this.attackT += dt;
      this.moving = false;
      if (this.attackT >= HIT_FROM && this.attackT <= HIT_TO) {
        const r = this.attackRect();
        for (const e of w.enemies) {
          if (e.dead || this.attackHit.has(e)) continue;
          if (overlap(r, e.hurtBox())) {
            this.attackHit.add(e);
            e.hit(1, this.x, this.y);
          }
        }
      }
      if (this.attackT >= ATTACK_TIME) this.attackT = -1;
      return;
    }

    let dx = c.x;
    let dy = c.y;
    const len = Math.hypot(dx, dy);
    this.moving = len > 0.01;
    if (this.moving) {
      dx /= len;
      dy /= len;
      this.facing = dirFromVec(dx, dy, this.facing);
      const tile = w.tileNameAt(this.x, this.y - 1);
      const mult = w.map.walkSpeed[tile] ?? 1;
      w.move(this, dx * SPEED * mult * dt, dy * SPEED * mult * dt);
      this.stepT -= dt;
      if (this.stepT <= 0) {
        audio.sfx("step");
        this.stepT = 0.34;
      }
      this.idleT = 0;
    } else {
      this.idleT += dt;
    }
  }

  get isMoving(): boolean {
    return this.moving;
  }

  draw(g: CanvasRenderingContext2D, w: World): void {
    drawShadow(g, this.x, this.y, 8);
    if (this.invuln > 0 && Math.floor(this.invuln * 14) % 2 === 0) return;
    const sheet = w.assets.hero;
    if (this.attacking) sheet.draw(g, `attack_${this.facing}`, this.attackT, this.x, this.y);
    else if (this.moving) sheet.draw(g, `walk_${this.facing}`, this.animT, this.x, this.y);
    else sheet.draw(g, `idle_${this.facing}`, this.animT, this.x, this.y);
    if (this.shield > 0) {
      g.strokeStyle = `rgba(190,150,255,${0.5 + 0.3 * Math.sin(this.animT * 10)})`;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(Math.round(this.x), Math.round(this.y) - 14, 14, 0, Math.PI * 2);
      g.stroke();
    }
  }
}
