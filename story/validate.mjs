#!/usr/bin/env node
// Validation des dialogues FR/ES de « Veilleurs d'Ambre ». Sans dépendance.
// Usage (depuis la racine du projet) : node story/validate.mjs
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = {
  fr: resolve(ROOT, "game/src/data/dialogues_fr.json"),
  es: resolve(ROOT, "game/src/data/dialogues_es.json"),
};

const MAX_LINE = 90;
const REQUIRED_IDS = [
  "intro_hero", "npc_gaspard_intro", "npc_gaspard_after", "fox_sniff", "fox_wait",
  "brumeron_first", "ring_tutorial", "zone_marais_sel_enter", "lamp_weak", "lamp_restored",
];
// Flags du contrat + flags ajoutés (documentés dans story/bible.md).
const CONTRACT_FLAGS = ["intro_done", "met_gaspard", "seen_brumeron", "lamp_lit"];
const EXTRA_FLAGS = [
  "ring_seen", "gaspard_mist_told", "marais_entered", "ferry_ready",
  "marsh_lamp_lit", "memory_pole", "memory_coffee", "memory_night",
];
const KNOWN_FLAGS = new Set([...CONTRACT_FLAGS, ...EXTRA_FLAGS]);
const BASE_SPEAKERS = new Set(["hero", "fox", "gaspard", "narrator"]);
const SPEAKER_RE = /^[a-z][a-z0-9_]*$/;
// Nœuds appelés directement par le moteur (non atteignables via un `next`).
const ENTRY_BONUS = new Set([
  "npc_gaspard_lamp_done", "npc_gaspard_end", "hero_idle_1", "hero_idle_2", "hero_idle_3",
  "mist_wall", "marsh_lamp_weak", "marsh_lamp_restored", "zone_phare_enter",
  "souffleur_appears", "souffleur_falls", "great_dormant", "great_choice", "great_after",
]);

const errors = [];
const err = (lang, msg) => errors.push(`[${lang}] ${msg}`);

function load(lang) {
  let raw;
  try {
    raw = readFileSync(FILES[lang], "utf8");
  } catch (e) {
    err(lang, `fichier illisible : ${FILES[lang]} (${e.message})`);
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    err(lang, `JSON invalide : ${e.message}`);
    return null;
  }
}

const arr = (v) => (Array.isArray(v) ? v : []);
const same = (a, b) => JSON.stringify(arr(a)) === JSON.stringify(arr(b));

function checkFlags(lang, where, flags) {
  if (flags === undefined) return;
  if (!Array.isArray(flags)) return err(lang, `${where} : flags doit être un tableau`);
  for (const f of flags) {
    if (typeof f !== "string" || !KNOWN_FLAGS.has(f)) err(lang, `${where} : flag inconnu « ${f} »`);
  }
}

function checkFile(lang, data) {
  if (!data || typeof data !== "object") return err(lang, "racine : objet attendu");
  if (!data.meta || data.meta.lang !== lang) err(lang, `meta.lang doit valoir « ${lang} »`);
  if (!data.meta || data.meta.version !== 1) err(lang, "meta.version doit valoir 1");
  const d = data.dialogues;
  if (!d || typeof d !== "object") return err(lang, "dialogues : objet attendu");

  for (const id of REQUIRED_IDS) if (!d[id]) err(lang, `id obligatoire manquant : ${id}`);

  const referenced = new Set();
  for (const [key, node] of Object.entries(d)) {
    const w = `nœud ${key}`;
    if (node.id !== key) err(lang, `${w} : id « ${node.id} » différent de la clé`);
    if (!Array.isArray(node.lines) || node.lines.length === 0) {
      err(lang, `${w} : lines vide ou absent`);
      continue;
    }
    node.lines.forEach((l, i) => {
      const lw = `${w} ligne ${i + 1}`;
      if (typeof l.text !== "string" || !l.text.trim()) return err(lang, `${lw} : texte vide`);
      const len = [...l.text].length;
      if (len > MAX_LINE) err(lang, `${lw} : ${len} caractères (> ${MAX_LINE}) « ${l.text} »`);
      if (typeof l.speaker !== "string" || !SPEAKER_RE.test(l.speaker)) {
        err(lang, `${lw} : speaker invalide « ${l.speaker} »`);
      } else if (!BASE_SPEAKERS.has(l.speaker)) {
        // Speaker additionnel autorisé (id en minuscules) : simple avertissement informatif.
      }
    });
    if (node.choices && node.next) err(lang, `${w} : choices ET next ne peuvent coexister`);
    if (node.choices !== undefined && (!Array.isArray(node.choices) || node.choices.length === 0)) {
      err(lang, `${w} : choices doit être un tableau non vide`);
    }
    checkFlags(lang, `${w}.requires`, node.requires);
    checkFlags(lang, `${w}.set`, node.set);
    if (node.next !== undefined) {
      referenced.add(node.next);
      if (!d[node.next]) err(lang, `${w} : next → « ${node.next} » inexistant`);
    }
    arr(node.choices).forEach((c, i) => {
      const cw = `${w} choix ${i + 1}`;
      if (typeof c.text !== "string" || !c.text.trim()) err(lang, `${cw} : texte vide`);
      else if ([...c.text].length > MAX_LINE) err(lang, `${cw} : texte > ${MAX_LINE} caractères`);
      if (typeof c.next !== "string") err(lang, `${cw} : next manquant`);
      else {
        referenced.add(c.next);
        if (!d[c.next]) err(lang, `${cw} : next → « ${c.next} » inexistant`);
      }
      checkFlags(lang, `${cw}.requires`, c.requires);
      checkFlags(lang, `${cw}.set`, c.set);
    });
  }

  // Contraintes de contrat sur des ids précis.
  const intro = d.intro_hero;
  if (intro) {
    const sets = new Set([...arr(intro.set), ...arr(intro.choices).flatMap((c) => arr(c.set))]);
    if (!sets.has("intro_done")) err(lang, "intro_hero doit poser intro_done");
  }
  const gi = d.npc_gaspard_intro;
  if (gi) {
    if (!arr(gi.set).includes("met_gaspard")) err(lang, "npc_gaspard_intro doit poser met_gaspard");
    if (arr(gi.choices).length < 2) err(lang, "npc_gaspard_intro doit contenir au moins 2 choix");
  }
  if (d.npc_gaspard_after && !arr(d.npc_gaspard_after.requires).includes("met_gaspard")) {
    err(lang, "npc_gaspard_after doit requérir met_gaspard");
  }
  if (d.brumeron_first && !arr(d.brumeron_first.set).includes("seen_brumeron")) {
    err(lang, "brumeron_first doit poser seen_brumeron");
  }
  if (d.lamp_restored && !arr(d.lamp_restored.set).includes("lamp_lit")) {
    err(lang, "lamp_restored doit poser lamp_lit");
  }

  // Nœuds orphelins : ni obligatoires, ni points d'entrée bonus, ni référencés.
  for (const key of Object.keys(d)) {
    if (!REQUIRED_IDS.includes(key) && !ENTRY_BONUS.has(key) && !referenced.has(key)) {
      err(lang, `nœud orphelin (jamais référencé) : ${key}`);
    }
  }
}

function checkParity(fr, es) {
  const a = fr.dialogues, b = es.dialogues;
  const ia = Object.keys(a), ib = Object.keys(b);
  for (const id of ia) if (!b[id]) errors.push(`[parité] id présent en FR seulement : ${id}`);
  for (const id of ib) if (!a[id]) errors.push(`[parité] id présent en ES seulement : ${id}`);
  for (const id of ia) {
    const x = a[id], y = b[id];
    if (!y) continue;
    const p = (m) => errors.push(`[parité] ${id} : ${m}`);
    if (x.lines.length !== y.lines.length) p(`nombre de lignes ${x.lines.length} (fr) ≠ ${y.lines.length} (es)`);
    else x.lines.forEach((l, i) => { if (l.speaker !== y.lines[i].speaker) p(`ligne ${i + 1} : speaker ${l.speaker} ≠ ${y.lines[i].speaker}`); });
    if (x.next !== y.next) p(`next « ${x.next} » ≠ « ${y.next} »`);
    if (!same(x.set, y.set)) p("set différent");
    if (!same(x.requires, y.requires)) p("requires différent");
    const cx = arr(x.choices), cy = arr(y.choices);
    if (cx.length !== cy.length) p(`nombre de choix ${cx.length} ≠ ${cy.length}`);
    else cx.forEach((c, i) => {
      if (c.next !== cy[i].next) p(`choix ${i + 1} : next différent`);
      if (!same(c.set, cy[i].set)) p(`choix ${i + 1} : set différent`);
      if (!same(c.requires, cy[i].requires)) p(`choix ${i + 1} : requires différent`);
    });
  }
}

const fr = load("fr");
const es = load("es");
if (fr) checkFile("fr", fr);
if (es) checkFile("es", es);
if (fr && es && fr.dialogues && es.dialogues) checkParity(fr, es);

if (errors.length) {
  console.error(`ÉCHEC : ${errors.length} problème(s)`);
  for (const e of errors) console.error(" - " + e);
  process.exit(1);
}
const n = Object.keys(fr.dialogues).length;
const lines = Object.values(fr.dialogues).reduce((s, x) => s + x.lines.length, 0);
console.log(`OK : ${n} nœuds, ${lines} répliques par langue, FR et ES alignés, lignes ≤ ${MAX_LINE} car.`);
