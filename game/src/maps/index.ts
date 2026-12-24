import type { Tileset } from "../core/assets";
import { ambrelune } from "./ambrelune";
import type { MapDef } from "./builder";
import { maraisSel } from "./marais_sel";
import { phareNord } from "./phare_nord";

export const MAPS: Record<string, MapDef> = {
  ambrelune,
  marais_sel: maraisSel,
  phare_nord: phareNord,
};

export function getMap(zone: string): MapDef {
  const m = MAPS[zone];
  if (!m) throw new Error(`Zone inconnue : ${zone}`);
  return m;
}

/** Contrôle de cohérence (dev) : entités sur tuiles libres et accessibles depuis le spawn. */
export function validateMap(map: MapDef, tileset: Tileset): string[] {
  const issues: string[] = [];
  const solid = (x: number, y: number): boolean => {
    const t = map.tiles[y]?.[x];
    return t === undefined || tileset.isSolid(t);
  };
  const first = Object.values(map.spawns)[0];
  if (!first) return [`${map.id}: aucun spawn`];
  const seen = new Set<string>();
  const queue: Array<[number, number]> = [[first.x, first.y]];
  seen.add(`${first.x},${first.y}`);
  while (queue.length) {
    const [cx, cy] = queue.shift() as [number, number];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      const k = `${nx},${ny}`;
      if (seen.has(k) || solid(nx, ny)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  const check = (label: string, x: number, y: number): void => {
    if (solid(x, y)) issues.push(`${map.id}: ${label} (${x},${y}) sur une tuile solide`);
    else if (!seen.has(`${x},${y}`)) issues.push(`${map.id}: ${label} (${x},${y}) inaccessible`);
  };
  for (const [n, s] of Object.entries(map.spawns)) check(`spawn ${n}`, s.x, s.y);
  map.enemies.forEach((e, i) => check(`ennemi ${i}`, e.x, e.y));
  map.pickups.forEach((p, i) => check(`ramassable ${i}`, p.x, p.y));
  map.npcs.forEach((n) => check(`pnj ${n.id}`, n.x, n.y));
  map.exits.forEach((e, i) => check(`sortie ${i}`, e.x, e.y));
  return issues;
}
