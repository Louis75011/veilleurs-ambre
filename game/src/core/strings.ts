import type { Lang } from "../types";
import { loadSavedLang, saveLang } from "./flags";

// Chaînes d'interface (hors narration, qui vit dans data/dialogues_*.json).

type Pair = { fr: string; es: string };

export const UI = {
  title: { fr: "VEILLEURS D'AMBRE", es: "GUARDIANES DEL ÁMBAR" },
  press: { fr: "Appuyez sur une touche", es: "Pulsa una tecla" },
  hub: { fr: "Salle de jeux", es: "Sala de juegos" },
  controls: {
    fr: "ZQSD/flèches : bouger   Espace : agir   E/Maj : anneau   F : compagnon   L : langue",
    es: "ZQSD/flechas: mover   Espacio: actuar   E/Mayús: anillo   F: compañera   L: idioma",
  },
  langHint: { fr: "[L] FR/ES", es: "[L] ES/FR" },
  gameover: { fr: "Orso est tombé...", es: "Orso ha caído..." },
  respawn: { fr: "Appuyez sur une touche pour revenir au quai", es: "Pulsa una tecla para volver al muelle" },
  talk: { fr: "Espace", es: "Espacio" },
  noLantern: { fr: "Aucune lanterne à portée", es: "Ninguna linterna al alcance" },
  lampAlready: { fr: "Cette lanterne brille déjà", es: "Esta linterna ya brilla" },
  noEnemy: { fr: "Aucun ennemi proche", es: "Ningún enemigo cerca" },
  missing: { fr: "Ingrédients manquants", es: "Faltan ingredientes" },
  inert: { fr: "Mélange inerte", es: "Mezcla inerte" },
  brewed: { fr: "Résine préparée", es: "Resina preparada" },
  slowed: { fr: "Les Brumerons ralentissent", es: "Los Brumerones se ralentizan" },
  warded: { fr: "Garde d'ambre", es: "Guardia de ámbar" },
  foxWait: { fr: "Brindille attend", es: "Brindille espera" },
  foxFollow: { fr: "Brindille te suit", es: "Brindille te sigue" },
  cancel: { fr: "Fermer", es: "Cerrar" },
  mortar: { fr: "Mortier", es: "Mortero" },
  ringHint: {
    fr: "Direction/souris : choisir   Espace/clic : valider   E/Échap : fermer",
    es: "Dirección/ratón: elegir   Espacio/clic: validar   E/Esc: cerrar",
  },
  hp: { fr: "PV", es: "PV" },
} satisfies Record<string, Pair>;

export const ZONE_NAMES: Record<string, Pair> = {
  ambrelune: { fr: "Ambrelune", es: "Ambrelune" },
  marais_sel: { fr: "Marais de Sel", es: "Marisma de Sal" },
};

export const NAMES: Record<string, Pair> = {
  salt: { fr: "Sel", es: "Sal" },
  ash: { fr: "Cendre", es: "Ceniza" },
  moss: { fr: "Mousse", es: "Musgo" },
  amber: { fr: "Ambre", es: "Ámbar" },
  resin_light: { fr: "Résine de lumière", es: "Resina de luz" },
  resin_slow: { fr: "Résine de lenteur", es: "Resina de lentitud" },
  resin_ward: { fr: "Résine de garde", es: "Resina de guardia" },
};

export const i18n = {
  lang: loadSavedLang() as Lang,
  listeners: [] as Array<(l: Lang) => void>,
  set(l: Lang): void {
    if (l === this.lang) return;
    this.lang = l;
    saveLang(l);
    for (const cb of this.listeners) cb(l);
  },
  toggle(): void {
    this.set(this.lang === "fr" ? "es" : "fr");
  },
  onChange(cb: (l: Lang) => void): void {
    this.listeners.push(cb);
  },
};

export function tr(p: Pair): string {
  return p[i18n.lang];
}

export function name(id: string): string {
  const p = NAMES[id];
  return p ? tr(p) : id;
}
