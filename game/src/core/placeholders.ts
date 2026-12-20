import { hash2 } from "./util";

// Tout ce qui sert quand un asset est absent : tuiles procédurales et sprites « boîte + nom ».

export const TILE_BASE: Record<string, string> = {
  water: "#2b5f93",
  sand: "#d9c58b",
  grass: "#4e8a3a",
  planks: "#8d5e2e",
  stone: "#8a8b96",
  wall: "#7a5a44",
  roof: "#a23a30",
  door: "#7a5a44",
  marsh: "#4a6a50",
  reed: "#4a6a50",
  lamp: "#8a8b96",
  crate: "#8d5e2e",
};

/** Solidité par défaut (contrat CLAUDE.md) quand tileset.json est absent. */
export const DEFAULT_SOLID = new Set(["water", "wall", "roof", "reed", "lamp", "crate"]);

type G = CanvasRenderingContext2D;

function px(g: G, x: number, y: number, color: string, w = 1, h = 1): void {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function speckle(g: G, name: string, colors: string[], count: number, size: number): void {
  for (let i = 0; i < count; i++) {
    const x = Math.floor(hash2(i, 1, name.length) * size);
    const y = Math.floor(hash2(i, 2, name.length) * size);
    px(g, x, y, colors[i % colors.length] as string);
  }
}

function paint(g: G, name: string, s: number): void {
  const base = TILE_BASE[name];
  if (!base) {
    // inconnu : damier magenta
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) px(g, x * 8, y * 8, (x + y) % 2 ? "#ff00ff" : "#220022", 8, 8);
    return;
  }
  px(g, 0, 0, base, s, s);
  switch (name) {
    case "water":
      for (const [y, o] of [[3, 2], [9, 8], [14, 0]] as const) {
        px(g, o, y, "#4d86bd", 5, 1);
        px(g, o + 7, y + 1, "#1f4a78", 3, 1);
      }
      break;
    case "sand":
      speckle(g, name, ["#c4ae72", "#e8d8a3", "#b89f62"], 18, s);
      break;
    case "grass":
      speckle(g, name, ["#3f7430", "#6aa650", "#3a6a2c"], 20, s);
      px(g, 4, 10, "#6aa650", 1, 2);
      px(g, 11, 4, "#3f7430", 1, 2);
      break;
    case "planks":
      for (const y of [0, 5, 10, 15]) px(g, 0, y, "#5e3b18", s, 1);
      for (let r = 0; r < 3; r++) px(g, 3 + ((r * 7) % 9), 1 + r * 5, "#a87a42", 4, 3);
      px(g, 1, 2, "#3b230c");
      px(g, 14, 7, "#3b230c");
      px(g, 1, 12, "#3b230c");
      break;
    case "stone":
      px(g, 0, 0, "#6b6c78", s, 1);
      px(g, 0, 8, "#6b6c78", s, 1);
      for (const [x, y] of [[0, 0], [8, 0], [4, 8], [12, 8]] as const) px(g, x, y, "#6b6c78", 1, 8);
      speckle(g, name, ["#9c9da8", "#7a7b86"], 10, s);
      break;
    case "wall":
      for (const y of [0, 5, 10, 15]) px(g, 0, y, "#4a3526", s, 1);
      for (let r = 0; r < 3; r++) for (const o of [(r % 2) * 4, 8 + (r % 2) * 4]) px(g, o % 16, 1 + r * 5, "#4a3526", 1, 4);
      break;
    case "roof":
      for (let y = 0; y < 16; y += 4) {
        px(g, 0, y + 3, "#6b2019", s, 1);
        for (let x = (y / 4) % 2 ? 2 : 0; x < 16; x += 4) px(g, x, y, "#c45548", 2, 1);
      }
      break;
    case "door":
      px(g, 3, 1, "#2a180b", 10, 15);
      px(g, 4, 2, "#5c3a1c", 8, 14);
      px(g, 8, 2, "#2a180b", 1, 14);
      px(g, 10, 9, "#e8c860", 1, 2);
      break;
    case "marsh":
      speckle(g, name, ["#3d5a44", "#5b7d5f"], 14, s);
      px(g, 3, 9, "#35505e", 4, 2);
      px(g, 10, 3, "#35505e", 3, 2);
      break;
    case "reed":
      speckle(g, name, ["#3d5a44"], 8, s);
      for (const x of [3, 7, 11]) {
        px(g, x, 3, "#9ab84a", 1, 12);
        px(g, x, 1, "#7a5a2a", 1, 3);
        px(g, x + 1, 6, "#6f9a3a", 1, 6);
      }
      break;
    case "lamp":
      speckle(g, name, ["#9c9da8", "#7a7b86"], 8, s);
      px(g, 7, 7, "#2b2b33", 2, 9);
      px(g, 5, 2, "#2b2b33", 6, 6);
      px(g, 6, 3, "#e8a93a", 4, 4);
      px(g, 7, 4, "#fff1b0", 2, 2);
      px(g, 5, 1, "#2b2b33", 6, 1);
      break;
    case "crate":
      px(g, 1, 1, "#a07640", 14, 14);
      px(g, 1, 1, "#5e3f1c", 14, 1);
      px(g, 1, 14, "#5e3f1c", 14, 1);
      px(g, 1, 1, "#5e3f1c", 1, 14);
      px(g, 14, 1, "#5e3f1c", 1, 14);
      for (let i = 2; i < 14; i++) {
        px(g, i, i, "#7a5428");
        px(g, 15 - i, i, "#7a5428");
      }
      break;
    default:
      break;
  }
}

export function makePlaceholderTile(name: string, size = 16): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) paint(g, name, size);
  return c;
}

// ---- Sprites ----

export interface PlaceholderStyle {
  color: string;
  w: number;
  h: number;
  label: string;
}

export const SPRITE_STYLES: Record<string, PlaceholderStyle> = {
  hero: { color: "#4a7bd0", w: 24, h: 32, label: "hero" },
  fox: { color: "#e8883a", w: 24, h: 20, label: "fox" },
  brumeron: { color: "#7c5a9c", w: 24, h: 24, label: "brumeron" },
  npc_gaspard: { color: "#5aa05a", w: 24, h: 32, label: "gaspard" },
  ring_icons: { color: "#caa84a", w: 24, h: 24, label: "icon" },
};

const ICON_COLORS: Record<string, string> = {
  sel: "#ffffff",
  salt: "#e8e8f0",
  ash: "#8a8a90",
  moss: "#5aa05a",
  amber: "#e8a93a",
  resin_light: "#ffe28a",
  resin_slow: "#6ab0e0",
  resin_ward: "#b080e0",
};

export interface PlaceholderDraw {
  id: string;
  anim: string;
  x: number; // ancrage
  y: number;
  w: number;
  h: number;
  anchor: "bottom" | "center";
  alpha?: number | undefined;
}

export function drawPlaceholderSprite(g: G, d: PlaceholderDraw): void {
  const style = SPRITE_STYLES[d.id];
  const prevA = g.globalAlpha;
  if (d.alpha !== undefined) g.globalAlpha = prevA * d.alpha;
  const left = Math.round(d.x - d.w / 2);
  const top = Math.round(d.anchor === "bottom" ? d.y - d.h : d.y - d.h / 2);

  if (d.id === "ring_icons") {
    const color = ICON_COLORS[d.anim] ?? style?.color ?? "#caa84a";
    const cx = left + d.w / 2;
    const cy = top + d.h / 2;
    const r = Math.min(d.w, d.h) / 2 - 1;
    if (d.anim === "sel") {
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
    } else {
      g.fillStyle = color;
      g.beginPath();
      g.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#1a1a22";
      g.lineWidth = 1;
      g.stroke();
      if (d.anim.startsWith("resin")) {
        g.fillStyle = "#1a1a22";
        g.fillRect(cx - 1, cy - r * 0.95, 2, 3);
      }
    }
    g.globalAlpha = prevA;
    return;
  }

  const color = style?.color ?? "#cc44aa";
  g.fillStyle = color;
  g.fillRect(left, top, d.w, d.h);
  g.strokeStyle = "rgba(0,0,0,0.6)";
  g.lineWidth = 1;
  g.strokeRect(left + 0.5, top + 0.5, d.w - 1, d.h - 1);
  g.fillStyle = "rgba(255,255,255,0.25)";
  g.fillRect(left + 1, top + 1, d.w - 2, 3);
  // marque de direction
  const dirm = /_(up|down|left|right)$/.exec(d.anim)?.[1];
  g.fillStyle = "#ffffff";
  const cx = left + d.w / 2;
  const cy = top + d.h / 2;
  if (dirm === "up") g.fillRect(cx - 2, top + 5, 4, 2);
  else if (dirm === "down") g.fillRect(cx - 2, top + d.h - 7, 4, 2);
  else if (dirm === "left") g.fillRect(left + 3, cy - 1, 2, 4);
  else if (dirm === "right") g.fillRect(left + d.w - 5, cy - 1, 2, 4);
  // nom
  g.font = "bold 5px ui-monospace, Consolas, monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#000";
  g.fillText(style?.label ?? d.id, cx + 0.4, cy + 0.4);
  g.fillStyle = "#fff";
  g.fillText(style?.label ?? d.id, cx, cy);
  g.globalAlpha = prevA;
}
