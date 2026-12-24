import { MapBuilder, type MapDef } from "./builder";

// Phare Nord : falaise battue, 32x24. Le sentier arrive de l'ouest, l'esplanade ronde porte
// le phare, la Grande Lanterne et les trois lanternes du combat.

function build(): MapDef {
  const m = new MapBuilder(32, 24, "water");

  // Sentier de falaise
  m.rect(0, 9, 13, 8, "grass");
  m.rect(0, 12, 13, 2, "stone");
  m.rect(3, 7, 6, 2, "grass");
  m.rect(4, 17, 7, 3, "grass");
  m.rect(4, 20, 7, 1, "sand");

  // Esplanade, coins rognés
  m.rect(12, 3, 18, 18, "grass");
  m.rect(13, 4, 16, 16, "stone");
  m.rect(13, 4, 2, 2, "grass");
  m.rect(27, 4, 2, 2, "grass");
  m.rect(13, 18, 2, 2, "grass");
  m.rect(27, 18, 2, 2, "grass");
  m.rect(12, 12, 1, 2, "stone");

  // Le phare
  m.rect(19, 0, 5, 2, "roof");
  m.rect(19, 2, 5, 3, "wall");
  m.set(21, 4, "door");

  // Grande Lanterne et lanternes du combat
  m.scatter("lamp", [[21, 6], [15, 8], [27, 8], [21, 18]]);

  // Caisses et débris du chantier
  m.scatter("crate", [[17, 5], [18, 5], [25, 5], [5, 10], [10, 15]]);

  return {
    id: "phare_nord",
    width: 32,
    height: 24,
    tiles: m.tiles,
    spawns: {
      from_marais: { x: 3, y: 12 },
    },
    exits: [{ x: 0, y: 12, w: 2, h: 2, to: "marais_sel", spawn: "from_phare" }],
    lanterns: [
      { id: "great", x: 21, y: 6, lit: false, restorable: false, role: "great" },
      { id: "arena_w", x: 15, y: 8, lit: true, restorable: false, role: "arena" },
      { id: "arena_e", x: 27, y: 8, lit: true, restorable: false, role: "arena" },
      { id: "arena_s", x: 21, y: 18, lit: true, restorable: false, role: "arena" },
    ],
    npcs: [],
    enemies: [
      { x: 6, y: 8 },
      { x: 8, y: 18 },
      { x: 10, y: 10 },
    ],
    pickups: [
      { kind: "salt", x: 4, y: 19 },
      { kind: "salt", x: 14, y: 16 },
      { kind: "ash", x: 7, y: 7 },
      { kind: "ash", x: 28, y: 15 },
      { kind: "moss", x: 10, y: 19 },
      { kind: "moss", x: 13, y: 8 },
      { kind: "amber", x: 5, y: 15 },
      { kind: "amber", x: 28, y: 11 },
    ],
    darkness: 0.55,
    fog: 0.6,
    tint: "#0c0c2c",
    walkSpeed: {},
    arena: { x: 13, y: 4, w: 16, h: 16, boss: { x: 21, y: 11 } },
  };
}

export const phareNord: MapDef = build();
