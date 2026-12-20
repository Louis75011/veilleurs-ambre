// Contrôle d'une adresse publiée (ou d'un `npm run preview`) : page, manifeste, service worker, image de partage,
// balises og/twitter, démarrage du jeu, déplacement, anneau, bascule FR/ES (touche L), aucune erreur.
// Usage : node tools/en_ligne.mjs [adresse]      (défaut : https://veilleurs-ambre.vercel.app)
// Navigateur invisible et sans son ; rien ne reste ouvert.
import { createRequire } from 'module';
import fs from 'node:fs';
const { chromium } = createRequire('/home/louisrouanet/outils/arx-playwright/package.json')('playwright');

const base = (process.argv[2] || 'https://veilleurs-ambre.vercel.app').replace(/\/?$/, '/');
const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
const browser = await chromium.launch({ executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--mute-audio'] });
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'OK  ' : 'FAIL') + ' ' + msg); if (!ok) bad++; };
const errors = [];

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const r = await page.goto(base, { waitUntil: 'load' });
  check(r && r.status() === 200, `page ${base} : ${r && r.status()}`);
  check((await page.title()) === "Veilleurs d'Ambre", 'titre de la page');
  const meta = (sel) => page.evaluate((s) => document.querySelector(s)?.content || '', sel);
  check((await meta('meta[property="og:image"]')).includes('/img/partage.jpg'), 'balise og:image');
  check((await meta('meta[name="twitter:card"]')) === 'summary_large_image', 'balise twitter:card');
  for (const p of ['img/partage.jpg', 'manifest.webmanifest', 'sw.js', 'icons/icon.svg', 'assets/tiles/tileset.png', 'audio/tracks.json']) {
    const x = await ctx.request.get(new URL(p, base).href);
    check(x.status() === 200, `${p} : ${x.status()}`);
  }
  const mf = await (await ctx.request.get(new URL('manifest.webmanifest', base).href)).json().catch(() => null);
  check(mf && mf.name === "Veilleurs d'Ambre", 'manifeste lisible');
  const sw = await ctx.request.get(new URL('sw.js', base).href);
  check((sw.headers()['content-type'] || '').includes('javascript'), 'sw.js servi en JavaScript');

  await page.waitForTimeout(1500);
  const frame = async () => (await page.locator('#game').screenshot()).toString('base64').length;
  const t1 = await page.locator('#game').screenshot();
  check(t1.length > 5000, 'écran-titre dessiné');
  // Langue : L change la valeur mémorisée
  const lang0 = await page.evaluate(() => localStorage.getItem('veilleurs-ambre/lang/v1'));
  await page.keyboard.press('l');
  await page.waitForTimeout(300);
  const lang1 = await page.evaluate(() => localStorage.getItem('veilleurs-ambre/lang/v1'));
  check(lang1 && lang1 !== lang0, `bascule de langue (L) : ${lang0} vers ${lang1}`);
  await page.keyboard.press('l');
  await page.waitForTimeout(300);
  // Démarrage : l'image change, le dialogue d'intro se ferme à l'espace
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);
  const t2 = await page.locator('#game').screenshot();
  check(!t1.equals(t2), 'le jeu démarre (l\'image change)');
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(110); }
  const a = await page.locator('#game').screenshot();
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(700); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(250);
  const b = await page.locator('#game').screenshot();
  check(!a.equals(b), 'déplacement : la scène bouge');
  await page.keyboard.press('e'); await page.waitForTimeout(600);
  const ring = await page.locator('#game').screenshot();
  check(!b.equals(ring), 'l\'anneau s\'ouvre (E)');
  await page.keyboard.press('Escape');
  check(errors.length === 0, 'aucune erreur de page : ' + (errors.join(' | ') || 'aucune'));
  await ctx.close();
} finally {
  await browser.close();
}
console.log(bad === 0 ? 'TOUT EST BON' : bad + ' échec(s)');
process.exit(bad === 0 ? 0 : 1);
