import { TILE, type Rect, dist, overlap } from "../core/util";
import { audio } from "../systems/audio";
import { LEVELS, Salle } from "../systems/salle";
import type { World } from "../world";
import { Entity, drawShadow } from "./entity";
import type { Lantern } from "./lantern";

// Le Souffleur : grand brumeron du phare. Il boit la flamme des lanternes.
// Tant qu'aucune lanterne ne brûle, il est voilé (la perche glisse). En rallumer une le découvre,
// jusqu'à ce qu'il l'aspire à son tour.

type State = "drift" | "swell" | "burst" | "pull";

interface Orb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

/** Durées par difficulté : répit avant qu'une lanterne soit bue, vitesse, salves. */
const TUNE = {
  facile: { drink: 11, speed: 20, orbs: 7, rest: 3.4 },
  normal: { drink: 8, speed: 26, orbs: 9, rest: 2.8 },
  difficile: { drink: 6.5, speed: 31, orbs: 12, rest: 2.3 },
} as const;

/** Temps pendant lequel la flamme est tirée vers lui avant de s'éteindre. */
const DRINK_TELL = 1.8;

export class Souffleur extends Entity {
  readonly maxHp: number;
  hp: number;
  slowT = 0;
  stunT = 0;
  private hurtT = 0;
  private state: State = "drift";
  private stateT = 2.5;
  private attack: "burst" | "pull" = "burst";
  private animT = 0;
  private orbs: Orb[] = [];
  private target: Lantern | null = null;
  private drinkT: number;
  private waves = 0;
  private immuneToast = 0;
  private veiled = true;

  constructor(x: number, y: number) {
    super(x, y);
    this.hw = 12;
    this.hh = 10;
    this.maxHp = LEVELS[Salle.difficulty()].boss;
    this.hp = this.maxHp;
    this.drinkT = 3;
  }

  private get tune() {
    return TUNE[Salle.difficulty()];
  }

  get isVeiled(): boolean {
    return this.veiled;
  }

  hurtBox(): Rect {
    return { x: this.x - 17, y: this.y - 40, w: 34, h: 40 };
  }

  hit(dmg: number, _fromX: number, _fromY: number): void {
    if (this.veiled) {
      audio.sfx("step");
      this.immuneToast = Math.max(this.immuneToast, 0.01);
      return;
    }
    if (this.hurtT > 0) return; // un coup à la fois : il faut viser le bon moment
    this.hp -= dmg;
    this.hurtT = 0.45;
    audio.sfx("hit");
    if (this.hp <= 0) {
      this.dead = true;
      this.orbs = [];
    }
  }

  /** Résine de lumière jetée près de lui : ébloui. */
  dazzle(): void {
    this.stunT = 4;
    this.state = "drift";
    this.stateT = this.tune.rest;
    this.orbs = [];
    this.target = null;
  }

  update(dt: number, w: World): void {
    this.animT += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.stunT = Math.max(0, this.stunT - dt);

    const arena = w.lanterns.filter((l) => l.role === "arena");
    this.veiled = this.stunT <= 0 && !arena.some((l) => l.lit);

    if (this.immuneToast > 0 && this.immuneToast < 1) {
      w.game.onBossImmune();
      this.immuneToast = 3; // pas plus d'un rappel toutes les 2 s
    } else if (this.immuneToast >= 1) {
      this.immuneToast = this.immuneToast - dt <= 1 ? 0 : this.immuneToast - dt;
    }

    // renforts aux deux tiers puis au tiers
    if (this.waves < 2 && this.hp <= this.maxHp * (this.waves === 0 ? 0.66 : 0.33)) {
      this.waves++;
      w.summonBrumerons(this.x, this.y, this.waves);
    }

    this.updateOrbs(dt, w);
    if (this.stunT > 0) return;

    const slow = this.slowT > 0 ? 0.4 : 1;
    this.updateDrink(dt * slow, w, arena);

    const hero = w.hero;
    this.stateT -= dt * slow;
    const d = dist(this.x, this.y, hero.x, hero.y) || 1;

    if (this.state === "drift") {
      if (d > 26) this.drift(w, ((hero.x - this.x) / d) * this.tune.speed * slow * dt, ((hero.y - this.y) / d) * this.tune.speed * slow * dt);
      if (this.stateT <= 0 && hero.hp > 0) {
        this.state = "swell";
        this.stateT = 0.9;
      }
    } else if (this.state === "swell") {
      if (this.stateT <= 0) {
        this.state = this.attack;
        this.stateT = this.attack === "pull" ? 1.7 : 0.4;
        if (this.attack === "burst") this.fire(hero.x, hero.y);
        this.attack = this.attack === "burst" ? "pull" : "burst";
      }
    } else if (this.state === "pull") {
      // Aspiration : Orso est tiré vers lui, il faut marcher à contre-courant.
      if (hero.hp > 0 && d < 150) w.move(hero, ((this.x - hero.x) / d) * 42 * slow * dt, ((this.y - hero.y) / d) * 42 * slow * dt);
      if (this.stateT <= 0) this.rest();
    } else if (this.stateT <= 0) {
      this.rest();
    }

    if (hero.hp > 0 && overlap({ x: this.x - 13, y: this.y - 24, w: 26, h: 24 }, hero.box())) hero.hurt(1, this.x, this.y);
  }

  private rest(): void {
    this.state = "drift";
    this.stateT = this.tune.rest;
  }

  /** Le boss ne sort pas de son esplanade. */
  private drift(w: World, dx: number, dy: number): void {
    const a = w.map.arena;
    w.move(this, dx, dy, false);
    if (!a) return;
    this.x = Math.max((a.x + 1) * TILE, Math.min((a.x + a.w - 1) * TILE, this.x));
    this.y = Math.max((a.y + 4) * TILE, Math.min((a.y + a.h - 1) * TILE, this.y));
  }

  private updateDrink(dt: number, w: World, arena: Lantern[]): void {
    if (this.target && !this.target.lit) this.target = null;
    this.drinkT -= dt;
    if (!this.target) {
      if (this.drinkT > 0) return;
      const lit = arena.filter((l) => l.lit);
      if (lit.length === 0) {
        this.drinkT = 1;
        return;
      }
      let best = lit[0] as Lantern;
      for (const l of lit) if (dist(l.x, l.y, this.x, this.y) < dist(best.x, best.y, this.x, this.y)) best = l;
      this.target = best;
      this.drinkT = DRINK_TELL;
    } else if (this.drinkT <= 0) {
      this.target.snuff();
      w.addFx(this.target.x, this.target.y - 12, 26, "rgba(150,120,200,0.9)", 0.7);
      this.target = null;
      // il lui faut digérer avant la suivante
      this.drinkT = this.tune.drink;
    }
  }

  private fire(tx: number, ty: number): void {
    const n = this.tune.orbs;
    const base = Math.atan2(ty - (this.y - 14), tx - this.x);
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * Math.PI * 2;
      this.orbs.push({ x: this.x, y: this.y - 14, vx: Math.cos(a) * 58, vy: Math.sin(a) * 58, t: 0 });
    }
    audio.sfx("ring_open");
  }

  private updateOrbs(dt: number, w: World): void {
    const hero = w.hero;
    const k = this.slowT > 0 ? 0.4 : 1;
    for (const o of this.orbs) {
      o.t += dt * k;
      o.x += o.vx * dt * k;
      o.y += o.vy * dt * k;
      if (hero.hp > 0 && dist(o.x, o.y, hero.x, hero.y - 10) < 8) {
        hero.hurt(1, o.x - o.vx, o.y - o.vy);
        o.t = 99;
      }
    }
    this.orbs = this.orbs.filter((o) => o.t < 3.2);
  }

  draw(g: CanvasRenderingContext2D, w: World): void {
    drawShadow(g, this.x, this.y, 18);
    const sheet = w.assets.souffleur;
    const anim = this.hurtT > 0 || this.stunT > 0 ? "hit" : this.state === "swell" || this.state === "pull" ? "swell" : "idle";
    if (!(this.hurtT > 0 && Math.floor(this.hurtT * 20) % 2 === 0)) {
      sheet.draw(g, anim, this.animT, this.x, this.y, { alpha: this.veiled ? 0.55 : 1 });
    }
  }

  /** Traits de Brume (aspiration, flamme bue) et globes, dessinés par-dessus la nuit. */
  drawEffects(g: CanvasRenderingContext2D): void {
    if (this.target) {
      const k = 1 - Math.max(0, this.drinkT) / DRINK_TELL;
      const lx = this.target.x;
      const ly = this.target.y - 11;
      for (let i = 0; i < 9; i++) {
        const p = (i / 9 + this.animT * 0.9) % 1;
        const x = lx + (this.x - lx) * p;
        const y = ly + (this.y - 18 - ly) * p + Math.sin(p * 9 + this.animT * 5) * 3;
        g.fillStyle = `rgba(255,190,110,${0.35 + k * 0.6})`;
        g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
      }
    }
    if (this.state === "pull") {
      for (let i = 0; i < 14; i++) {
        const p = 1 - ((i / 14 + this.animT * 1.4) % 1);
        const a = i * 2.4;
        const r = 14 + p * 50;
        g.fillStyle = "rgba(207,200,238,0.75)";
        g.fillRect(Math.round(this.x + Math.cos(a) * r), Math.round(this.y - 18 + Math.sin(a) * r * 0.7), 2, 1);
      }
    }
    for (const o of this.orbs) {
      g.fillStyle = "rgba(157,150,200,0.55)";
      g.beginPath();
      g.arc(o.x, o.y, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f0ecff";
      g.fillRect(Math.round(o.x) - 1, Math.round(o.y) - 1, 2, 2);
    }
  }
}
