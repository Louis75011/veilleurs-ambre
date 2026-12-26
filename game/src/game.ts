import { type Assets, loadAssets } from "./core/assets";
import { flags } from "./core/flags";
import { Input } from "./core/input";
import { Renderer } from "./core/renderer";
import { ACT_END, GUIDE, UI, i18n, tr } from "./core/strings";
import { VIEW_H, VIEW_W, pick } from "./core/util";
import { Fox } from "./entities/fox";
import { Hero } from "./entities/hero";
import type { Lantern } from "./entities/lantern";
import { getMap } from "./maps";
import { audio } from "./systems/audio";
import { DialogueSystem } from "./systems/dialogue";
import { Hud } from "./systems/hud";
import { type Ingredient, Inventory, type Resin } from "./systems/inventory";
import { RingMenu } from "./systems/ring";
import { LEVELS, Salle } from "./systems/salle";
import { VERSION } from "./version";
import { type GameApi, type Persist, World } from "./world";

/** Bouton « Salle de jeux » de l'écran-titre (coordonnées logiques 320x180). */
const HUB_BTN = { x: VIEW_W / 2 - 46, y: 126, w: 92, h: 15 };

type Mode = "loading" | "title" | "play" | "gameover" | "end";

const START_ZONE = "ambrelune";

export class Game implements GameApi {
  readonly renderer: Renderer;
  readonly input = new Input();
  readonly dialogue = new DialogueSystem();
  readonly hud = new Hud();
  readonly ring = new RingMenu();
  readonly inv = new Inventory();
  readonly hero = new Hero(0, 0);
  readonly fox = new Fox(0, 0);
  readonly persist: Persist = { collected: new Set(), defeated: new Set() };

  assets: Assets | null = null;
  world: World | null = null;
  mode: Mode = "loading";
  zone = START_ZONE;
  private timeScale = 1;
  private clock = 0;
  private gameoverT = 0;
  private endT = 0;
  private guided = false;
  private fade: { phase: "none" | "out" | "in"; a: number; zone: string; spawn: string } = { phase: "none", a: 0, zone: "", spawn: "" };
  private errorsSeen = new Set<string>();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.input.attach(canvas);
    canvas.focus();

    // Le navigateur exige un geste utilisateur avant de démarrer le son.
    const unlock = (): void => {
      void audio.init().catch(() => undefined);
    };
    for (const ev of ["keydown", "mousedown", "pointerdown", "touchstart"] as const) {
      window.addEventListener(ev, unlock, { once: true });
    }
    window.addEventListener("keydown", (e) => {
      // F9 : efface la sauvegarde (flags) et recharge
      if (e.key === "F9") {
        flags.clear();
        location.reload();
      }
    });
    i18n.onChange((l) => this.hud.toast(l.toUpperCase(), "#e8c070"));
    this.connectSalle();
  }

  /** Menu Pause, volumes, difficulté, records et commandes tactiles communs à la salle de jeux. */
  private connectSalle(): void {
    Salle.init({
      id: "veilleurs-ambre",
      music: true,
      sfx: true,
      onVolume: (v: { music: number; sfx: number }) => {
        audio.setVolume(v.music);
        audio.setSfxVolume(v.sfx);
      },
      difficulty: true,
      onDifficulty: () => this.applyDifficulty(),
      toggles: [{ label: "Dialogues en espagnol", get: () => i18n.lang === "es", set: (v: boolean) => i18n.set(v ? "es" : "fr") }],
      controls: [
        ["Se déplacer", "ZQSD ou flèches", "stick, croix"],
        ["Agir, parler, frapper", "Espace, Entrée", "A"],
        ["Anneau d'alchimie", "E ou Maj", "X"],
        ["Fermer l'anneau", "Échap", "B"],
        ["Brindille : attendre, suivre", "F", "Y"],
        ["Langue FR / ES", "L", "L1, R1"],
        ["Plein écran", "F10", "clic du stick gauche"],
      ],
      onTitle: () => this.backToTitle(),
      canTitle: () => this.mode === "play" || this.mode === "gameover" || this.mode === "end",
      leaveWarning: "Votre progression (lanterne, rencontres) est gardée ; les ingrédients en poche seront perdus.",
      canOpenByKey: () => this.mode !== "loading" && !this.ring.open,
      canOpenByPad: () => this.mode !== "loading" && !this.ring.open,
      saveKeys: ["veilleurs-ambre/*"],
      records: () => [
        ["Brumerons dissipés", String(Salle.stat("brumerons"))],
        ["Lanterne d'Ambrelune", flags.has("lamp_lit") ? "ravivée" : "éteinte"],
        ["Souffleur", flags.has("souffleur_down") ? "apaisé" : "au phare"],
        ["Grande Lanterne", flags.has("ending_done") ? "ravivée" : "éteinte"],
      ],
      guide: () => GUIDE[i18n.lang],
    });
    Salle.touch({
      keys: { l: "KeyA", r: "KeyD", u: "KeyW", d: "KeyS" },
      buttons: [
        { id: "a", label: "AGIR", code: "Space" },
        { id: "b", label: "ANNEAU", code: "KeyE" },
        { id: "c", label: "RENARDE", code: "KeyF" },
      ],
      active: () => this.mode === "play",
    });
  }

  private applyDifficulty(): void {
    const h = this.hero;
    h.maxHp = LEVELS[Salle.difficulty()].hearts;
    // En jeu, changer de niveau ne soigne pas ; à l'écran-titre, on repart au complet.
    h.hp = this.mode === "play" ? Math.min(h.hp, h.maxHp) : h.maxHp;
  }

  private backToTitle(): void {
    this.dialogue.cancel();
    this.ring.close();
    audio.stop(300);
    this.fade = { phase: "none", a: 0, zone: "", spawn: "" };
    this.timeScale = 1;
    this.hero.reset(0, 0);
    this.buildWorld(START_ZONE, "start");
    this.mode = "title";
  }

  /** Lanterne du port ravivée et marais atteint : la route du phare est annoncée (une seule fois). */
  private checkActEnd(): void {
    if (flags.has("demo_done") || !flags.has("lamp_lit") || !flags.has("marais_entered")) return;
    flags.add("demo_done");
    Salle.guide(ACT_END[i18n.lang]);
  }

  // ------------------------------------------------------------ le phare

  private checkBoss(): void {
    const w = this.world;
    const a = w?.map.arena;
    if (!w || !a || w.boss || flags.has("souffleur_down") || this.hero.hp <= 0) return;
    if (this.hero.x < (a.x + 3) * 16) return;
    w.spawnBoss();
    void audio.playZone("boss_default").catch(() => undefined);
    this.say("souffleur_appears");
  }

  onBossImmune(): void {
    this.hud.toast(tr(UI.veiled), "#cfc8ee");
  }

  onBossDown(): void {
    const w = this.world;
    if (!w) return;
    flags.add("souffleur_down");
    for (const e of w.enemies) w.addFx(e.x, e.y - 8, 18, "rgba(150,120,200,0.8)", 0.5);
    w.enemies.length = 0;
    for (const l of w.lanterns) if (l.role === "arena") l.light();
    void audio.playZone(this.zone).catch(() => undefined);
    this.say("souffleur_falls");
  }

  onGreatLantern(l: Lantern): void {
    if (!flags.has("souffleur_down")) this.say("great_dormant");
    else if (flags.has("ending_done")) this.say("great_after");
    else
      this.say("great_choice", () => {
        flags.add("ending_done");
        flags.add("great_lit");
        l.light();
        this.world?.addFx(l.x, l.y - 12, 160, "rgba(255,210,120,0.9)", 2);
        this.endT = 0;
        this.mode = "end";
      });
  }

  // ------------------------------------------------------------ cycle de vie

  async boot(): Promise<void> {
    this.drawLoading();
    this.assets = await loadAssets();
    await this.dialogue.preloadAll();
    this.mode = "title";
    this.buildWorld(START_ZONE, "start");
  }

  run(): void {
    let last = performance.now();
    const frame = (now: number): void => {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); // delta clampé
      last = now;
      try {
        this.update(dt);
        this.draw();
      } catch (err) {
        const msg = String(err);
        if (!this.errorsSeen.has(msg)) {
          this.errorsSeen.add(msg);
          console.error(err);
        }
      }
      this.input.endFrame();
    };
    requestAnimationFrame(frame);
  }

  private drawLoading(): void {
    const r = this.renderer;
    r.begin();
    r.text("...", VIEW_W / 2, VIEW_H / 2 - 4, { size: 10, align: "center", color: "#e8c070" });
    r.end();
  }

  private buildWorld(zone: string, spawn: string): void {
    if (!this.assets) return;
    this.zone = zone;
    this.hero.attackT = -1;
    this.world = new World(this, getMap(zone), this.hero, this.fox, this.assets, this.inv, this.persist, spawn);
  }

  // ------------------------------------------------------------ GameApi (appelé par le monde et les entités)

  say(id: string, onEnd?: () => void): void {
    this.dialogue.start(id, onEnd);
  }

  toast(text: string, color?: string): void {
    this.hud.toast(text, color);
  }

  requestZone(zone: string, spawn: string): void {
    if (this.fade.phase !== "none") return;
    this.fade = { phase: "out", a: 0, zone, spawn };
  }

  onPickup(kind: Ingredient): void {
    if (kind === "amber" && !flags.has("ring_seen")) {
      flags.add("ring_seen");
      this.say("ring_tutorial");
    }
  }

  onHeroDead(): void {
    this.mode = "gameover";
    this.gameoverT = 0;
    this.ring.close();
  }

  private enterZone(zone: string, spawn: string): void {
    this.buildWorld(zone, spawn);
    void audio.playZone(zone).catch(() => undefined);
    this.hud.zoneBanner(zone);
    if (zone === "phare_nord" && !flags.has("phare_entered")) {
      flags.add("phare_entered");
      this.say("zone_phare_enter");
    }
    if (zone === "marais_sel" && !flags.has("marais_entered")) {
      flags.add("marais_entered");
      this.say("zone_marais_sel_enter");
    }
  }

  // ------------------------------------------------------------ résines (hôte de l'anneau)

  private checkResin(r: Resin): string | null {
    const w = this.world;
    if (!w) return tr(UI.missing);
    if (r === "resin_light") {
      if (this.bossNear()) return null;
      const l = w.restorableNear(this.hero.x, this.hero.y, 42);
      if (!l) return tr(UI.noLantern);
      if (l.lit) return tr(UI.lampAlready);
    } else if (r === "resin_slow") {
      if (!w.foes.some((e) => Math.hypot(e.x - this.hero.x, e.y - this.hero.y) < 100)) return tr(UI.noEnemy);
    }
    return null;
  }

  private useResin(r: Resin): string | null {
    const w = this.world;
    if (!w) return tr(UI.missing);
    const why = this.checkResin(r);
    if (why) return why;
    if (!this.inv.useResin(r)) return tr(UI.missing);
    const h = this.hero;
    if (r === "resin_light" && this.bossNear()) {
      const boss = this.bossNear();
      boss?.dazzle();
      if (boss) w.addFx(boss.x, boss.y - 20, 60, "rgba(255,210,120,0.9)", 0.9);
      this.hud.toast(tr(UI.dazzled), "#ffe28a");
      audio.sfx("lamp");
    } else if (r === "resin_light") {
      const l = w.restorableNear(h.x, h.y, 42);
      if (l) {
        const first = !flags.has(l.flag);
        l.light();
        w.addFx(l.x, l.y - 12, 36, "rgba(255,210,120,0.9)", 0.9);
        if (first) this.say(l.flag === "lamp_lit" ? "lamp_restored" : "marsh_lamp_restored");
      }
    } else if (r === "resin_slow") {
      for (const e of w.foes) {
        if (Math.hypot(e.x - h.x, e.y - h.y) < 100) e.slowT = 7;
      }
      w.addFx(h.x, h.y - 8, 100, "rgba(106,176,224,0.8)", 0.8);
      this.hud.toast(tr(UI.slowed), "#8ac8f0");
      audio.sfx("lamp");
    } else {
      h.shield = 6;
      w.addFx(h.x, h.y - 10, 24, "rgba(190,150,255,0.9)", 0.6);
      this.hud.toast(tr(UI.warded), "#c8a8ff");
      audio.sfx("lamp");
    }
    return null;
  }

  private bossNear() {
    const b = this.world?.boss;
    return b && Math.hypot(b.x - this.hero.x, b.y - this.hero.y) < 90 ? b : null;
  }

  private get ringHost(): { inv: Inventory; assets: Assets; useResin(r: Resin): string | null; checkResin(r: Resin): string | null } {
    return {
      inv: this.inv,
      assets: this.assets as Assets,
      useResin: (r) => this.useResin(r),
      checkResin: (r) => this.checkResin(r),
    };
  }

  // ------------------------------------------------------------ mise à jour

  private update(rdt: number): void {
    this.clock += rdt;
    this.input.poll(this.renderer);
    const input = this.input;
    if (this.mode === "loading") return;
    if (Salle.busy()) {
      input.release();
      return;
    }

    if (input.pressed("lang")) i18n.toggle();
    if (input.pressed("fullscreen")) this.toggleFullscreen();

    if (this.mode === "title") {
      if (flags.has("ending_done") && input.pressed("wait")) {
        flags.clear();
        location.reload();
        return;
      }
      if (this.world) this.world.time += rdt;
      const m = input.mouse;
      const onHub = m.x >= HUB_BTN.x && m.x <= HUB_BTN.x + HUB_BTN.w && m.y >= HUB_BTN.y && m.y <= HUB_BTN.y + HUB_BTN.h;
      if (input.pressed("hub") || (m.clicked && onHub)) {
        Salle.goPortal(); // à l'écran-titre il n'y a rien à perdre : pas d'avertissement
        return;
      }
      if (input.anyPressed() && !input.pressed("lang") && !input.pressed("fullscreen") && !input.pressed("cancel")) this.startGame();
      return;
    }

    if (this.mode === "gameover") {
      this.gameoverT += rdt;
      if (this.gameoverT > 1 && input.anyPressed() && !input.pressed("lang")) this.respawn();
      return;
    }

    if (this.mode === "end") {
      this.endT += rdt;
      // la Grande Lanterne finit de s'embraser derrière le dernier écran
      this.world?.lanterns.forEach((l) => l.update(rdt));
      if (this.endT > 2.5 && input.anyPressed() && !input.pressed("lang")) this.mode = "play";
      return;
    }

    this.updatePlay(rdt);
  }

  private toggleFullscreen(): void {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }

  private startGame(): void {
    this.mode = "play";
    void audio.init().then(() => audio.playZone(this.zone)).catch(() => undefined);
    this.hud.zoneBanner(this.zone);
    if (!flags.has("intro_done")) this.say("intro_hero", () => flags.add("intro_done"));
  }

  private respawn(): void {
    this.hero.reset(0, 0);
    this.mode = "play";
    this.timeScale = 1;
    if (this.zone === "phare_nord") this.enterZone("phare_nord", "from_marais");
    else this.enterZone(START_ZONE, "start");
    this.hero.invuln = 1.5;
  }

  private updatePlay(rdt: number): void {
    const w = this.world;
    if (!w) return;
    const input = this.input;
    const hero = this.hero;

    // fondu de transition entre zones
    if (this.fade.phase === "out") {
      this.fade.a = Math.min(1, this.fade.a + rdt * 4);
      if (this.fade.a >= 1) {
        this.enterZone(this.fade.zone, this.fade.spawn);
        this.fade.phase = "in";
      }
      return;
    }
    if (this.fade.phase === "in") {
      this.fade.a = Math.max(0, this.fade.a - rdt * 4);
      if (this.fade.a <= 0) this.fade.phase = "none";
    }

    this.hud.update(rdt);

    if (this.dialogue.active) {
      this.dialogue.update(rdt, input, this.renderer);
      this.ring.update(rdt, input, this.ringHost, false); // anime sans lire les entrées
      return;
    }

    const target = this.ring.open ? 0.1 : 1;
    this.timeScale += (target - this.timeScale) * Math.min(1, rdt * 12);

    if (this.ring.open) {
      this.ring.update(rdt, input, this.ringHost);
      w.controls = { x: 0, y: 0 };
      w.update(rdt * this.timeScale);
      return;
    }
    this.ring.update(rdt, input, this.ringHost);

    // Entrées de jeu
    if (hero.hp > 0) {
      if (input.pressed("ring")) {
        this.ring.openAt(w.hero.x - w.cam.x, w.hero.y - 14 - w.cam.y);
        if (!flags.has("ring_seen")) {
          flags.add("ring_seen");
          this.say("ring_tutorial");
        }
      } else if (input.pressed("confirm") || input.mouse.clicked) {
        const o = w.nearestInteractable(hero.x, hero.y);
        if (o) o.interact(w);
        else hero.startAttack();
      } else if (input.pressed("wait")) {
        this.toggleFoxWait();
      }
    }

    if (flags.has("intro_done") && this.fade.phase === "none") {
      if (!this.guided) {
        this.guided = true;
        Salle.firstGuide("main", GUIDE[i18n.lang]);
        return;
      }
      this.checkActEnd();
      this.checkBoss();
    }

    const d = input.dir();
    w.controls = hero.attacking || hero.hp <= 0 ? { x: 0, y: 0 } : d;
    w.update(rdt * this.timeScale);

    // pensées d'Orso quand il reste immobile longtemps
    if (hero.idleT > 30 && flags.has("intro_done") && !this.dialogue.active && !w.boss) {
      hero.idleT = 0;
      const ids = ["hero_idle_1", "hero_idle_2", "hero_idle_3"].filter((i) => this.dialogue.has(i));
      if (ids.length > 0) this.say(pick(ids));
    }
  }

  private toggleFoxWait(): void {
    this.fox.waiting = !this.fox.waiting;
    audio.sfx("ring_select");
    if (this.fox.waiting && !flags.has("seen_fox_wait")) {
      flags.add("seen_fox_wait");
      this.say("fox_wait");
    } else {
      this.hud.toast(tr(this.fox.waiting ? UI.foxWait : UI.foxFollow), "#ffb060");
    }
  }

  // ------------------------------------------------------------ rendu

  private draw(): void {
    const r = this.renderer;
    // The hall's trailer button shows on the title screen only
    const titre = this.mode === "title" ? "1" : "0";
    if (document.body.dataset.titre !== titre) document.body.dataset.titre = titre;
    if (this.mode === "loading") return;
    r.begin();
    try {
      this.drawFrame(r);
    } finally {
      r.end();
    }
  }

  private drawFrame(r: Renderer): void {
    const g = r.ctx;
    if (this.world && this.assets) {
      this.world.draw(g);
      if (this.mode === "title") {
        this.drawTitle(r);
      } else {
        this.hud.draw(r, this.hero, this.inv, this.assets, !this.ring.open && !document.body.classList.contains("tact-on"));
        this.drawBossBar(r);
        this.ring.draw(r, this.ringHost);
        this.dialogue.draw(r);
      }
    }
    if (this.mode === "gameover") this.drawGameOver(r);
    if (this.mode === "end") this.drawEnd(r);
    if (this.fade.a > 0) {
      g.fillStyle = `rgba(0,0,0,${this.fade.a})`;
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  private drawTitle(r: Renderer): void {
    const g = r.ctx;
    const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, "rgba(4,6,20,0.8)");
    grad.addColorStop(0.5, "rgba(4,6,20,0.45)");
    grad.addColorStop(1, "rgba(4,6,20,0.85)");
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    r.text(tr(UI.title), VIEW_W / 2, 46, { size: 17, color: "#ffd27a", bold: true, align: "center" });
    r.text("Ambrelune", VIEW_W / 2, 68, { size: 8, color: "#b8a888", align: "center" });
    r.text(tr(UI.demo), VIEW_W / 2, 82, { size: 6, color: "#b8a888", align: "center", italic: true });
    if (Math.floor(this.clock * 1.6) % 2 === 0) {
      r.text(tr(UI.press), VIEW_W / 2, 112, { size: 9, color: "#ffffff", align: "center", bold: true });
    }
    const m = this.input.mouse;
    const hover = m.x >= HUB_BTN.x && m.x <= HUB_BTN.x + HUB_BTN.w && m.y >= HUB_BTN.y && m.y <= HUB_BTN.y + HUB_BTN.h;
    g.fillStyle = hover ? "rgba(255,210,122,0.28)" : "rgba(4,6,20,0.6)";
    g.fillRect(HUB_BTN.x, HUB_BTN.y, HUB_BTN.w, HUB_BTN.h);
    g.strokeStyle = hover ? "#ffd27a" : "#b8a888";
    g.lineWidth = 1;
    g.strokeRect(HUB_BTN.x + 0.5, HUB_BTN.y + 0.5, HUB_BTN.w - 1, HUB_BTN.h - 1);
    r.text(`${tr(UI.hub)} [G]`, VIEW_W / 2, HUB_BTN.y + 4, { size: 6, color: hover ? "#ffffff" : "#e8c070", align: "center", bold: true });
    if (flags.has("ending_done")) r.text(tr(UI.restart), VIEW_W / 2, 148, { size: 6, color: "#b8a888", align: "center" });
    r.text(tr(UI.controls), VIEW_W / 2, VIEW_H - 12, { size: 5, color: "#c0c0d4", align: "center" });
    r.text(`v${VERSION}   F10 : plein écran`, VIEW_W / 2, 6, { size: 5, color: "#9a9ab0", align: "center" });
    r.text(`[L] ${i18n.lang.toUpperCase()}`, VIEW_W - 6, 6, { size: 7, color: "#e8c070", align: "right", bold: true });
  }

  private drawBossBar(r: Renderer): void {
    const b = this.world?.boss;
    if (!b || this.mode !== "play" || this.dialogue.active) return;
    const g = r.ctx;
    const w = 120;
    const x = (VIEW_W - w) / 2;
    const y = 20;
    r.text(tr(UI.boss), VIEW_W / 2, y - 7, { size: 6, color: "#f0ecff", bold: true, align: "center" });
    g.fillStyle = "rgba(8,10,26,0.8)";
    g.fillRect(x - 1, y, w + 2, 5);
    g.fillStyle = b.isVeiled ? "#5a5a78" : "#cfc8ee";
    g.fillRect(x, y + 1, Math.max(0, Math.round((w * b.hp) / b.maxHp)), 3);
  }

  private drawEnd(r: Renderer): void {
    const g = r.ctx;
    g.fillStyle = `rgba(12,6,2,${Math.max(0, Math.min(0.82, (this.endT - 0.8) * 0.8))})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (this.endT < 1.4) return;
    r.text(tr(UI.endTitle), VIEW_W / 2, 30, { size: 14, color: "#ffd27a", bold: true, align: "center" });
    r.text("Lux in tenebris lucet", VIEW_W / 2, 56, { size: 9, color: "#fff2c2", italic: true, align: "center" });
    r.text(tr(UI.endVerse), VIEW_W / 2, 70, { size: 6, color: "#c8b890", align: "center" });
    r.text(tr(UI.endThanks), VIEW_W / 2, 96, { size: 7, color: "#ffffff", align: "center" });
    r.text(`${tr(UI.endStats)} : ${Salle.stat("brumerons")}`, VIEW_W / 2, 112, { size: 6, color: "#cfc8ee", align: "center" });
    if (this.endT > 2.5 && Math.floor(this.clock * 1.6) % 2 === 0) {
      r.text(tr(UI.endGo), VIEW_W / 2, 150, { size: 7, color: "#e8c070", align: "center" });
    }
  }

  private drawGameOver(r: Renderer): void {
    const g = r.ctx;
    const a = Math.min(0.75, this.gameoverT * 0.8);
    g.fillStyle = `rgba(20,0,6,${a})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (this.gameoverT > 0.4) {
      r.text(tr(UI.gameover), VIEW_W / 2, 70, { size: 14, color: "#ff8a8a", bold: true, align: "center" });
    }
    if (this.gameoverT > 1 && Math.floor(this.clock * 1.6) % 2 === 0) {
      r.text(tr(this.zone === "phare_nord" ? UI.respawnPhare : UI.respawn), VIEW_W / 2, 100, { size: 7, color: "#ffffff", align: "center" });
    }
  }
}
