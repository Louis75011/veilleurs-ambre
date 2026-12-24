import { flags } from "../core/flags";
import type { Input } from "../core/input";
import type { Renderer } from "../core/renderer";
import { i18n } from "../core/strings";
import { VIEW_H, VIEW_W } from "../core/util";
import type { DialogueChoice, DialogueFile, DialogueLine, DialogueNode, Lang } from "../types";
import { audio } from "./audio";

// Les fichiers de données appartiennent à l'agent Narration. Le glob ne plante pas s'ils n'existent pas encore.
const LOADERS = import.meta.glob<DialogueFile>("../data/dialogues_*.json", { import: "default" });

const SPEAKERS: Record<string, { name: string; color: string }> = {
  hero: { name: "Orso", color: "#8ec7ff" },
  fox: { name: "Brindille", color: "#ffb060" },
  gaspard: { name: "Gaspard", color: "#9be08a" },
  eusebe: { name: "Eusèbe", color: "#ffd27a" },
  abbe: { name: "Un abbé de passage", color: "#d8c8ff" },
  narrator: { name: "", color: "#cfcfcf" },
};

const LINES_PER_PAGE = 3;
const CPS = 48; // caractères par seconde

interface Queued {
  id: string;
  onEnd?: (() => void) | undefined;
}

function speakerInfo(id: string): { name: string; color: string } {
  const s = SPEAKERS[id];
  if (s) return id === "abbe" && i18n.lang === "es" ? { ...s, name: "Un abad de paso" } : s;
  return { name: id ? id.charAt(0).toUpperCase() + id.slice(1) : "", color: "#e0e0e0" };
}

export class DialogueSystem {
  private files = new Map<Lang, DialogueFile | null>();
  private loading = new Map<Lang, Promise<void>>();
  private queue: Queued[] = [];
  private onEnd: (() => void) | undefined;

  active = false;
  private nodeId = "";
  private node: DialogueNode | null = null;
  private lineIdx = 0;
  private pages: string[] = [];
  private pageIdx = 0;
  private typed = 0;
  private talkAcc = 0;
  private dirtyPages = true;
  private choices: DialogueChoice[] = [];
  private showingChoices = false;
  private choiceIdx = 0;
  private blink = 0;

  constructor() {
    i18n.onChange((l) => {
      void this.ensure(l).then(() => this.refreshLang());
    });
  }

  /** Charge un fichier de langue (silencieux si absent ou invalide). */
  ensure(lang: Lang): Promise<void> {
    let p = this.loading.get(lang);
    if (!p) {
      p = (async () => {
        const key = Object.keys(LOADERS).find((k) => k.endsWith(`dialogues_${lang}.json`));
        const loader = key ? LOADERS[key] : undefined;
        if (!loader) {
          this.files.set(lang, null);
          return;
        }
        try {
          const f = await loader();
          this.files.set(lang, f && typeof f === "object" && f.dialogues ? f : null);
        } catch {
          this.files.set(lang, null);
        }
      })();
      this.loading.set(lang, p);
    }
    return p;
  }

  async preloadAll(): Promise<void> {
    await Promise.all([this.ensure("fr"), this.ensure("es")]);
  }

  has(id: string): boolean {
    return !!this.files.get(i18n.lang)?.dialogues[id];
  }

  private getNode(id: string): DialogueNode {
    const n = this.files.get(i18n.lang)?.dialogues[id];
    if (n) return n;
    return { id, lines: [{ speaker: "narrator", text: `[?${id}]` }] };
  }

  /** Lance un dialogue (mis en file si un autre est en cours). */
  start(id: string, onEnd?: () => void): void {
    if (this.active) {
      this.queue.push({ id, onEnd });
      return;
    }
    const raw = this.files.get(i18n.lang)?.dialogues[id];
    if (raw && !flags.all(raw.requires)) {
      onEnd?.();
      return;
    }
    this.onEnd = onEnd;
    this.active = true;
    this.enterNode(id);
  }

  private enterNode(id: string): void {
    this.nodeId = id;
    this.node = this.getNode(id);
    this.lineIdx = 0;
    this.showingChoices = false;
    this.choices = [];
    this.beginLine();
  }

  private line(): DialogueLine {
    return this.node?.lines[this.lineIdx] ?? { speaker: "narrator", text: "" };
  }

  private beginLine(): void {
    this.pageIdx = 0;
    this.typed = 0;
    this.pages = [];
    this.dirtyPages = true;
  }

  private computePages(r: Renderer): void {
    const l = this.line();
    const italic = l.speaker === "fox";
    const lines = r.wrap(l.text, VIEW_W - 16 - 14, { size: 7, italic });
    this.pages = [];
    for (let i = 0; i < lines.length; i += LINES_PER_PAGE) this.pages.push(lines.slice(i, i + LINES_PER_PAGE).join("\n"));
    if (this.pages.length === 0) this.pages.push("");
    this.pageIdx = Math.min(this.pageIdx, this.pages.length - 1);
    this.dirtyPages = false;
  }

  private refreshLang(): void {
    if (!this.active || !this.node) return;
    const fresh = this.getNode(this.nodeId);
    this.node = fresh;
    this.lineIdx = Math.min(this.lineIdx, Math.max(0, fresh.lines.length - 1));
    const wasChoices = this.showingChoices;
    this.dirtyPages = true;
    this.typed = 9999; // texte déjà lu : on l'affiche en entier
    if (wasChoices) this.openChoices();
  }

  private finishNode(): void {
    const node = this.node;
    if (!node) return this.end();
    flags.addAll(node.set);
    const avail = (node.choices ?? []).filter((c) => flags.all(c.requires));
    if (avail.length > 0) {
      this.choices = avail;
      this.showingChoices = true;
      this.choiceIdx = 0;
      return;
    }
    if (node.next) {
      const target = this.files.get(i18n.lang)?.dialogues[node.next];
      if (target && flags.all(target.requires)) {
        this.enterNode(node.next);
        return;
      }
    }
    this.end();
  }

  private openChoices(): void {
    const node = this.node;
    if (!node) return;
    const avail = (node.choices ?? []).filter((c) => flags.all(c.requires));
    this.choices = avail;
    this.choiceIdx = Math.min(this.choiceIdx, Math.max(0, avail.length - 1));
    this.showingChoices = avail.length > 0;
  }

  private choose(): void {
    const c = this.choices[this.choiceIdx];
    if (!c) return this.end();
    flags.addAll(c.set);
    audio.sfx("ring_select");
    const target = this.files.get(i18n.lang)?.dialogues[c.next];
    if (target && flags.all(target.requires)) this.enterNode(c.next);
    else this.end();
  }

  private end(): void {
    this.active = false;
    this.node = null;
    this.showingChoices = false;
    const cb = this.onEnd;
    this.onEnd = undefined;
    cb?.();
    const nxt = this.queue.shift();
    if (nxt) this.start(nxt.id, nxt.onEnd);
  }

  /** Abandonne le dialogue sans poser ses flags (retour au titre). */
  cancel(): void {
    this.active = false;
    this.queue = [];
    this.onEnd = undefined;
  }

  update(dt: number, input: Input, r: Renderer): void {
    if (!this.active) return;
    this.blink += dt;
    if (this.dirtyPages) this.computePages(r);

    if (this.showingChoices) {
      if (input.pressed("up")) {
        this.choiceIdx = (this.choiceIdx + this.choices.length - 1) % this.choices.length;
        audio.sfx("ring_select");
      }
      if (input.pressed("down")) {
        this.choiceIdx = (this.choiceIdx + 1) % this.choices.length;
        audio.sfx("ring_select");
      }
      if (input.pressed("confirm")) this.choose();
      return;
    }

    const page = this.pages[this.pageIdx] ?? "";
    if (this.typed < page.length) {
      const before = Math.floor(this.typed);
      this.typed = Math.min(page.length, this.typed + CPS * dt);
      this.talkAcc += Math.floor(this.typed) - before;
      if (this.talkAcc >= 3) {
        this.talkAcc = 0;
        audio.sfx("talk");
      }
      if (input.pressed("confirm") || input.mouse.clicked) this.typed = page.length;
      return;
    }
    if (input.pressed("confirm") || input.mouse.clicked) {
      if (this.pageIdx < this.pages.length - 1) {
        this.pageIdx++;
        this.typed = 0;
      } else if (this.node && this.lineIdx < this.node.lines.length - 1) {
        this.lineIdx++;
        this.beginLine();
      } else {
        this.finishNode();
      }
    }
  }

  draw(r: Renderer): void {
    if (!this.active || !this.node) return;
    const g = r.ctx;
    const bx = 8;
    const bw = VIEW_W - 16;
    const bh = 54;
    const by = VIEW_H - bh - 6;
    g.fillStyle = "rgba(8,10,26,0.93)";
    g.fillRect(bx, by, bw, bh);
    g.strokeStyle = "#e8b860";
    g.lineWidth = 1;
    g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    g.strokeStyle = "rgba(232,184,96,0.35)";
    g.strokeRect(bx + 2.5, by + 2.5, bw - 5, bh - 5);

    if (this.showingChoices) {
      this.choices.slice(0, 4).forEach((c, i) => {
        const sel = i === this.choiceIdx;
        r.text(`${sel ? "▸" : " "} ${c.text}`, bx + 8, by + 7 + i * 11, {
          size: 7,
          color: sel ? "#ffe6a8" : "#b8b8c8",
          bold: sel,
        });
      });
      return;
    }

    const l = this.line();
    const sp = speakerInfo(l.speaker);
    if (sp.name) {
      r.text(sp.name, bx + 8, by + 5, { size: 7, color: sp.color, bold: true });
    }
    const italic = l.speaker === "fox";
    const page = this.pages[this.pageIdx] ?? "";
    const shown = page.slice(0, Math.floor(this.typed));
    const textColor = l.speaker === "narrator" ? "#c8cce0" : italic ? "#ffd9a8" : "#f4f4f8";
    shown.split("\n").forEach((ln, i) => {
      r.text(ln, bx + 8, by + 16 + i * 10, { size: 7, color: textColor, italic });
    });
    const more = this.typed >= page.length;
    if (more && Math.floor(this.blink * 2.5) % 2 === 0) {
      r.text("▼", bx + bw - 12, by + bh - 11, { size: 7, color: "#e8b860" });
    }
  }
}
