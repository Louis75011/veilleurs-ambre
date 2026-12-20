import { MapBuilder, type MapDef } from "./builder";

// Ambrelune : port de sel, 40x28 tuiles. Mer au sud et à l'ouest, rue de pierre,
// maisons, une lanterne à restaurer sur la place, sortie est vers le marais de sel.

function build(): MapDef {
  const m = new MapBuilder(40, 28, "grass");

  // Mer (sud + ouest) et plage
  m.rect(0, 23, 40, 5, "water");
  m.rect(0, 0, 2, 28, "water");
  m.rect(2, 21, 38, 2, "sand");

  // Bordure nord et est (roseaux) ; l'est sera percé par la piste du marais
  m.rect(2, 0, 38, 1, "reed");
  m.rect(39, 0, 1, 23, "reed");

  // Rues de pierre : grande rue est-ouest, rue nord-sud jusqu'au quai, place
  m.rect(2, 13, 33, 2, "stone");
  m.rect(18, 4, 2, 19, "stone");
  m.rect(16, 11, 6, 6, "stone");

  // Quai (planches) qui avance dans la mer
  m.rect(15, 19, 4, 8, "planks");
  m.scatter("crate", [[18, 24], [18, 25]]);

  // Maisons au nord de la grand-rue (portes côté rue)
  const h1 = m.house(4, 8, 5);
  const h2 = m.house(11, 7, 5);
  const h3 = m.house(24, 8, 6);
  m.house(31, 9, 5);
  for (const h of [h1, h2, h3]) m.rect(h.doorX, h.doorY + 1, 1, 12 - h.doorY, "stone");

  // Maisons au sud de la grand-rue (portes côté plage)
  const h5 = m.house(5, 16, 5);
  const h6 = m.house(24, 16, 6);
  const h7 = m.house(32, 17, 5);
  for (const h of [h5, h6, h7]) m.set(h.doorX, h.doorY + 1, "stone");

  // Quelques caisses de port
  m.scatter("crate", [[12, 21], [13, 21], [26, 21], [23, 12]]);

  // Lanternes (tuile lamp, solide) : leur logique est dans les entités
  m.scatter("lamp", [[21, 12], [10, 12], [28, 15], [14, 21]]);

  // Piste du marais, à l'est : marais + roseaux de part et d'autre
  m.rect(34, 13, 6, 2, "marsh");
  m.rect(34, 12, 5, 1, "reed");
  m.rect(34, 15, 5, 1, "reed");
  m.rect(36, 11, 3, 1, "reed");
  m.rect(36, 16, 3, 1, "reed");

  return {
    id: "ambrelune",
    width: 40,
    height: 28,
    tiles: m.tiles,
    spawns: {
      start: { x: 16, y: 21 },
      from_marais: { x: 36, y: 13 },
    },
    exits: [{ x: 38, y: 13, w: 2, h: 2, to: "marais_sel", spawn: "from_ambrelune" }],
    lanterns: [
      { id: "lamp_main", x: 21, y: 12, lit: false, restorable: true },
      { id: "lamp_w", x: 10, y: 12, lit: true, restorable: false },
      { id: "lamp_e", x: 28, y: 15, lit: true, restorable: false },
      { id: "lamp_quay", x: 14, y: 21, lit: true, restorable: false },
    ],
    npcs: [{ id: "gaspard", x: 16, y: 15 }],
    enemies: [
      { x: 8, y: 15 },
      { x: 29, y: 21 },
      { x: 31, y: 6 },
    ],
    pickups: [
      { kind: "salt", x: 7, y: 22 },
      { kind: "salt", x: 22, y: 22 },
      { kind: "ash", x: 22, y: 5 },
      { kind: "moss", x: 3, y: 6 },
      { kind: "moss", x: 37, y: 8 },
      { kind: "amber", x: 35, y: 22 },
      { kind: "amber", x: 3, y: 12 },
    ],
    darkness: 0.4,
    fog: 0.25,
    tint: "#0a1030",
    walkSpeed: {},
  };
}

export const ambrelune: MapDef = build();
