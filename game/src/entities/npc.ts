import { flags } from "../core/flags";
import type { World } from "../world";
import { Entity, type Interactable, drawShadow } from "./entity";

/** Gaspard, vieux passeur d'Ambrelune. */
export class Gaspard extends Entity implements Interactable {
  reach = 30;
  private t = Math.random() * 5;

  constructor(x: number, y: number) {
    super(x, y);
    this.hw = 6;
    this.hh = 5;
  }

  /** Choisit le dialogue selon la progression. */
  interact(w: World): void {
    if (flags.has("ending_done")) {
      w.game.say("npc_gaspard_end");
    } else if (flags.has("lamp_lit") && !flags.has("ferry_ready")) {
      w.game.say("npc_gaspard_lamp_done", () => flags.add("ferry_ready"));
    } else if (flags.has("met_gaspard")) {
      w.game.say("npc_gaspard_after");
    } else {
      w.game.say("npc_gaspard_intro", () => flags.add("met_gaspard"));
    }
  }

  update(dt: number): void {
    this.t += dt;
  }

  draw(g: CanvasRenderingContext2D, w: World): void {
    drawShadow(g, this.x, this.y, 8);
    w.assets.gaspard.draw(g, "idle", this.t, this.x, this.y);
    if (!flags.has("met_gaspard") || (flags.has("lamp_lit") && !flags.has("ferry_ready"))) {
      const bob = Math.sin(this.t * 4) * 1.2;
      g.fillStyle = "#ffd866";
      g.font = "bold 8px ui-monospace, Consolas, monospace";
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.fillText("!", Math.round(this.x), Math.round(this.y - w.assets.gaspard.frameH - 2 + bob));
    }
  }
}
