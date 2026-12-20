// Déclarations minimales pour vite.config.ts (évite d'ajouter @types/node).
declare module "node:fs" {
  export function existsSync(path: string): boolean;
  export function statSync(path: string): { isFile(): boolean };
  export function createReadStream(path: string): unknown;
  export function cpSync(src: string, dest: string, opts?: { recursive?: boolean }): void;
}
declare module "node:path" {
  export function resolve(...parts: string[]): string;
  export function join(...parts: string[]): string;
  export function extname(p: string): string;
  export const sep: string;
}
declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
declare const process: { cwd(): string };
