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

if (import.meta.env.DEV) {
  // pratique pour déboguer depuis la console
  (window as unknown as { game: Game }).game = game;
}
