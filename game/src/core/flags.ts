const KEY = "veilleurs-ambre/flags/v1";
const LANG_KEY = "veilleurs-ambre/lang/v1";

/** Ensemble de flags de progression, persistant (mémoire + localStorage). */
class Flags {
  private set = new Set<string>();

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const arr: unknown = JSON.parse(raw);
        if (Array.isArray(arr)) for (const f of arr) if (typeof f === "string") this.set.add(f);
      }
    } catch {
      /* stockage indisponible : on reste en mémoire */
    }
  }

  has(f: string): boolean {
    return this.set.has(f);
  }

  /** Vrai si tous les flags de la liste sont posés (liste vide/absente => vrai). */
  all(list?: readonly string[]): boolean {
    return !list || list.every((f) => this.set.has(f));
  }

  add(f: string): void {
    if (this.set.has(f)) return;
    this.set.add(f);
    this.save();
  }

  addAll(list?: readonly string[]): void {
    if (!list) return;
    for (const f of list) this.set.add(f);
    this.save();
  }

  clear(): void {
    this.set.clear();
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify([...this.set]));
    } catch {
      /* ignore */
    }
  }
}

export const flags = new Flags();

export function loadSavedLang(): "fr" | "es" {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === "es" || v === "fr") return v;
  } catch {
    /* ignore */
  }
  const nav = (navigator.language || "fr").toLowerCase();
  return nav.startsWith("es") ? "es" : "fr";
}

export function saveLang(l: "fr" | "es"): void {
  try {
    localStorage.setItem(LANG_KEY, l);
  } catch {
    /* ignore */
  }
}
