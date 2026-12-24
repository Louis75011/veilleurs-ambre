/**
 * Pont vers socle.js, intro.js et tactile.js (fichiers communs de la salle de jeux, chargés par index.html avant le jeu).
 * Sans eux, le jeu tourne quand même : tout retombe sur des valeurs sûres.
 */
import { HUB_URL } from "../version";

export type Level = "facile" | "normal" | "difficile";
export interface Step { title: string; text: string; ok?: string }

interface SalleGlobal {
  init(options: Record<string, unknown>): void;
  isOpen(): boolean;
  goPortal(): void;
  difficulty(): Level;
  guide(steps?: readonly Step[]): Promise<unknown>;
  firstGuide(key?: string, steps?: readonly Step[]): Promise<unknown>;
  add(name: string, amount?: number): number;
  stat(name: string, fallback?: number): number;
}
interface Globals {
  Salle?: SalleGlobal;
  SalleIntro?: { active(): boolean };
  Tactile?: { init(options: Record<string, unknown>): void };
}

const g = window as unknown as Globals;

/** Effet de la difficulté : cœurs d'Orso, résistance des Brumerons et du Souffleur (relue à chaque entrée de zone). */
export const LEVELS: Record<Level, { hearts: number; brumeron: number; boss: number }> = {
  facile: { hearts: 7, brumeron: 2, boss: 18 },
  normal: { hearts: 5, brumeron: 3, boss: 28 },
  difficile: { hearts: 3, brumeron: 4, boss: 38 },
};

export const Salle = {
  init(options: Record<string, unknown>): void {
    g.Salle?.init(options);
  },
  touch(options: Record<string, unknown>): void {
    g.Tactile?.init(options);
  },
  /** Vrai tant qu'un écran commun (ouverture, pause, bulles) couvre le jeu. */
  busy(): boolean {
    return (g.SalleIntro?.active() ?? false) || (g.Salle?.isOpen() ?? false);
  },
  goPortal(): void {
    if (g.Salle) g.Salle.goPortal();
    else window.location.href = HUB_URL;
  },
  difficulty(): Level {
    return g.Salle?.difficulty() ?? "normal";
  },
  guide(steps: readonly Step[]): void {
    void g.Salle?.guide(steps);
  },
  firstGuide(key: string, steps: readonly Step[]): void {
    void g.Salle?.firstGuide(key, steps);
  },
  add(name: string): void {
    g.Salle?.add(name);
  },
  stat(name: string): number {
    return g.Salle?.stat(name, 0) ?? 0;
  },
};
