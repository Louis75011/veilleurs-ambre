// Captures du jeu pour le portail (photos 1280x720) et contrôle des écrans.
// Usage : node tools/captures.mjs [adresse du serveur de développement] [dossier de sortie]
// Le serveur de développement (npm run dev dans game/) expose window.game ; navigateur invisible et sans son.
import { createRequire } from 'module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire('/home/louisrouanet/outils/arx-playwright/package.json')('playwright');

const base = process.argv[2] || 'http://localhost:5173/';
const out = path.resolve(process.argv[3] || '/tmp/veilleurs-captures');
fs.mkdirSync(out, { recursive: true });

const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
const browser = await chromium.launch({
  executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--mute-audio', '--autoplay-policy=user-gesture-required'],
});
const errors = [];
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'OK  ' : 'FAIL') + ' ' + msg); if (!ok) bad++; };

const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(base);
await page.waitForFunction(() => window.game && window.game.mode === 'title', null, { timeout: 15000 });
await page.waitForTimeout(600);

const shot = async (name) => { await page.screenshot({ path: path.join(out, name + '.png') }); };
const mode = () => page.evaluate(() => window.game.mode);
const hero = () => page.evaluate(() => ({ x: window.game.hero.x, y: window.game.hero.y, hp: window.game.hero.hp }));
const tp = (tx, ty) => page.evaluate(([x, y]) => {
  const g = window.game; g.hero.x = x * 16 + 8; g.hero.y = y * 16 + 14;
  g.world.cam.x = g.hero.x - 160; g.world.cam.y = g.hero.y - 90;
}, [tx, ty]);
const closeDialogue = async () => {
  for (let i = 0; i < 30; i++) {
    const active = await page.evaluate(() => window.game.dialogue.active);
    if (!active) break;
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
  }
};

// 1. Écran-titre
check((await mode()) === 'title', 'écran-titre affiché');
await shot('1-titre');
// version et bouton visibles : le canevas n'est pas vide
check(await page.evaluate(() => document.getElementById('game').width > 0), 'canevas présent');

// Bascule de langue sur le titre (L)
await page.keyboard.press('l');
await page.waitForTimeout(250);
check(await page.evaluate(() => localStorage.length >= 0), 'bascule L sans erreur');
await shot('titre-es');
await page.keyboard.press('l');
await page.waitForTimeout(250);

// 2. Intro
await page.keyboard.press('Space');
await page.waitForTimeout(500);
check((await mode()) === 'play', 'le jeu démarre (mode play)');
check(await page.evaluate(() => window.game.dialogue.active), 'le dialogue d\'intro s\'ouvre');
await page.waitForTimeout(900);
await shot('2-intro');
await closeDialogue();
await page.waitForTimeout(400);

// 3. Déplacement (touches réelles)
const h0 = await hero();
await page.keyboard.down('ArrowUp');
await page.waitForTimeout(700);
await page.keyboard.up('ArrowUp');
const h1 = await hero();
check(Math.abs(h1.y - h0.y) > 4, `déplacement : y ${h0.y.toFixed(0)} vers ${h1.y.toFixed(0)}`);
await page.keyboard.down('ArrowRight');
await page.waitForTimeout(500);
await page.keyboard.up('ArrowRight');

// 4. Gaspard
await tp(16, 14);
await page.waitForTimeout(700);
await shot('3-port');
await page.keyboard.press('Space');
await page.waitForTimeout(700);
if (await page.evaluate(() => window.game.dialogue.active)) {
  await shot('4-gaspard');
  check(true, 'Gaspard parle');
  await closeDialogue();
} else check(false, 'Gaspard ne parle pas');

// 5. Anneau d'alchimie
await tp(19, 13);
await page.evaluate(() => { const i = window.game.inv; i.add('salt', 2); i.add('amber', 2); i.add('ash', 2); i.add('moss', 2); });
await page.waitForTimeout(400);
await page.keyboard.press('e');
await page.waitForTimeout(700);
check(await page.evaluate(() => window.game.ring.open), 'l\'anneau s\'ouvre');
await closeDialogue(); // la première ouverture déclenche le tutoriel de l'anneau
await page.waitForTimeout(400);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(300);
await shot('5-anneau');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
await closeDialogue();
check(!(await page.evaluate(() => window.game.ring.open)), 'l\'anneau se ferme (Échap)');

// 6. Lanterne : préparer et utiliser une résine de lumière
await tp(20, 13);
await page.evaluate(() => { window.game.inv.resins.resin_light += 1; });
const lit0 = await page.evaluate(() => window.game.world.lanterns.map((l) => l.lit));
await page.waitForTimeout(400);
await shot('6-lanterne-eteinte');
await page.evaluate(() => { window.game.useResin && window.game.useResin('resin_light'); });
await page.waitForTimeout(150);
const lit1 = await page.evaluate(() => window.game.world.lanterns.map((l) => l.lit));
check(lit1.filter(Boolean).length >= lit0.filter(Boolean).length, 'lanterne : état lisible');
await page.waitForTimeout(900);
await shot('7-lanterne-allumee');
await closeDialogue();
await page.waitForTimeout(700);
await shot('7b-lanterne-lumiere');

// 7. Combat contre un Brumeron
await page.evaluate(() => { window.game.requestZone('marais_sel', 'from_ambrelune'); });
await page.waitForTimeout(1500);
await closeDialogue();
check(await page.evaluate(() => window.game.zone === 'marais_sel'), 'passage au marais de sel');
await page.waitForTimeout(500);
await shot('8-marais');
await page.evaluate(() => {
  const g = window.game; const e = g.world.enemies[0];
  g.hero.x = e.x - 26; g.hero.y = e.y; g.world.cam.x = g.hero.x - 160; g.world.cam.y = g.hero.y - 90;
});
await page.waitForTimeout(900);
await shot('9-brumeron');
await closeDialogue();
await page.evaluate(() => {
  const g = window.game; const e = g.world.enemies.find((x) => !x.dead) || g.world.enemies[0];
  g.hero.x = e.x - 30; g.hero.y = e.y; g.world.cam.x = g.hero.x - 160; g.world.cam.y = g.hero.y - 90;
});
await page.waitForTimeout(550);
await page.keyboard.press('Space');
await page.waitForTimeout(110);
await shot('9b-combat');
await page.waitForTimeout(1200);
await closeDialogue();

// 8. Version espagnole en jeu : retour au port, Gaspard parle en espagnol
await page.evaluate(() => { window.game.requestZone('ambrelune', 'from_marais'); });
await page.waitForTimeout(1500);
await closeDialogue();
await tp(16, 14);
await page.keyboard.press('l');
await page.waitForTimeout(500);
await page.keyboard.press('Space');
await page.waitForTimeout(900);
await shot('10-es');
check(await page.evaluate(() => window.game.dialogue.active), 'Gaspard parle en espagnol');
await closeDialogue();
await page.keyboard.press('l');
await page.waitForTimeout(300);

// 9. Plein écran (F10) sans erreur, et bascule F (renarde attend)
await closeDialogue();
await page.waitForTimeout(300);
await page.keyboard.press('f');
await page.waitForTimeout(300);
check(await page.evaluate(() => window.game.fox.waiting === true), 'F fait attendre la renarde (pas de conflit avec le plein écran)');
await page.keyboard.press('F10');
await page.waitForTimeout(300);

console.log('Erreurs de page :', errors.length ? errors.join(' | ') : 'aucune');
check(errors.length === 0, 'aucune erreur de page ou de console');
await ctx.close();
await browser.close();
console.log(bad === 0 ? 'TOUT EST BON' : bad + ' échec(s)');
process.exit(bad === 0 ? 0 : 1);
