import type { AnimDef, SpriteSheetDef, TileSetDef } from "../types";
import { DEFAULT_SOLID, SPRITE_STYLES, drawPlaceholderSprite, makePlaceholderTile } from "./placeholders";
import { TILE } from "./util";

export function assetUrl(rel: string): string {
  return `${import.meta.env.BASE_URL}assets/${rel}`;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) return null;
    return JSON.parse(await res.text()) as T;
  } catch {
    return null;
  }
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// ---------------------------------------------------------------- Sprites

export interface DrawOpts {
  anchor?: "bottom" | "center";
  flip?: boolean;
  alpha?: number;
  /** pour les icônes : taille cible (côté du carré) */
  size?: number;
}

const SHEET_JSON: Record<string, string> = {
  hero: "hero/hero.json",
  fox: "companion/fox.json",
  brumeron: "enemies/brumeron.json",
  npc_gaspard: "npc/gaspard.json",
  souffleur: "enemies/souffleur.json",
  ring_icons: "ui/ring.json",
};

function validDef(d: unknown): d is SpriteSheetDef {
  if (!d || typeof d !== "object") return false;
  const o = d as Partial<SpriteSheetDef>;
  return (
    typeof o.frameW === "number" &&
    typeof o.frameH === "number" &&
    o.frameW > 0 &&
    o.frameH > 0 &&
    typeof o.file === "string" &&
    !!o.animations &&
    typeof o.animations === "object"
  );
}

export class SpriteSheet {
  constructor(
    readonly id: string,
    readonly def: SpriteSheetDef | null,
    readonly image: HTMLImageElement | null,
  ) {}

  get ready(): boolean {
    return !!this.def && !!this.image;
  }

  get frameW(): number {
    return this.def?.frameW ?? SPRITE_STYLES[this.id]?.w ?? 24;
  }

  get frameH(): number {
    return this.def?.frameH ?? SPRITE_STYLES[this.id]?.h ?? 24;
  }

  has(anim: string): boolean {
    return !!this.def?.animations[anim];
  }

  /** Résout une animation, avec repli (walk_x -> idle_x -> idle -> première). */
  resolve(anim: string): AnimDef | null {
    const anims = this.def?.animations;
    if (!anims) return null;
    const direct = anims[anim];
    if (direct && direct.frames.length > 0) return direct;
    const dir = /_(up|down|left|right)$/.exec(anim)?.[0] ?? "";
    for (const k of [`idle${dir}`, "idle_down", "idle"]) {
      const a = anims[k];
      if (a && a.frames.length > 0) return a;
    }
    for (const a of Object.values(anims)) if (a.frames.length > 0) return a;
    return null;
  }

  /** Durée (s) d'une animation. */
  duration(anim: string): number {
    const a = this.resolve(anim);
    return a ? a.frames.length / Math.max(1, a.fps) : 0.3;
  }

  draw(g: CanvasRenderingContext2D, anim: string, t: number, x: number, y: number, o: DrawOpts = {}): void {
    const anchor = o.anchor ?? "bottom";
    const fw = this.frameW;
    const fh = this.frameH;
    const k = o.size ? o.size / Math.max(fw, fh) : 1;
    const dw = fw * k;
    const dh = fh * k;
    const a = this.image ? this.resolve(anim) : null;
    if (!this.image || !a) {
      drawPlaceholderSprite(g, { id: this.id, anim, x, y, w: dw, h: dh, anchor, alpha: o.alpha });
      return;
    }
    const n = a.frames.length;
    const fi = a.loop ? Math.floor(t * a.fps) % n : Math.min(Math.floor(t * a.fps), n - 1);
    const cell = a.frames[Math.max(0, fi)] ?? 0;
    const cols = Math.max(1, Math.floor(this.image.naturalWidth / fw));
    const sx = (cell % cols) * fw;
    const sy = Math.floor(cell / cols) * fh;
    if (sy + fh > this.image.naturalHeight) {
      drawPlaceholderSprite(g, { id: this.id, anim, x, y, w: dw, h: dh, anchor, alpha: o.alpha });
      return;
    }
    const left = Math.round(x - dw / 2);
    const top = Math.round(anchor === "bottom" ? y - dh : y - dh / 2);
    const prev = g.globalAlpha;
    if (o.alpha !== undefined) g.globalAlpha = prev * o.alpha;
    if (o.flip) {
      g.save();
      g.translate(left + dw, top);
      g.scale(-1, 1);
      g.drawImage(this.image, sx, sy, fw, fh, 0, 0, dw, dh);
      g.restore();
    } else {
      g.drawImage(this.image, sx, sy, fw, fh, left, top, dw, dh);
    }
    g.globalAlpha = prev;
  }
}

const sheetCache = new Map<string, Promise<SpriteSheet>>();

/** Charge une feuille de sprites ; ne rejette jamais (repli : placeholder). */
export function loadSheet(id: string): Promise<SpriteSheet> {
  let p = sheetCache.get(id);
  if (!p) {
    p = (async () => {
      const rel = SHEET_JSON[id] ?? `${id}/${id}.json`;
      const raw = await fetchJson<unknown>(assetUrl(rel));
      if (!validDef(raw)) return new SpriteSheet(id, null, null);
      const img = await loadImage(assetUrl(raw.file));
      return new SpriteSheet(id, raw, img);
    })().catch(() => new SpriteSheet(id, null, null));
    sheetCache.set(id, p);
  }
  return p;
}

// ---------------------------------------------------------------- Tileset

export class Tileset {
  private placeholders = new Map<string, HTMLCanvasElement>();

  constructor(
    readonly def: TileSetDef | null,
    readonly image: HTMLImageElement | null,
  ) {}

  get ready(): boolean {
    return !!this.def && !!this.image;
  }

  isSolid(name: string): boolean {
    const d = this.def?.tiles[name];
    if (d) return !!d.solid;
    return DEFAULT_SOLID.has(name);
  }

  draw(g: CanvasRenderingContext2D, name: string, x: number, y: number): void {
    const d = this.def?.tiles[name];
    if (d && this.image && this.def) {
      const ts = this.def.tileSize || TILE;
      const cols = Math.max(1, this.def.columns || Math.floor(this.image.naturalWidth / ts));
      const sx = (d.index % cols) * ts;
      const sy = Math.floor(d.index / cols) * ts;
      if (sy + ts <= this.image.naturalHeight) {
        g.drawImage(this.image, sx, sy, ts, ts, x, y, TILE, TILE);
        return;
      }
    }
    let c = this.placeholders.get(name);
    if (!c) {
      c = makePlaceholderTile(name, TILE);
      this.placeholders.set(name, c);
    }
    g.drawImage(c, x, y);
  }
}

export async function loadTileset(): Promise<Tileset> {
  try {
    const def = await fetchJson<TileSetDef>(assetUrl("tiles/tileset.json"));
    if (!def || typeof def.tileSize !== "number" || !def.tiles || typeof def.tiles !== "object") return new Tileset(null, null);
    const img = await loadImage(assetUrl("tiles/tileset.png"));
    return new Tileset(def, img);
  } catch {
    return new Tileset(null, null);
  }
}

export interface Assets {
  hero: SpriteSheet;
  fox: SpriteSheet;
  brumeron: SpriteSheet;
  gaspard: SpriteSheet;
  souffleur: SpriteSheet;
  icons: SpriteSheet;
  tileset: Tileset;
}

export async function loadAssets(): Promise<Assets> {
  const [hero, fox, brumeron, gaspard, souffleur, icons, tileset] = await Promise.all([
    loadSheet("hero"),
    loadSheet("fox"),
    loadSheet("brumeron"),
    loadSheet("npc_gaspard"),
    loadSheet("souffleur"),
    loadSheet("ring_icons"),
    loadTileset(),
  ]);
  return { hero, fox, brumeron, gaspard, souffleur, icons, tileset };
}
