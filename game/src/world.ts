import { Salle } from "./systems/salle";
import type { Assets } from "./core/assets";
import { flags } from "./core/flags";
import { UI, tr } from "./core/strings";
import { TILE, VIEW_H, VIEW_W, clamp, dist, overlap, pick } from "./core/util";
import { Brumeron } from "./entities/brumeron";
import { Souffleur } from "./entities/souffleur";
import { type Entity, type Interactable } from "./entities/entity";
import type { Fox } from "./entities/fox";
import type { Hero } from "./entities/hero";
import { Lantern } from "./entities/lantern";
import { Gaspard } from "./entities/npc";
import { Pickup } from "./entities/pickup";
import type { MapDef } from "./maps/builder";
import { validateMap } from "./maps";
import { recipeOf } from "./systems/inventory";
import type { Ingredient, Inventory } from "./systems/inventory";

export interface GameApi {
  say(id: string, onEnd?: () => void): void;
  toast(text: string, color?: string): void;
  requestZone(zone: string, spawn: string): void;
  onPickup(kind: Ingredient): void;
  onHeroDead(): void;
  onGreatLantern(l: Lantern): void;
  onBossImmune(): void;
  onBossDown(): void;
}

export interface Persist {
  collected: Set<string>;
  defeated: Set<string>;
}

interface Fx {
  x: number;
  y: number;
  max: number;
  color: string;
  t: number;
  dur: number;
}

interface Light {
  x: number;
  y: number;
  r: number;
  strength: number;
}

const lightCanvas = document.createElement("canvas");
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;

const fogSprite = (() => {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 56;
  const g = c.getContext("2d");
  if (g) {
    g.save();
    g.scale(1, 56 / 128);
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, "rgba(200,215,230,0.9)");
    grad.addColorStop(1, "rgba(200,215,230,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    g.restore();
  }
  return c;
})();

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class World {
  readonly enemies: Brumeron[] = [];
  boss: Souffleur | null = null;
  readonly pickups: Pickup[] = [];
  readonly npcs: Gaspard[] = [];
  readonly lanterns: Lantern[] = [];
  private fx: Fx[] = [];
  controls = { x: 0, y: 0 };
  cam = { x: 0, y: 0 };
  time = 0;
  prompt: Interactable | null = null;
  private deadReported = false;

  constructor(
    readonly game: GameApi,
    readonly map: MapDef,
    readonly hero: Hero,
    readonly fox: Fox,
    readonly assets: Assets,
    readonly inv: Inventory,
    readonly persist: Persist,
    spawn: string,
  ) {
    const sp = map.spawns[spawn] ?? Object.values(map.spawns)[0] ?? { x: 2, y: 2 };
    hero.x = sp.x * TILE + TILE / 2;
    hero.y = sp.y * TILE + TILE - 2;
    fox.placeNear(hero.x, hero.y);

    map.enemies.forEach((e, i) => {
      const key = `${map.id}:e${i}`;
      if (persist.defeated.has(key)) return;
      this.enemies.push(new Brumeron(e.x * TILE + TILE / 2, e.y * TILE + TILE - 2, key));
    });
    // Jamais d'impasse : si une lanterne reste à raviver et qu'il n'y a plus de quoi préparer
    // la résine, le sel et l'ambre de la zone réapparaissent.
    const stuck =
      map.lanterns.some((l) => l.restorable && !flags.has(l.flag ?? "lamp_lit")) &&
      inv.resins.resin_light === 0 &&
      !inv.canBrew(recipeOf("resin_light"));

    map.pickups.forEach((p, i) => {
      const key = `${map.id}:p${i}`;
      if (persist.collected.has(key) && !(stuck && (p.kind === "salt" || p.kind === "amber"))) return;
      this.pickups.push(new Pickup(p.x * TILE + TILE / 2, p.y * TILE + TILE - 3, p.kind, key));
    });
    for (const n of map.npcs) this.npcs.push(new Gaspard(n.x * TILE + TILE / 2, n.y * TILE + TILE - 2));
    for (const l of map.lanterns) {
      const flag = l.flag ?? "lamp_lit";
      const lit = l.restorable ? flags.has(flag) : l.role === "great" ? flags.has("great_lit") : l.lit;
      this.lanterns.push(new Lantern(l.id, l.x, l.y, lit, l.restorable, flag, l.role ?? null));
    }
    this.updateCamera(0, true);

    if (import.meta.env.DEV) {
      for (const issue of validateMap(map, assets.tileset)) console.warn("[carte]", issue);
    }
  }

  // ------------------------------------------------------------ tuiles & collisions

  tileNameAt(px: number, py: number): string {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    return this.map.tiles[ty]?.[tx] ?? "water";
  }

  solidAt(px: number, py: number): boolean {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    const t = this.map.tiles[ty]?.[tx];
    if (t === undefined) return true;
    return this.assets.tileset.isSolid(t);
  }

  /** Vrai si le point est dans un mur de Brume encore dressé. */
  private barredAt(px: number, py: number): boolean {
    for (const b of this.map.barriers ?? []) {
      if (flags.has(b.until)) continue;
      if (px >= b.x * TILE && px < (b.x + b.w) * TILE && py >= b.y * TILE && py < (b.y + b.h) * TILE) return true;
    }
    return false;
  }

  /** Brindille et les Brumerons, puis le boss s'il est là. */
  get foes(): Array<Brumeron | Souffleur> {
    return this.boss ? [...this.enemies, this.boss] : this.enemies;
  }

  spawnBoss(): void {
    const a = this.map.arena;
    if (!a || this.boss) return;
    this.boss = new Souffleur(a.boss.x * TILE + TILE / 2, a.boss.y * TILE + TILE - 2);
    this.addFx(this.boss.x, this.boss.y - 20, 60, "rgba(150,120,200,0.9)", 1.1);
  }

  summonBrumerons(x: number, y: number, wave: number): void {
    [-40, 40].forEach((dx, i) => {
      const nx = this.solidAt(x + dx, y) ? x : x + dx;
      this.enemies.push(new Brumeron(nx, y, `${this.map.id}:w${wave}-${i}`));
      this.addFx(nx, y - 8, 18, "rgba(150,120,200,0.8)", 0.5);
    });
  }

  private boxFree(x: number, y: number, hw: number, hh: number, blockNpc: boolean): boolean {
    const l = x - hw;
    const r = x + hw - 0.01;
    const t = y - hh;
    const b = y - 0.01;
    if (this.solidAt(l, t) || this.solidAt(r, t) || this.solidAt(l, b) || this.solidAt(r, b)) return false;
    if (this.barredAt(l, t) || this.barredAt(r, t) || this.barredAt(l, b) || this.barredAt(r, b)) return false;
    if (blockNpc) {
      const box = { x: l, y: t, w: hw * 2, h: hh };
      for (const n of this.npcs) if (overlap(box, n.box())) return false;
    }
    return true;
  }

  /** Déplacement par pas de 4 px max, axes séparés (glisse le long des murs). */
  move(e: Entity, dx: number, dy: number, blockNpc = true): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
    const sx = dx / steps;
    const sy = dy / steps;
    for (let i = 0; i < steps; i++) {
      if (sx !== 0 && this.boxFree(e.x + sx, e.y, e.hw, e.hh, blockNpc)) e.x += sx;
      if (sy !== 0 && this.boxFree(e.x, e.y + sy, e.hw, e.hh, blockNpc)) e.y += sy;
    }
  }

  // ------------------------------------------------------------ requêtes

  nearestLitLantern(x: number, y: number, r: number): Lantern | null {
    let best: Lantern | null = null;
    let bd = r;
    for (const l of this.lanterns) {
      if (!l.lit) continue;
      const d = dist(x, y, l.x, l.y);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
    return best;
  }

  /** Lanterne de l'intrigue à portée (allumée ou non). */
  restorableNear(x: number, y: number, r: number): Lantern | null {
    for (const l of this.lanterns) if (l.restorable && dist(x, y, l.x, l.y) <= r) return l;
    return null;
  }

  nearestInteractable(x: number, y: number): Interactable | null {
    let best: Interactable | null = null;
    let bd = 1e9;
    const consider = (o: Interactable): void => {
      const d = dist(x, y, o.x, o.y);
      if (d <= o.reach && d < bd) {
        bd = d;
        best = o;
      }
    };
    for (const n of this.npcs) consider(n);
    for (const l of this.lanterns) {
      if ((l.restorable && !l.lit) || (l.role === "arena" && !l.lit) || (l.role === "great" && !this.boss)) consider(l);
    }
    return best;
  }

  spawnPickup(kind: Ingredient, x: number, y: number, life: number): void {
    this.pickups.push(new Pickup(x, y, kind, "", life));
  }

  addFx(x: number, y: number, max: number, color: string, dur = 0.6): void {
    this.fx.push({ x, y, max, color, t: 0, dur });
  }

  onFoxSniffed(p: Pickup): void {
    p.revealed = true;
    this.addFx(p.x, p.y - 6, 14, "rgba(255,230,140,0.8)", 0.7);
    if (!flags.has("seen_fox_sniff")) {
      flags.add("seen_fox_sniff");
      this.game.say("fox_sniff");
    }
  }

  // ------------------------------------------------------------ boucle

  update(dt: number): void {
    this.time += dt;
    this.hero.update(dt, this);
    this.fox.update(dt, this);
    for (const n of this.npcs) n.update(dt);
    for (const l of this.lanterns) l.update(dt);
    for (const e of this.enemies) e.update(dt, this);
    this.boss?.update(dt, this);
    for (const p of this.pickups) p.update(dt, this);
    if (this.boss?.dead) {
      this.addFx(this.boss.x, this.boss.y - 20, 90, "rgba(255,210,120,0.9)", 1.4);
      this.boss = null;
      this.game.onBossDown();
    }
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.dur);

    // nettoyage + butin
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i] as Brumeron;
      if (!e.dead) continue;
      this.enemies.splice(i, 1);
      this.persist.defeated.add(e.key);
      Salle.add("brumerons");
      this.addFx(e.x, e.y - 8, 18, "rgba(150,120,200,0.8)", 0.5);
      if (Math.random() < 0.6) {
        const kind = pick<Ingredient>(["salt", "ash", "moss", "amber", "salt", "ash"]);
        this.spawnPickup(kind, e.x, e.y - 2, 14);
      }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i] as Pickup;
      if (!p.dead) continue;
      this.pickups.splice(i, 1);
      if (p.key) this.persist.collected.add(p.key);
    }

    // sorties de zone
    const hx = this.hero.x / TILE;
    const hy = (this.hero.y - 3) / TILE;
    for (const ex of this.map.exits) {
      if (hx >= ex.x && hx < ex.x + ex.w && hy >= ex.y && hy < ex.y + ex.h) {
        this.game.requestZone(ex.to, ex.spawn);
        break;
      }
    }

    // premier contact avec le mur de Brume
    if (!flags.has("seen_mist_wall")) {
      for (const b of this.map.barriers ?? []) {
        if (!flags.has(b.until) && dist(this.hero.x, this.hero.y, b.x * TILE, (b.y + b.h / 2) * TILE) < 26) {
          flags.add("seen_mist_wall");
          this.game.say("mist_wall");
        }
      }
    }

    // première vue d'un Brumeron
    if (!flags.has("seen_brumeron")) {
      for (const e of this.enemies) {
        if (dist(e.x, e.y, this.hero.x, this.hero.y) < 115) {
          flags.add("seen_brumeron");
          this.game.say("brumeron_first");
          break;
        }
      }
    }

    this.prompt = this.hero.hp > 0 ? this.nearestInteractable(this.hero.x, this.hero.y) : null;

    if (this.hero.hp <= 0 && !this.deadReported) {
      this.deadReported = true;
      this.game.onHeroDead();
    }
    this.updateCamera(dt, false);
  }

  private updateCamera(dt: number, snap: boolean): void {
    const mw = this.map.width * TILE;
    const mh = this.map.height * TILE;
    let tx = this.hero.x - VIEW_W / 2;
    let ty = this.hero.y - 14 - VIEW_H / 2;
    tx = mw <= VIEW_W ? (mw - VIEW_W) / 2 : clamp(tx, 0, mw - VIEW_W);
    ty = mh <= VIEW_H ? (mh - VIEW_H) / 2 : clamp(ty, 0, mh - VIEW_H);
    if (snap) {
      this.cam.x = tx;
      this.cam.y = ty;
    } else {
      const k = Math.min(1, 7 * dt);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
    }
  }

  // ------------------------------------------------------------ rendu

  draw(g: CanvasRenderingContext2D): void {
    const cx = Math.round(this.cam.x);
    const cy = Math.round(this.cam.y);
    g.fillStyle = "#05060a";
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.save();
    g.translate(-cx, -cy);

    // tuiles visibles
    const x0 = Math.max(0, Math.floor(cx / TILE));
    const y0 = Math.max(0, Math.floor(cy / TILE));
    const x1 = Math.min(this.map.width - 1, Math.floor((cx + VIEW_W) / TILE));
    const y1 = Math.min(this.map.height - 1, Math.floor((cy + VIEW_H) / TILE));
    for (let ty = y0; ty <= y1; ty++) {
      const row = this.map.tiles[ty];
      if (!row) continue;
      for (let tx = x0; tx <= x1; tx++) this.assets.tileset.draw(g, row[tx] as string, tx * TILE, ty * TILE);
    }

    // entités triées par y
    const list: Entity[] = [this.hero, this.fox, ...this.npcs, ...this.foes, ...this.pickups];
    list.sort((a, b) => a.y - b.y);
    for (const e of list) e.draw(g, this);

    for (const l of this.lanterns) l.draw(g);

    for (const f of this.fx) {
      const k = f.t / f.dur;
      g.globalAlpha = 1 - k;
      g.strokeStyle = f.color;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(Math.round(f.x), Math.round(f.y), f.max * k, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }

    if (this.prompt) this.drawPrompt(g, this.prompt);
    g.restore();

    this.drawDarkness(g, cx, cy);
    this.drawFog(g);

    // le mur de Brume et les sorts du boss restent visibles dans la nuit
    g.save();
    g.translate(-cx, -cy);
    this.drawBarriers(g);
    this.boss?.drawEffects(g);
    g.restore();
  }

  private drawBarriers(g: CanvasRenderingContext2D): void {
    for (const b of this.map.barriers ?? []) {
      if (flags.has(b.until)) continue;
      g.save();
      g.imageSmoothingEnabled = true;
      g.globalAlpha = 0.7;
      for (let i = 0; i < b.h * 3; i++) {
        const x = b.x * TILE - 14 + Math.sin(this.time * 1.3 + i * 2) * 4;
        const y = b.y * TILE - 8 + i * (TILE / 3) + Math.cos(this.time + i) * 2;
        g.drawImage(fogSprite, x, y, 44, 22);
      }
      g.restore();
    }
  }

  private drawPrompt(g: CanvasRenderingContext2D, o: Interactable): void {
    const label = o instanceof Lantern && o.role === "arena" ? `${tr(UI.talk)} : ${tr(UI.relight)}` : tr(UI.talk);
    const x = Math.round(o.x);
    const y = Math.round(o.y - (o instanceof Lantern ? 30 : 40) + Math.sin(this.time * 5));
    g.font = "bold 6px ui-monospace, Consolas, monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const w = g.measureText(label).width + 6;
    g.fillStyle = "rgba(10,12,28,0.85)";
    g.fillRect(Math.round(x - w / 2), y - 5, Math.round(w), 10);
    g.strokeStyle = "#e8c070";
    g.lineWidth = 0.6;
    g.strokeRect(Math.round(x - w / 2) + 0.3, y - 4.7, Math.round(w) - 0.6, 9.4);
    g.fillStyle = "#ffe6a8";
    g.fillText(label, x, y + 0.5);
  }

  private lights(cx: number, cy: number): Light[] {
    const out: Light[] = [];
    out.push({ x: this.hero.x - cx, y: this.hero.y - 12 - cy, r: 58, strength: 0.85 });
    out.push({ x: this.fox.tailX - cx, y: this.fox.y - 8 - cy, r: 40, strength: 0.7 });
    for (const l of this.lanterns) {
      const r = l.lightRadius;
      if (r > 0) out.push({ x: l.x - cx, y: l.y - 12 - cy, r, strength: l.lit ? 1 : 0.5 });
    }
    return out;
  }

  private drawDarkness(g: CanvasRenderingContext2D, cx: number, cy: number): void {
    if (this.map.darkness <= 0) return;
    const lg = lightCanvas.getContext("2d");
    if (!lg) return;
    const [r, gr, b] = hexToRgb(this.map.tint);
    lg.globalCompositeOperation = "source-over";
    lg.clearRect(0, 0, VIEW_W, VIEW_H);
    lg.fillStyle = `rgba(${r},${gr},${b},${this.map.darkness})`;
    lg.fillRect(0, 0, VIEW_W, VIEW_H);
    lg.globalCompositeOperation = "destination-out";
    for (const l of this.lights(cx, cy)) {
      const grad = lg.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
      grad.addColorStop(0, `rgba(0,0,0,${l.strength})`);
      grad.addColorStop(0.55, `rgba(0,0,0,${l.strength * 0.6})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      lg.fillStyle = grad;
      lg.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(lightCanvas, 0, 0);
    g.imageSmoothingEnabled = false;
  }

  private drawFog(g: CanvasRenderingContext2D): void {
    const n = Math.round(this.map.fog * 9);
    if (n <= 0) return;
    g.save();
    g.imageSmoothingEnabled = true;
    for (let i = 0; i < n; i++) {
      const speed = 5 + (i % 3) * 3;
      const x = ((i * 97 + this.time * speed) % (VIEW_W + 200)) - 100;
      const y = (i * 41) % (VIEW_H - 20) + Math.sin(this.time * 0.3 + i) * 6;
      g.globalAlpha = 0.1 + this.map.fog * 0.14;
      g.drawImage(fogSprite, Math.round(x), Math.round(y), 150 + (i % 4) * 30, 66);
    }
    g.restore();
  }
}
