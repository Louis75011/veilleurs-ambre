import { Game } from "./game";

const canvas = document.getElementById("game");
if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Canvas #game introuvable");

const game = new Game(canvas);
game
  .boot()
  .then(() => game.run())
  .catch((err: unknown) => {
    console.error("Échec du démarrage", err);
  });

// Service worker (version en ligne d'abord, cache en secours hors connexion), seulement en production.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  });
}

if (import.meta.env.DEV) {
  // pratique pour déboguer depuis la console
  (window as unknown as { game: Game }).game = game;
}
