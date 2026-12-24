import { MapBuilder, type MapDef } from "./builder";

// Marais de sel : petite carte 30x20, boue, roseaux, mares, un ponton de planches.

function build(): MapDef {
  const m = new MapBuilder(30, 20, "marsh");

  // Mares
  m.rect(8, 3, 5, 3, "water");
  m.rect(19, 12, 6, 4, "water");
  m.rect(4, 14, 4, 3, "water");
  m.rect(22, 3, 4, 3, "water");

  // Ilots d'herbe
  m.rect(14, 9, 3, 2, "grass");
  m.rect(25, 8, 3, 3, "grass");

  // Ponton d'entrée
  m.rect(1, 9, 12, 2, "planks");

  // Roseaux : bordure et bosquets
  m.border("reed");
  m.scatter("reed", [
    [6, 5], [7, 5], [6, 6], [15, 4], [16, 4], [16, 5], [11, 13], [12, 13], [12, 14], [20, 8], [21, 8], [27, 14],
    [27, 15], [26, 15], [3, 4], [3, 5], [14, 16], [15, 16], [9, 8], [18, 6], [24, 17], [25, 17],
  ]);
  m.scatter("crate", [[26, 9]]);

  // Entrée ouest (perce la bordure)
  m.rect(0, 9, 2, 2, "planks");

  // Lanterne-sœur des roselières, et route du phare au nord-est (barrée par la Brume)
  m.rect(28, 5, 2, 2, "planks");
  m.scatter("reed", [[28, 4], [28, 7]]);
  m.set(24, 7, "lamp");

  return {
    id: "marais_sel",
    width: 30,
    height: 20,
    tiles: m.tiles,
    spawns: {
      from_ambrelune: { x: 3, y: 9 },
      from_phare: { x: 26, y: 5 },
    },
    exits: [
      { x: 0, y: 9, w: 2, h: 2, to: "ambrelune", spawn: "from_marais" },
      { x: 28, y: 5, w: 2, h: 2, to: "phare_nord", spawn: "from_marais" },
    ],
    lanterns: [{ id: "lamp_reeds", x: 24, y: 7, lit: false, restorable: true, flag: "marsh_lamp_lit" }],
    barriers: [{ x: 27, y: 5, w: 1, h: 2, until: "marsh_lamp_lit" }],
    npcs: [],
    enemies: [
      { x: 16, y: 7 },
      { x: 21, y: 17 },
    ],
    pickups: [
      { kind: "moss", x: 10, y: 11 },
      { kind: "ash", x: 27, y: 12 },
      { kind: "moss", x: 5, y: 7 },
      { kind: "salt", x: 14, y: 14 },
      { kind: "salt", x: 20, y: 7 },
      { kind: "amber", x: 17, y: 12 },
      { kind: "amber", x: 27, y: 17 },
    ],
    darkness: 0.5,
    fog: 0.8,
    tint: "#0a2018",
    walkSpeed: { marsh: 0.85 },
  };
}

export const maraisSel: MapDef = build();
