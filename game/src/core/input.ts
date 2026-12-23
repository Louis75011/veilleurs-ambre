import type { Renderer } from "./renderer";

export type Action = "up" | "down" | "left" | "right" | "confirm" | "cancel" | "ring" | "lang" | "wait" | "fullscreen" | "hub";

/** Touches lues par position physique (e.code) : KeyW est Z sur un clavier AZERTY, KeyA est Q. */
const BIND: Record<Action, readonly string[]> = {
  fullscreen: ["F10", "pad10"],
  hub: ["KeyG", "pad8"],
  up: ["ArrowUp", "KeyW", "padUp"],
  down: ["ArrowDown", "KeyS", "padDown"],
  left: ["ArrowLeft", "KeyA", "padLeft"],
  right: ["ArrowRight", "KeyD", "padRight"],
  confirm: ["Space", "Enter", "NumpadEnter", "pad0"],
  cancel: ["Escape", "pad1"],
  ring: ["ShiftLeft", "ShiftRight", "KeyE", "pad2", "pad7"],
  lang: ["KeyL", "pad4", "pad5"],
  wait: ["KeyF", "pad3"],
};

const PREVENT = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"]);

export class Input {
  private down = new Set<string>();
  private just = new Set<string>();
  private padPrev = new Set<string>();
  private anyJust = false;
  mouse = { x: 0, y: 0, moved: false, clicked: false, inside: false };
  private mouseClient = { x: 0, y: 0 };

  attach(canvas: HTMLCanvasElement): void {
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (PREVENT.has(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.just.add(e.code);
        this.anyJust = true;
      }
      this.down.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.down.delete(e.code);
      if (e.key === "Shift") {
        this.down.delete("ShiftLeft");
        this.down.delete("ShiftRight");
      }
    });
    window.addEventListener("blur", () => this.down.clear());
    canvas.addEventListener("mousemove", (e) => {
      this.mouseClient = { x: e.clientX, y: e.clientY };
      this.mouse.moved = true;
      this.mouse.inside = true;
    });
    canvas.addEventListener("mouseleave", () => {
      this.mouse.inside = false;
    });
    canvas.addEventListener("mousedown", (e) => {
      this.mouseClient = { x: e.clientX, y: e.clientY };
      this.mouse.clicked = true;
      this.anyJust = true;
      canvas.focus();
    });
  }

  /** À appeler en début de frame : gamepad + position souris logique. */
  poll(r: Renderer): void {
    const p = r.toLogical(this.mouseClient.x, this.mouseClient.y);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.pollPad();
  }

  private pollPad(): void {
    const pads = typeof navigator.getGamepads === "function" ? navigator.getGamepads() : [];
    const now = new Set<string>();
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (ay < -0.5) now.add("padUp");
      if (ay > 0.5) now.add("padDown");
      if (ax < -0.5) now.add("padLeft");
      if (ax > 0.5) now.add("padRight");
      pad.buttons.forEach((b, i) => {
        if (!b.pressed) return;
        if (i === 12) now.add("padUp");
        else if (i === 13) now.add("padDown");
        else if (i === 14) now.add("padLeft");
        else if (i === 15) now.add("padRight");
        else now.add(`pad${i}`);
      });
    }
    for (const n of now) {
      this.down.add(n);
      if (!this.padPrev.has(n)) {
        this.just.add(n);
        this.anyJust = true;
      }
    }
    for (const n of this.padPrev) if (!now.has(n)) this.down.delete(n);
    this.padPrev = now;
  }

  /** Oublie les touches tenues (menu commun ouvert : leur relâchement ne nous parvient pas toujours). */
  release(): void {
    this.down.clear();
  }

  endFrame(): void {
    this.just.clear();
    this.anyJust = false;
    this.mouse.moved = false;
    this.mouse.clicked = false;
  }

  isDown(a: Action): boolean {
    return BIND[a].some((n) => this.down.has(n));
  }

  pressed(a: Action): boolean {
    return BIND[a].some((n) => this.just.has(n));
  }

  /** N'importe quelle touche / clic (écrans titre, game over). */
  anyPressed(): boolean {
    return this.anyJust;
  }

  /** Vecteur de direction (non normalisé, -1..1). */
  dir(): { x: number; y: number } {
    return {
      x: (this.isDown("right") ? 1 : 0) - (this.isDown("left") ? 1 : 0),
      y: (this.isDown("down") ? 1 : 0) - (this.isDown("up") ? 1 : 0),
    };
  }
}
