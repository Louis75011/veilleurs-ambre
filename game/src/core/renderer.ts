import { VIEW_H, VIEW_W } from "./util";

const FONT = `ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace`;

export interface TextOpts {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  shadow?: string | null;
  bold?: boolean;
  italic?: boolean;
  alpha?: number;
}

/**
 * Canvas plein écran, résolution logique 320x180 mise à l'échelle entière.
 * Tout se dessine en coordonnées logiques (transform), le texte reste net car vectoriel.
 */
export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  scale = 1;
  ox = 0;
  oy = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D indisponible");
    this.ctx = ctx;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    this.canvas.width = w;
    this.canvas.height = h;
    this.scale = Math.max(1, Math.floor(Math.min(w / VIEW_W, h / VIEW_H)));
    this.ox = Math.floor((w - VIEW_W * this.scale) / 2);
    this.oy = Math.floor((h - VIEW_H * this.scale) / 2);
  }

  begin(): void {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#05060a";
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy);
    g.save();
    g.beginPath();
    g.rect(0, 0, VIEW_W, VIEW_H);
    g.clip();
    g.imageSmoothingEnabled = false;
  }

  end(): void {
    this.ctx.restore();
  }

  /** Position client (souris) -> coordonnées logiques. */
  toLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / Math.max(1, rect.width);
    const px = (clientX - rect.left) * dpr;
    const py = (clientY - rect.top) * dpr;
    return { x: (px - this.ox) / this.scale, y: (py - this.oy) / this.scale };
  }

  private setFont(o: TextOpts): void {
    const size = o.size ?? 8;
    this.ctx.font = `${o.italic ? "italic " : ""}${o.bold ? "bold " : ""}${size}px ${FONT}`;
  }

  measure(str: string, o: TextOpts = {}): number {
    this.setFont(o);
    return this.ctx.measureText(str).width;
  }

  text(str: string, x: number, y: number, o: TextOpts = {}): void {
    const g = this.ctx;
    this.setFont(o);
    g.textAlign = o.align ?? "left";
    g.textBaseline = o.baseline ?? "top";
    const prev = g.globalAlpha;
    if (o.alpha !== undefined) g.globalAlpha = prev * o.alpha;
    const shadow = o.shadow === undefined ? "#000000" : o.shadow;
    if (shadow) {
      g.fillStyle = shadow;
      const d = Math.max(0.6, (o.size ?? 8) * 0.1);
      g.fillText(str, x + d, y + d);
    }
    g.fillStyle = o.color ?? "#ffffff";
    g.fillText(str, x, y);
    g.globalAlpha = prev;
  }

  /** Découpe un texte en lignes selon la largeur disponible. */
  wrap(str: string, maxW: number, o: TextOpts = {}): string[] {
    this.setFont(o);
    const out: string[] = [];
    for (const para of str.split("\n")) {
      const words = para.split(/\s+/).filter((w) => w.length > 0);
      let line = "";
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (line && this.ctx.measureText(test).width > maxW) {
          out.push(line);
          line = w;
        } else {
          line = test;
        }
      }
      out.push(line);
    }
    return out;
  }
}
