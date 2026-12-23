import type { Assets } from "../core/assets";
import type { Renderer } from "../core/renderer";
import { UI, ZONE_NAMES, i18n, tr } from "../core/strings";
import { VIEW_H, VIEW_W } from "../core/util";
import type { Hero } from "../entities/hero";
import { INGREDIENTS, type Inventory, RESINS } from "./inventory";

interface Toast {
  text: string;
  color: string;
  t: number;
}

// Cœur 7x6 en pixel-art
const HEART = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];

export class Hud {
  private toasts: Toast[] = [];
  private banner = { text: "", t: 0 };
  private hint = 14;

  toast(text: string, color = "#ffffff"): void {
    this.toasts.push({ text, color, t: 2.2 });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  zoneBanner(zone: string): void {
    const p = ZONE_NAMES[zone];
    this.banner = { text: p ? tr(p) : zone, t: 3 };
  }

  update(dt: number): void {
    for (const t of this.toasts) t.t -= dt;
    this.toasts = this.toasts.filter((t) => t.t > 0);
    this.banner.t = Math.max(0, this.banner.t - dt);
    this.hint = Math.max(0, this.hint - dt);
  }

  draw(r: Renderer, hero: Hero, inv: Inventory, assets: Assets, showControls: boolean): void {
    const g = r.ctx;
    // cœurs
    for (let i = 0; i < hero.maxHp; i++) {
      const full = i < hero.hp;
      const x = Math.max(6, r.corner) + i * 9;
      const y = 6;
      for (let row = 0; row < HEART.length; row++) {
        const line = HEART[row] as string;
        for (let col = 0; col < line.length; col++) {
          if (line[col] !== "1") continue;
          g.fillStyle = full ? (row < 2 && col < 3 ? "#ff8a8a" : "#e03a4a") : "#3a2a3a";
          g.fillRect(x + col, y + row, 1, 1);
        }
      }
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(x, y + HEART.length, 7, 1);
    }

    // ingrédients et résines
    let x = VIEW_W - (document.body.classList.contains("tact-on") ? Math.max(6, r.corner) : 6);
    const y = 4;
    const items = [...RESINS.filter((k) => inv.resins[k] > 0).map((k) => ({ k, n: inv.resins[k] })), ...INGREDIENTS.map((k) => ({ k, n: inv.ingredients[k] })).reverse()];
    // affichage de droite à gauche : résines (si stock), puis ambre, mousse, cendre, sel
    for (const it of items) {
      x -= 22;
      g.fillStyle = "rgba(8,10,26,0.7)";
      g.fillRect(x, y, 20, 12);
      assets.icons.draw(g, it.k, 0, x + 6, y + 6, { anchor: "center", size: 10 });
      r.text(String(it.n), x + 18, y + 2, { size: 7, bold: true, align: "right", color: it.n > 0 ? "#ffffff" : "#80808a" });
    }

    // langue
    r.text(tr(UI.langHint), VIEW_W - 5, VIEW_H - 10, { size: 5, color: "#9a9ab0", align: "right" });
    r.text(i18n.lang.toUpperCase(), VIEW_W - 5, VIEW_H - 18, { size: 7, color: "#e8c070", align: "right", bold: true });

    if (showControls && this.hint > 0) {
      r.text(tr(UI.controls), VIEW_W / 2, VIEW_H - 10, { size: 5, color: "#d0d0e0", align: "center", alpha: Math.min(1, this.hint) });
    }

    // bannière de zone
    if (this.banner.t > 0) {
      const a = Math.min(1, this.banner.t, 3 - this.banner.t + 0.2);
      r.text(this.banner.text, VIEW_W / 2, 26, { size: 12, color: "#ffe6a8", bold: true, align: "center", alpha: clampA(a) });
    }

    // toasts
    this.toasts.forEach((t, i) => {
      r.text(t.text, VIEW_W / 2, 44 + i * 9, { size: 7, color: t.color, bold: true, align: "center", alpha: Math.min(1, t.t) });
    });
  }
}

const clampA = (a: number): number => Math.max(0, Math.min(1, a));
