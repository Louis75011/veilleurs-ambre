import type { Assets } from "../core/assets";
import type { Input } from "../core/input";
import type { Renderer } from "../core/renderer";
import { UI, name, tr } from "../core/strings";
import { VIEW_H, VIEW_W, clamp } from "../core/util";
import { audio } from "./audio";
import { type Ingredient, type Inventory, type Resin, RECIPES, recipeFor, recipeOf } from "./inventory";

type Slot = Ingredient | Resin | "cancel";

/** Ordre des 8 emplacements, dans le sens horaire à partir du haut. */
export const SLOTS: readonly Slot[] = ["salt", "ash", "moss", "amber", "resin_light", "resin_slow", "resin_ward", "cancel"];

const DESC: Record<Resin, { fr: string; es: string }> = {
  resin_light: { fr: "Allume ou ravive une lanterne proche", es: "Enciende o aviva una linterna cercana" },
  resin_slow: { fr: "Ralentit les ennemis proches", es: "Ralentiza a los enemigos cercanos" },
  resin_ward: { fr: "Bouclier d'ambre, très court", es: "Escudo de ámbar, muy breve" },
};

export interface RingHost {
  inv: Inventory;
  assets: Assets;
  /** Tente d'utiliser une résine (déjà en stock). null = succès, sinon message d'échec. */
  useResin(r: Resin): string | null;
  /** Vérifie si l'effet serait possible, sans consommer. null = possible. */
  checkResin(r: Resin): string | null;
}

const isResin = (s: Slot): s is Resin => s.startsWith("resin_");
const isIngredient = (s: Slot): s is Ingredient => s === "salt" || s === "ash" || s === "moss" || s === "amber";

export class RingMenu {
  open = false;
  /** 0..1, ouverture animée (temps réel). */
  t = 0;
  selected = -1;
  private mortar: Ingredient[] = [];
  private msg = { text: "", color: "#fff", t: 0 };
  private shake = 0;
  private cx = VIEW_W / 2;
  private cy = VIEW_H / 2;
  private clock = 0;

  openAt(screenX: number, screenY: number): void {
    this.open = true;
    this.cx = clamp(screenX, 62, VIEW_W - 62);
    this.cy = clamp(screenY, 66, VIEW_H - 62);
    this.selected = -1;
    this.mortar = [];
    this.msg.t = 0;
    audio.sfx("ring_open");
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.mortar = [];
    audio.sfx("ring_open");
  }

  private say(text: string, color = "#ffffff"): void {
    this.msg = { text, color, t: 2 };
  }

  private deny(text: string): void {
    this.shake = 0.25;
    this.say(text, "#ff9a8a");
  }

  update(rdt: number, input: Input, host: RingHost, accept = true): void {
    this.clock += rdt;
    this.t = clamp(this.t + (this.open ? rdt * 7 : -rdt * 9), 0, 1);
    this.shake = Math.max(0, this.shake - rdt);
    this.msg.t = Math.max(0, this.msg.t - rdt);
    if (!this.open || !accept) return;

    if (input.pressed("cancel") || input.pressed("ring")) {
      this.close();
      return;
    }

    // sélection à la direction
    const d = input.dir();
    if (d.x !== 0 || d.y !== 0) {
      const a = Math.atan2(d.y, d.x);
      this.setSel(((Math.round((a + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8);
    }
    // ... ou à la souris
    if (input.mouse.moved && input.mouse.inside) {
      const dx = input.mouse.x - this.cx;
      const dy = input.mouse.y - this.cy;
      if (Math.hypot(dx, dy) > 10) {
        const a = Math.atan2(dy, dx);
        this.setSel(((Math.round((a + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8);
      }
    }

    if ((input.pressed("confirm") || input.mouse.clicked) && this.selected >= 0) this.confirm(host);
  }

  private setSel(i: number): void {
    if (i !== this.selected) {
      this.selected = i;
      audio.sfx("ring_select");
    }
  }

  private confirm(host: RingHost): void {
    const slot = SLOTS[this.selected];
    if (!slot) return;
    const inv = host.inv;
    if (slot === "cancel") {
      this.close();
      return;
    }
    if (isIngredient(slot)) {
      const already = this.mortar.filter((m) => m === slot).length;
      if (inv.ingredients[slot] - already < 1) return this.deny(tr(UI.missing));
      this.mortar.push(slot);
      audio.sfx("ring_select");
      if (this.mortar.length === 2) {
        const [a, b] = this.mortar as [Ingredient, Ingredient];
        this.mortar = [];
        const rec = recipeFor(a, b);
        if (rec && inv.brew(rec)) {
          this.say(`${tr(UI.brewed)} : ${name(rec.resin)}`, "#ffe28a");
          audio.sfx("lamp");
        } else {
          this.deny(tr(UI.inert));
        }
      }
      return;
    }
    if (isResin(slot)) {
      const stock = inv.resins[slot] > 0;
      const rec = recipeOf(slot);
      if (!stock && !inv.canBrew(rec)) return this.deny(tr(UI.missing));
      const why = host.checkResin(slot);
      if (why) return this.deny(why);
      if (!stock) inv.brew(rec); // préparation à la volée
      const fail = host.useResin(slot);
      if (fail) {
        this.deny(fail);
        return;
      }
      this.close();
    }
  }

  draw(r: Renderer, host: RingHost): void {
    if (this.t <= 0.01) return;
    const g = r.ctx;
    const e = this.t * this.t * (3 - 2 * this.t);
    g.fillStyle = `rgba(4,6,20,${0.5 * e})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const sh = this.shake > 0 ? Math.sin(this.clock * 80) * 2 : 0;
    const cx = this.cx + sh;
    const cy = this.cy;
    const R = 38 * e;

    // anneau décoratif
    g.strokeStyle = `rgba(232,184,96,${0.5 * e})`;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = `rgba(10,12,32,${0.55 * e})`;
    g.beginPath();
    g.arc(cx, cy, Math.max(0, R - 12), 0, Math.PI * 2);
    g.fill();

    g.save();
    g.globalAlpha = e;
    SLOTS.forEach((slot, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 4;
      const sx = cx + Math.cos(a) * R;
      const sy = cy + Math.sin(a) * R;
      const sel = i === this.selected;
      const count = isIngredient(slot) ? host.inv.ingredients[slot] : isResin(slot) ? host.inv.resins[slot] : 1;
      const can = isResin(slot) ? count > 0 || host.inv.canBrew(recipeOf(slot)) : count > 0;
      const rad = sel ? 13 : 11;
      g.fillStyle = sel ? "rgba(40,34,20,0.95)" : "rgba(14,16,36,0.92)";
      g.beginPath();
      g.arc(sx, sy, rad, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = sel ? "#ffd27a" : "rgba(232,184,96,0.45)";
      g.lineWidth = sel ? 1.5 : 0.8;
      g.stroke();
      if (sel) host.assets.icons.draw(g, "sel", this.clock, sx, sy, { anchor: "center", size: 30 });
      g.globalAlpha = e * (can || slot === "cancel" ? 1 : 0.4);
      if (slot === "cancel") {
        r.text("x", sx, sy - 4, { size: 9, color: "#ffb0a0", align: "center", bold: true });
      } else {
        host.assets.icons.draw(g, slot, this.clock, sx, sy, { anchor: "center", size: sel ? 20 : 18 });
      }
      g.globalAlpha = e;
      if (slot !== "cancel") {
        r.text(String(count), sx + 7, sy + 3, { size: 6, color: isResin(slot) ? "#ffe28a" : "#ffffff", bold: true, align: "center" });
      }
    });
    g.restore();

    // mortier central
    r.text(tr(UI.mortar), cx, cy - 9, { size: 5, color: "#b8a888", align: "center", alpha: e });
    for (let k = 0; k < 2; k++) {
      const mx = cx - 7 + k * 14;
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.beginPath();
      g.arc(mx, cy + 2, 5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(232,184,96,0.6)";
      g.lineWidth = 0.7;
      g.stroke();
      const ing = this.mortar[k];
      if (ing) host.assets.icons.draw(g, ing, 0, mx, cy + 2, { anchor: "center", size: 9 });
    }

    // légende
    const sel = this.selected >= 0 ? SLOTS[this.selected] : undefined;
    let title = "";
    let sub = "";
    if (sel === "cancel") title = tr(UI.cancel);
    else if (sel) {
      title = name(sel);
      if (isResin(sel)) {
        const rec = recipeOf(sel);
        sub = `${name(rec.a)} + ${name(rec.b)}  -  ${tr(DESC[sel])}`;
      } else {
        const names = RECIPES.filter((q) => q.a === sel || q.b === sel).map((q) => `${name(q.a === sel ? q.b : q.a)} -> ${name(q.resin)}`);
        sub = names.join("   ");
      }
    }
    if (title) r.text(title, VIEW_W / 2, 6, { size: 8, color: "#ffe6a8", bold: true, align: "center", alpha: e });
    if (sub) r.text(sub, VIEW_W / 2, 17, { size: 6, color: "#d8d0b8", align: "center", alpha: e });
    if (this.msg.t > 0) {
      r.text(this.msg.text, VIEW_W / 2, VIEW_H - 24, {
        size: 8,
        color: this.msg.color,
        bold: true,
        align: "center",
        alpha: Math.min(1, this.msg.t),
      });
    }
    r.text(tr(UI.ringHint), VIEW_W / 2, VIEW_H - 10, { size: 5, color: "#a8a8c0", align: "center", alpha: e });
  }
}
