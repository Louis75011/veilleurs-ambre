import { audio } from "../systems/audio";
import { type Dir, dirFromVec, dist } from "../core/util";
import type { World } from "../world";
import { Entity, drawShadow } from "./entity";

// ---------------------------------------------------------------- Cerveau (indépendant de l'apparence)

export type FoxState = "follow" | "attack" | "sniff" | "wait";

interface Pt { x: number; y: number }
/** Cible identifiée par une référence stable (l'objet réel côté monde). */
export interface Ref extends Pt { ref: object }

export interface BrainIn<TFoe extends Ref, TSniff extends Ref> {
  dt: number;
  fox: Pt;
  hero: Pt;
  heroMoving: boolean;
  /** Position du héros il y a ~0,45 s (suivi avec léger retard). */
  trail: Pt;
  foes: TFoe[];
  sniffables: TSniff[];
  wait: boolean;
}

export interface BrainOut<TFoe extends Ref, TSniff extends Ref> {
  state: FoxState;
  move: Pt | null;
  speed: number;
  /** vrai quand le renard est arrivé sur sa cible de flair */
  sniffing: boolean;
  bite?: TFoe;
  sniffed?: TSniff;
}

export class FoxBrain<TFoe extends Ref, TSniff extends Ref> {
  state: FoxState = "follow";
  /** Reste > 0 un court instant après une morsure (pour l'animation). */
  biteAnim = 0;
  private biteCd = 0;
  private sniffCd = 3;
  private sniffT = 0;
  private sniffTarget: TSniff | null = null;
  private heroStill = 0;

  update(i: BrainIn<TFoe, TSniff>): BrainOut<TFoe, TSniff> {
    const { dt } = i;
    this.biteAnim = Math.max(0, this.biteAnim - dt);
    this.biteCd = Math.max(0, this.biteCd - dt);
    this.sniffCd = Math.max(0, this.sniffCd - dt);
    this.heroStill = i.heroMoving ? 0 : this.heroStill + dt;

    // ATTENDRE
    if (i.wait) {
      this.state = "wait";
      this.sniffTarget = null;
      this.sniffT = 0;
      return { state: "wait", move: null, speed: 0, sniffing: false };
    }

    // ATTAQUER : ennemi proche du héros
    let foe: TFoe | null = null;
    let best = 1e9;
    for (const f of i.foes) {
      const dh = dist(f.x, f.y, i.hero.x, i.hero.y);
      const df = dist(f.x, f.y, i.fox.x, i.fox.y);
      if (dh < 84 && df < 150 && dh < best) {
        best = dh;
        foe = f;
      }
    }
    if (foe) {
      this.state = "attack";
      this.sniffTarget = null;
      this.sniffT = 0;
      const d = dist(foe.x, foe.y, i.fox.x, i.fox.y);
      const out: BrainOut<TFoe, TSniff> = { state: "attack", move: { x: foe.x, y: foe.y }, speed: 105, sniffing: false };
      if (d < 18 && this.biteCd <= 0) {
        this.biteCd = 0.9;
        this.biteAnim = 0.35;
        out.bite = foe;
      }
      return out;
    }

    // FLAIRER : héros immobile, objet à flairer à proximité
    if (this.state !== "sniff" && this.sniffCd <= 0 && this.heroStill > 0.6) {
      let tgt: TSniff | null = null;
      let bd = 1e9;
      for (const s of i.sniffables) {
        const d = dist(s.x, s.y, i.hero.x, i.hero.y);
        if (d < 100 && d < bd) {
          bd = d;
          tgt = s;
        }
      }
      if (tgt) {
        this.state = "sniff";
        this.sniffTarget = tgt;
        this.sniffT = 0;
      }
    }
    if (this.state === "sniff") {
      const t = this.sniffTarget ? (i.sniffables.find((s) => s.ref === this.sniffTarget?.ref) ?? null) : null;
      if (!t) {
        this.state = "follow";
        this.sniffTarget = null;
      } else {
        const d = dist(t.x, t.y, i.fox.x, i.fox.y);
        if (d > 7 && this.sniffT === 0) return { state: "sniff", move: { x: t.x, y: t.y }, speed: 70, sniffing: false };
        this.sniffT += dt;
        if (this.sniffT > 1.4) {
          this.state = "follow";
          this.sniffCd = 7;
          this.sniffTarget = null;
          this.sniffT = 0;
          return { state: "follow", move: null, speed: 0, sniffing: false, sniffed: t };
        }
        return { state: "sniff", move: null, speed: 0, sniffing: true };
      }
    }

    // SUIVRE
    this.state = "follow";
    const dHero = dist(i.fox.x, i.fox.y, i.hero.x, i.hero.y);
    if (dHero < 26) return { state: "follow", move: null, speed: 0, sniffing: false };
    const d = dist(i.fox.x, i.fox.y, i.trail.x, i.trail.y);
    return { state: "follow", move: { x: i.trail.x, y: i.trail.y }, speed: Math.min(120, 30 + d * 3.5), sniffing: false };
  }

  reset(): void {
    this.state = "follow";
    this.sniffTarget = null;
    this.sniffT = 0;
    this.sniffCd = 3;
  }
}

// ---------------------------------------------------------------- Entité (apparence + déplacement)

interface Sample { t: number; x: number; y: number }

export class Fox extends Entity {
  waiting = false;
  facing: Dir = "down";
  readonly brain = new FoxBrain<Ref, Ref>();
  private history: Sample[] = [];
  private time = 0;
  private animT = 0;
  private moving = false;
  private sniffing = false;
  private stuckT = 0;

  constructor(x: number, y: number) {
    super(x, y);
    this.hw = 4;
    this.hh = 4;
  }

  /** Replace le renard à côté du héros et efface l'historique. */
  placeNear(x: number, y: number): void {
    this.x = x - 14;
    this.y = y;
    this.history = [];
    this.stuckT = 0;
    this.brain.reset();
  }

  private trailPos(delay: number, fallback: { x: number; y: number }): { x: number; y: number } {
    const target = this.time - delay;
    for (let i = this.history.length - 1; i >= 0; i--) {
      const s = this.history[i] as Sample;
      if (s.t <= target) return { x: s.x, y: s.y };
    }
    return fallback;
  }

  update(dt: number, w: World): void {
    this.time += dt;
    this.animT += dt;
    const hero = w.hero;
    this.history.push({ t: this.time, x: hero.x, y: hero.y });
    while (this.history.length > 2 && (this.history[1] as Sample).t < this.time - 1.5) this.history.shift();

    // Brindille tient les petits Brumerons en respect ; le Souffleur, c'est l'affaire de la perche.
    const foes = w.enemies.filter((e) => !e.dead).map((e) => ({ x: e.x, y: e.y, ref: e as object }));
    // pendant le combat du phare, pas de flair ni de bulle qui interrompe
    const sniffables = w.boss ? [] : w.pickups.filter((p) => !p.revealed && !p.dead).map((p) => ({ x: p.x, y: p.y, ref: p as object }));

    const out = this.brain.update({
      dt,
      fox: { x: this.x, y: this.y },
      hero: { x: hero.x, y: hero.y },
      heroMoving: hero.isMoving,
      trail: this.trailPos(0.45, { x: hero.x, y: hero.y }),
      foes,
      sniffables,
      wait: this.waiting,
    });

    if (out.bite) {
      const foe = w.enemies.find((e) => e === out.bite?.ref);
      if (foe) foe.hit(1, this.x, this.y);
    }
    if (out.sniffed) {
      const p = w.pickups.find((q) => q === out.sniffed?.ref);
      if (p) w.onFoxSniffed(p);
    }
    this.sniffing = out.sniffing;

    this.moving = false;
    if (out.move && out.speed > 0) {
      const dx = out.move.x - this.x;
      const dy = out.move.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        const step = Math.min(d, out.speed * dt);
        const bx = this.x;
        const by = this.y;
        w.move(this, (dx / d) * step, (dy / d) * step, false);
        this.facing = dirFromVec(dx, dy, this.facing);
        this.moving = true;
        if (Math.abs(this.x - bx) + Math.abs(this.y - by) < step * 0.2) this.stuckT += dt;
        else this.stuckT = 0;
      }
    } else {
      this.stuckT = 0;
    }

    // Trop loin ou coincé : rejoint le héros
    const dh = dist(this.x, this.y, hero.x, hero.y);
    if (!this.waiting && (dh > 190 || this.stuckT > 1.6)) {
      this.placeNear(hero.x, hero.y);
      audio.sfx("step");
    }
  }

  /** Position de la queue-lanterne (source de lumière). */
  get tailX(): number {
    return this.x + (this.facing === "left" ? 8 : this.facing === "right" ? -8 : 6);
  }

  draw(g: CanvasRenderingContext2D, w: World): void {
    drawShadow(g, this.x, this.y, 6);
    const sheet = w.assets.fox;
    let anim: string;
    if (this.brain.biteAnim > 0) anim = `attack_${this.facing}`;
    else if (this.sniffing) anim = "sniff";
    else if (this.moving) anim = `walk_${this.facing}`;
    else anim = `idle_${this.facing}`;
    const t = this.brain.biteAnim > 0 ? 0.35 - this.brain.biteAnim : this.animT;
    sheet.draw(g, anim, t, this.x, this.y);
    if (this.waiting) {
      g.fillStyle = "#fff";
      g.font = "bold 6px ui-monospace, Consolas, monospace";
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.fillText("...", Math.round(this.x), Math.round(this.y) - sheet.frameH - 2);
    }
  }
}
