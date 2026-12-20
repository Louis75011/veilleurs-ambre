// Fabrique, à partir des captures de tools/captures.mjs : la bannière de partage (1200x630), les photos du portail
// (1280x720), leurs miniatures (480x270) et la vignette (640x360). Navigateur invisible.
// Usage : node tools/images.mjs <dossier des captures> <dossier du portail img/veilleurs-ambre> [dossier du jeu public/img]
import { createRequire } from 'module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire('/home/louisrouanet/outils/arx-playwright/package.json')('playwright');

const [cap, portalOut, gameOut] = [process.argv[2], process.argv[3], process.argv[4]];
if (!cap || !portalOut) { console.error('Usage : node tools/images.mjs <captures> <img/veilleurs-ambre> [public/img]'); process.exit(1); }
fs.mkdirSync(portalOut, { recursive: true });
if (gameOut) fs.mkdirSync(gameOut, { recursive: true });

const PHOTOS = ['1-titre', '2-intro', '3-port', '4-gaspard', '5-anneau', '7b-lanterne-lumiere', '8-marais', '9b-combat', '10-es'];
const BANNER_BG = '7b-lanterne-lumiere';

const exe = fs.readdirSync('/home/louisrouanet/.cache/ms-playwright').filter((d) => d.startsWith('chromium_headless_shell'))[0];
const browser = await chromium.launch({ executablePath: '/home/louisrouanet/.cache/ms-playwright/' + exe + '/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 800 } })).newPage();
const b64 = (name) => 'data:image/png;base64,' + fs.readFileSync(path.join(cap, name + '.png')).toString('base64');

// Redimensionne une capture vers un JPEG (qualité 0.9) via un canevas.
async function resize(name, w, h) {
  const url = await page.evaluate(async ([src, w, h]) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.9);
  }, [b64(name), w, h]);
  return Buffer.from(url.split(',')[1], 'base64');
}
const save = (dir, file, buf) => fs.writeFileSync(path.join(dir, file), buf);

PHOTOS.forEach(async () => {});
for (let i = 0; i < PHOTOS.length; i++) {
  save(portalOut, `${i + 1}.jpg`, await resize(PHOTOS[i], 1280, 720));
  save(portalOut, `v${i + 1}.jpg`, await resize(PHOTOS[i], 480, 270));
}
save(portalOut, 'vignette.jpg', await resize(BANNER_BG, 640, 360));

// Bannière 1200x630 : décor du jeu, titre au centre (le portail rogne 5 % en haut et en bas).
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#05060a;font-family:Georgia,'Times New Roman',serif}
  .bg{position:absolute;inset:0;background:url(${b64(BANNER_BG)}) -360px -70px/1920px auto no-repeat;image-rendering:pixelated;filter:saturate(1.1)}
  .voile{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,6,10,.82) 0%,rgba(5,6,10,.7) 52%,rgba(5,6,10,.2) 75%,rgba(5,6,10,.55) 100%)}
  .centre{position:absolute;left:0;right:0;top:38%;transform:translateY(-50%);text-align:center}
  .surtitre{color:#e8c070;font-size:28px;letter-spacing:.32em;text-transform:uppercase;text-shadow:0 2px 8px #000}
  h1{margin:8px 0 6px;color:#ffd27a;font-size:92px;line-height:1;letter-spacing:.03em;white-space:nowrap;text-shadow:0 4px 0 #6b3d10,0 0 38px rgba(255,170,60,.65),0 6px 18px #000}
  .sous{color:#f1e6cf;font-size:32px;text-shadow:0 2px 10px #000}
  .pied{margin-top:16px;color:#b8c4d8;font-size:24px;letter-spacing:.12em;text-shadow:0 2px 8px #000}
</style><div class="bg"></div><div class="voile"></div>
<div class="centre"><div class="surtitre">Action-aventure 2D</div><h1>VEILLEURS D'AMBRE</h1>
<div class="sous">Orso, Brindille et les lanternes d'Ambrelune</div><div class="pied">ALCHIMIE EN ANNEAU · FR / ES</div></div>`);
await page.waitForTimeout(300);
const jpg = await page.screenshot({ type: 'jpeg', quality: 90 });
save(portalOut, 'banniere.jpg', jpg);
if (gameOut) save(gameOut, 'partage.jpg', jpg);

await browser.close();
console.log('images écrites dans', portalOut, gameOut || '');
