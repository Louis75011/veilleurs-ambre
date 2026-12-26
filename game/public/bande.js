/*
 * Bande-annonce commune aux jeux de la salle : un bouton, puis une présentation animée.
 * Même fichier dans chaque jeu (js/bande.js). À charger AVANT socle.js, pour que le clavier
 * reste à la bande-annonce tant qu'elle est ouverte. Les scènes, elles, sont propres au jeu
 * (js/affiche.js) et dessinées par son code.
 *
 *   SalleBande.init({
 *     titre: 'Turris Invicta',
 *     largeur: 960, hauteur: 720,          dimensions du dessin
 *     boutons: [{ dans: 'sélecteur', avant: 'sélecteur', classe: 'mini-btn', texte }],
 *     permis: () => true,                  faux pendant une partie
 *     ouverture: () => {}, fermeture: () => {},
 *     scenes: [{ duree: 4000, dessin: (g, ms, b) => {} }, ..., { duree: 0, dessin }]   0 : la dernière
 *   })
 *
 * b : { W, H, ease, pop, texte, voile, bandeau, fondu, cartouche, police }
 * Variante sans scènes propres, faite de captures du jeu (les autres genres) :
 *   SalleBande.init({ titre, titreVisible, album: { lignes: [..], devise, vues: [['img/bande/1.jpg', 'légende'], ..] } })
 * titreVisible : sélecteur d'un élément de l'écran titre, ou fonction. Un bouton flottant paraît alors
 * sur ce seul écran (clic, touche B, ou Select à la manette ; « manette » change le numéro du bouton).
 *
 * Adresse directe : <adresse du jeu>/?bande=1 ouvre la bande-annonce dès l'écran titre.
 * Commandes : clic ou toucher, Suite et Fermer ; Entrée, Espace, flèches, Échap ;
 * manette : A ou croix droite (suite), croix gauche (retour), B ou Start (fermer).
 */
(function () {
  'use strict';

  const css = `
#sb-bande{position:fixed;inset:0;z-index:2147482500;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px;box-sizing:border-box;background:#020617}
#sb-bande canvas{display:block;flex:1 1 auto;min-height:0;width:100%;object-fit:contain;cursor:pointer;touch-action:manipulation}
#sb-bande .sb-barre{width:min(960px,100%);height:5px;background:#1e293b;border-radius:3px;overflow:hidden;flex:none}
#sb-bande .sb-barre i{display:block;height:100%;width:0;background:#fbbf24}
#sb-bande .sb-actions{display:flex;gap:12px;flex:none}
#sb-bande button{font:700 15px system-ui,sans-serif;color:#e2e8f0;background:#111c33;border:2px solid #475569;border-radius:10px;padding:9px 20px;cursor:pointer;width:auto;min-width:120px;margin:0}
#sb-bande button:focus,#sb-bande button:hover{border-color:#fbbf24;color:#fbbf24;outline:none}
`;
  const ease = (x) => (x <= 0 ? 0 : (x >= 1 ? 1 : 1 - Math.pow(1 - x, 3)));
  const pop = (x) => (x <= 0 ? 0 : (x >= 1 ? 1 : 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2)));
  let real = null;          // navigator.getGamepads as it was, while ours stands in its place
  let own = false;          // whether it was already an own property (test doubles)
  const read = () => (real ? real.call(navigator) : (navigator.getGamepads ? navigator.getGamepads() : []));
  const pads = () => Array.from(read()).filter((p) => p && p.connected);

  let options = null;
  let open = null;
  let styled = false;

  // While the trailer plays (and until every button is released), the game sees pads at rest
  function mutePads() {
    if (real || !navigator.getGamepads) return;
    own = Object.prototype.hasOwnProperty.call(navigator, 'getGamepads');
    real = navigator.getGamepads;
    navigator.getGamepads = () => Array.from(read()).map((p) => (p ? {
      id: p.id, index: p.index, connected: p.connected, mapping: p.mapping, timestamp: p.timestamp,
      vibrationActuator: p.vibrationActuator,
      axes: p.axes.map(() => 0), buttons: p.buttons.map(() => ({ pressed: false, touched: false, value: 0 }))
    } : p));
  }
  function releasePads() {
    if (!real || open) return;
    if (pads().some((p) => p.buttons.some((b) => b.pressed))) { requestAnimationFrame(releasePads); return; }
    if (own) navigator.getGamepads = real; else delete navigator.getGamepads;
    real = null;
  }

  function tools(g, W, H) {
    const texte = (str, x, y, size, color, police, align) => {
      g.save();
      g.font = `${police === 'sans' ? '600' : '700'} ${size}px ${police === 'sans' || !police ? 'system-ui, sans-serif' : police}`;
      g.textAlign = align || 'center';
      g.textBaseline = 'alphabetic';
      g.lineJoin = 'round';
      g.strokeStyle = '#020617';
      g.lineWidth = Math.max(4, size / 4);
      // A long line is narrowed rather than cut
      const room = W - 40;
      g.strokeText(str, x, y, room);
      g.fillStyle = color;
      g.fillText(str, x, y, room);
      g.restore();
    };
    const voile = (alpha) => { g.fillStyle = `rgba(2,6,23,${alpha})`; g.fillRect(0, 0, W, H); };
    return {
      W, H, ease, pop, texte, voile,
      // Dark strip at the top, with the name of the scene
      bandeau(titre, sous, couleur) {
        const h = sous ? 98 : 68;
        g.fillStyle = 'rgba(2,6,23,.82)';
        g.fillRect(0, 0, W, h);
        texte(titre, W / 2, 46, 30, couleur || '#fbbf24');
        if (sous) texte(sous, W / 2, 81, 19, '#e2e8f0', 'sans');
      },
      // Name plate under a figure or over a view
      cartouche(x, y, largeur, titre, sous, couleur) {
        g.fillStyle = 'rgba(2,6,23,.84)';
        g.fillRect(x - largeur / 2, y, largeur, sous ? 56 : 34);
        g.fillStyle = couleur || '#fbbf24';
        g.fillRect(x - largeur / 2, y, largeur, 3);
        g.save();
        g.textAlign = 'center';
        g.fillStyle = '#ffffff';
        g.font = '700 17px system-ui, sans-serif';
        g.fillText(titre, x, y + 25, largeur - 10);
        if (sous) { g.fillStyle = '#94a3b8'; g.font = '600 13px system-ui, sans-serif'; g.fillText(sous, x, y + 46, largeur - 10); }
        g.restore();
      },
      // Short fade at the start of a view, k from 0 to 1
      fondu(k) { if (k < 0.12) voile(1 - k / 0.12); },
      // Title card: one or two big lines, then the motto
      affiche(ms, lignes, devise, police) {
        const s = pop((ms - 400) / 700);
        if (s <= 0) return;
        g.save();
        g.translate(W / 2, H * 0.3);
        g.scale(s, s);
        lignes.forEach((ligne, i) => texte(ligne, 0, i * H * 0.11, Math.round(H * (i ? 0.066 : 0.092)), i ? '#38bdf8' : '#fbbf24', police));
        g.restore();
        if (ms > 1800 && devise) texte(devise, W / 2, H * 0.3 + lignes.length * H * 0.11 + 6, 22, '#fde68a', 'sans');
      },
      // Cards popping one after the other: [icon, name, line]
      grille(ms, titre, cartes) {
        texte(titre, W / 2, H * 0.12, 28, '#fbbf24');
        const parLigne = cartes.length <= 4 ? cartes.length : Math.ceil(cartes.length / 2);
        const l = Math.min(230, (W - 60) / parLigne - 12);
        cartes.forEach(([icone, nom, ligne], i) => {
          const s = pop((ms - 200 - i * 280) / 380);
          if (s <= 0) return;
          const rang = Math.floor(i / parLigne);
          const dans = Math.min(parLigne, cartes.length - rang * parLigne);
          g.save();
          g.translate(W / 2 + (i % parLigne - (dans - 1) / 2) * (l + 12), H * 0.36 + rang * H * 0.27);
          g.scale(s, s);
          g.fillStyle = 'rgba(15,23,42,.94)';
          g.strokeStyle = rang ? '#38bdf8' : '#fbbf24';
          g.lineWidth = 3;
          g.beginPath();
          g.roundRect(-l / 2, -68, l, 136, 14);
          g.fill();
          g.stroke();
          g.textAlign = 'center';
          g.fillStyle = '#fff';
          g.font = '40px sans-serif';
          g.fillText(icone, 0, -14);
          g.font = '700 19px system-ui, sans-serif';
          g.fillText(nom, 0, 24, l - 14);
          g.fillStyle = '#94a3b8';
          g.font = '600 13px system-ui, sans-serif';
          g.fillText(ligne, 0, 48, l - 14);
          g.restore();
        });
      }
    };
  }

  function show(i) {
    open.scene = Math.max(0, Math.min(options.scenes.length - 1, i));
    open.t0 = performance.now();
    const end = open.scene === options.scenes.length - 1;
    open.next.textContent = end ? '↻ Revoir' : 'Suite ▶';
    open.close.textContent = end ? 'Jouer' : 'Fermer ✕';
  }
  const next = () => show(open.scene === options.scenes.length - 1 ? 0 : open.scene + 1);

  function draw(now) {
    let ms = now - open.t0;
    const length = options.scenes[open.scene].duree;
    if (length && ms >= length && open.scene < options.scenes.length - 1) { show(open.scene + 1); ms = 0; }
    const g = open.g;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#020617';
    g.fillRect(0, 0, open.W, open.H);
    try { options.scenes[open.scene].dessin(g, Math.max(0, ms), open.tools); }
    catch (error) {
      // A scene that fails is skipped, the game is never left frozen behind it
      console.error('bande-annonce', error);
      if (open.scene < options.scenes.length - 1) show(open.scene + 1); else close();
    }
    finally { if (open) g.restore(); }
    if (!open) return;
    const total = options.scenes.reduce((s, x) => s + x.duree, 0) || 1;
    const done = options.scenes.slice(0, open.scene).reduce((s, x) => s + x.duree, 0) + Math.min(ms, options.scenes[open.scene].duree);
    open.bar.style.width = `${Math.min(100, done / total * 100)}%`;
  }

  function pollPads() {
    const now = [false, false, false, false];
    pads().forEach((p) => {
      const on = (i) => Boolean(p.buttons[i] && p.buttons[i].pressed);
      now[0] = now[0] || on(0) || on(15) || (p.axes[0] || 0) > 0.6;   // forward
      now[1] = now[1] || on(14) || (p.axes[0] || 0) < -0.6;           // back
      now[2] = now[2] || on(1) || on(9);                              // close
    });
    const edge = (i) => now[i] && !open.prev[i];
    const [forward, back, out] = [edge(0), edge(1), edge(2)];
    open.prev = now;
    if (out) close();
    else if (back) show(open.scene - 1);
    else if (forward) {
      if (open.scene === options.scenes.length - 1 && document.activeElement === open.close) close();
      else next();
    }
  }

  function loop(now) {
    if (!open) return;
    pollPads();
    if (!open) return;
    draw(now);
    if (open) open.raf = requestAnimationFrame(loop);
  }

  // Is one of these elements of the title screen really in front (not hidden, not covered by another screen)?
  function inFront(selector) {
    return Array.from(document.querySelectorAll(selector)).some((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(hit) && (hit === el || el.contains(hit));
    });
  }
  const busy = () => Boolean(document.getElementById('sj-intro') || (window.Salle && window.Salle.isOpen && window.Salle.isOpen()));

  // Lines of a caption, wrapped to the width of the drawing
  function wrap(g, text, width) {
    const lines = [];
    let line = '';
    text.split(' ').forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (line && g.measureText(test).width > width) { lines.push(line); line = word; } else line = test;
    });
    if (line) lines.push(line);
    return lines;
  }

  // Scenes made of pictures of the game: a title, each view slowly moving with its caption, the title again
  function albumScenes(album) {
    const pictures = album.vues.map(([src]) => { const img = new Image(); img.dataset.src = src; return img; });
    const load = () => pictures.forEach((img) => { if (!img.getAttribute('src')) img.src = img.dataset.src; });
    const view = (g, b, i, k) => {
      const img = pictures[i];
      if (!img.complete || !img.naturalWidth) return;
      const zoom = 1.02 + 0.09 * (i % 2 ? 1 - k : k);
      const fit = Math.max(b.W / img.naturalWidth, b.H / img.naturalHeight) * zoom;
      const w = img.naturalWidth * fit;
      const h = img.naturalHeight * fit;
      const drift = (i % 3 - 1) * (w - b.W) * (k - 0.5) * 0.8;
      g.drawImage(img, (b.W - w) / 2 + drift, (b.H - h) / 2, w, h);
    };
    const card = (length, i) => ({ duree: length, dessin(g, ms, b) {
      view(g, b, i, Math.min(1, ms / (length || 6000)));
      b.voile(0.52);
      b.affiche(ms + (length ? 0 : 400), album.lignes, album.devise, 'Georgia, serif');
    } });
    const shots = album.vues.map(([, caption], i) => ({ duree: 4000, dessin(g, ms, b) {
      view(g, b, i, ms / 4000);
      g.font = '600 21px system-ui, sans-serif';
      const lines = wrap(g, caption, b.W - 70);
      const top = b.H - 24 - lines.length * 28;
      g.fillStyle = 'rgba(2,6,23,.84)';
      g.fillRect(0, top, b.W, b.H - top);
      g.fillStyle = '#fbbf24';
      g.fillRect(0, top, b.W, 3);
      lines.forEach((line, n) => b.texte(line, b.W / 2, top + 33 + n * 28, 21, '#f8fafc', 'sans'));
      b.fondu(ms / 4000);
    } }));
    return { load, scenes: [card(3600, 0), ...shots, card(0, pictures.length - 1)] };
  }

  // Floating button, shown on the title screen only; key B and the pad's Select button open the trailer too
  function floating(ready, pad) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sb-flottant';
    button.textContent = '🎬 Bande-annonce';
    button.hidden = true;
    button.style.cssText = 'position:fixed;left:10px;bottom:30px;z-index:2147481000;font:700 14px system-ui,sans-serif;'
      + 'color:#fbbf24;background:rgba(15,23,42,.92);border:2px solid #d9a441;border-radius:10px;padding:9px 14px;cursor:pointer;width:auto;margin:0';
    button.addEventListener('click', (e) => { e.stopPropagation(); start(); });
    ['pointerdown', 'mousedown', 'touchstart'].forEach((type) => button.addEventListener(type, (e) => e.stopPropagation()));
    document.body.appendChild(button);
    setInterval(() => { button.hidden = Boolean(open) || busy() || !ready(); }, 300);
    window.addEventListener('keydown', (e) => {
      if (open || button.hidden || e.repeat || e.code !== 'KeyB' || e.ctrlKey || e.metaKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName)) return;
      start();
    });
    let held = true;
    const watch = () => {
      const down = !open && pads().some((p) => p.buttons[pad] && p.buttons[pad].pressed);
      if (down && !held && !button.hidden) start();
      held = down;
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }

  function start(forced) {
    if (open || !options || (forced !== true && options.permis && !options.permis())) return;
    if (document.getElementById('sj-intro')) return;
    if (!styled) {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
      styled = true;
    }
    const W = options.largeur || 960;
    const H = options.hauteur || 540;
    const el = document.createElement('div');
    el.id = 'sb-bande';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', `Bande-annonce de ${options.titre}`);
    el.innerHTML = `<canvas width="${W}" height="${H}"></canvas><div class="sb-barre"><i></i></div>`
      + '<div class="sb-actions"><button type="button" class="sb-suite"></button><button type="button" class="sb-fermer"></button></div>';
    const back = document.activeElement;
    document.body.appendChild(el);
    const g = el.querySelector('canvas').getContext('2d');
    open = {
      el, g, W, H, back, scene: 0, t0: 0, raf: 0, prev: [true, true, true, true], tools: tools(g, W, H),
      bar: el.querySelector('i'), next: el.querySelector('.sb-suite'), close: el.querySelector('.sb-fermer')
    };
    mutePads();
    open.next.onclick = next;
    open.close.onclick = close;
    el.querySelector('canvas').onclick = () => { if (open.scene < options.scenes.length - 1) next(); };
    // Nothing done here reaches the game behind
    ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach((type) => el.addEventListener(type, (e) => e.stopPropagation()));
    if (options.ouverture) options.ouverture();
    show(0);
    open.next.focus();
    open.raf = requestAnimationFrame(loop);
  }

  function close() {
    if (!open) return;
    cancelAnimationFrame(open.raf);
    open.el.remove();
    const back = open.back;
    open = null;
    releasePads();
    if (options.fermeture) options.fermeture();
    if (back && back.focus) back.focus();
  }

  window.addEventListener('keydown', (e) => {
    if (!open) return;
    e.stopImmediatePropagation();
    if (e.code === 'Tab' || e.code === 'F5' || e.code === 'F12') return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'Backspace') close();
    else if (e.code === 'ArrowLeft') show(open.scene - 1);
    else if (e.code === 'ArrowRight' || e.code === 'Space') next();
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (document.activeElement === open.close) close(); else next(); }
  }, true);

  function addButtons() {
    (options.boutons || []).forEach((spot) => {
      const host = document.querySelector(spot.dans);
      if (!host || host.querySelector(':scope > .sb-bouton')) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `sb-bouton ${spot.classe || ''}`.trim();
      button.textContent = spot.texte || '🎬 Bande-annonce';
      if (spot.style) button.style.cssText = spot.style;
      button.addEventListener('click', (e) => { e.stopPropagation(); start(); });
      const before = spot.avant ? host.querySelector(spot.avant) : null;
      host.insertBefore(button, before);
    });
  }

  window.SalleBande = {
    init(config) {
      options = config;
      if (config.album) {
        const album = albumScenes(config.album);
        const ready = typeof config.titreVisible === 'function' ? config.titreVisible : () => inFront(config.titreVisible);
        options = Object.assign({ largeur: 960, hauteur: 540, permis: () => ready() && !busy(), ouverture: album.load, scenes: album.scenes }, config);
        const place = () => floating(ready, config.manette === undefined ? 8 : config.manette);
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place);
        else place();
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButtons);
      else addButtons();
      // Address ending in ?bande=1 (the hall's game card): the trailer opens as soon as the title screen is ready
      if (/[?&]bande=1(&|$)/.test(window.location.search)) {
        let tries = 0;
        const timer = setInterval(() => {
          if (!busy()) start(tries > 10);
          tries += 1;
          if (open || tries > 200) clearInterval(timer);
        }, 300);
      }
    },
    ouvrir: start,
    fermer: close,
    ouverte: () => Boolean(open)
  };
})();
