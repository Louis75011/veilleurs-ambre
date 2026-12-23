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
  demo: { fr: "Démonstration : deux zones", es: "Demostración: dos zonas" },
} satisfies Record<string, Pair>;

interface StepText { title: string; text: string; ok?: string }

/** Bulles « Comment jouer », montrées au premier départ puis depuis le menu Pause. */
export const GUIDE: Record<Lang, readonly StepText[]> = {
  fr: [
    { title: "Orso et sa perche", text: "ZQSD ou les flèches pour marcher (stick à la manette). Espace (A) agit, parle et frappe." },
    { title: "L'anneau d'alchimie", text: "E ou Maj (X) ouvre l'anneau : le temps ralentit, choisissez deux ingrédients ou une résine. Sel et ambre ravivent une lanterne." },
    { title: "Brindille", text: "La renarde flaire les ingrédients cachés et mord la Brume. F (Y) lui demande d'attendre ou de suivre." },
    { title: "Pause et réglages", text: "Échap (Start) : volumes, difficulté, commandes, retour à la salle. L change la langue." },
  ],
  es: [
    { title: "Orso y su pértiga", text: "WASD o las flechas para andar (stick en el mando). Espacio (A) actúa, habla y golpea." },
    { title: "El anillo de alquimia", text: "E o Mayús (X) abre el anillo: el tiempo se ralentiza, elige dos ingredientes o una resina. Sal y ámbar avivan una linterna." },
    { title: "Brindille", text: "La zorra olfatea ingredientes ocultos y muerde la Bruma. F (Y) le pide que espere o que te siga." },
    { title: "Pausa y ajustes", text: "Esc (Start): volúmenes, dificultad, controles, volver a la sala. L cambia el idioma." },
  ],
};

/** Fin de la démonstration : lanterne ravivée et marais de sel atteint. */
export const DEMO_END: Record<Lang, readonly StepText[]> = {
  fr: [
    { title: "Une lanterne de plus", text: "Derrière Orso, le port d'Ambrelune luit de nouveau. Devant lui, le marais de sel, et la Brume qui recule d'un pas." },
    { title: "Lux in tenebris lucet", text: "« La lumière luit dans les ténèbres » (Jean, 1). Orso n'a jamais su le latin, mais il a passé sa vie à le dire avec une perche." },
    { title: "Fin de la démonstration", text: "La route du phare du nord s'ouvrira plus tard. Vous pouvez continuer à explorer le port et le marais.", ok: "Continuer" },
  ],
  es: [
    { title: "Una linterna más", text: "Detrás de Orso, el puerto de Ambrelune vuelve a brillar. Delante, la marisma de sal, y la Bruma que retrocede un paso." },
    { title: "Lux in tenebris lucet", text: "«La luz brilla en las tinieblas» (Juan, 1). Orso nunca supo latín, pero pasó la vida diciéndolo con una pértiga." },
    { title: "Fin de la demostración", text: "El camino del faro del norte se abrirá más adelante. Puedes seguir explorando el puerto y la marisma.", ok: "Continuar" },
  ],
};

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
