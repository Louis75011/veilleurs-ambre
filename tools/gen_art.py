#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Veilleurs d'Ambre - generation procedurale de TOUT le pixel-art.

    python tools/gen_art.py

Sorties (PNG + JSON du meme nom, relatifs a assets/) :
    hero/hero, companion/fox, enemies/brumeron, npc/gaspard,
    tiles/tileset (+ tileset.json), ui/ring, ui/hud
    + design/preview.png (planche de contact x3) + design/tileset.md

Tout est ORIGINAL, dessine de zero par code : palette fixe, grilles de pixels,
contours sombres colores (jamais de noir pur), lumiere d'ambre.
Le script est deterministe : relance = memes fichiers, octet pour octet.
Dependance : Pillow.
"""
from __future__ import annotations

import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
DESIGN = ROOT / "design"


# ----------------------------------------------------------------------------
# PALETTE (fixe) - ambre chaud, bleu-vert sel/marais, ardoise de nuit, brume
# ----------------------------------------------------------------------------
def _h(x: str):
    x = x.lstrip("#")
    return tuple(int(x[i:i + 2], 16) for i in (0, 2, 4))


PAL_HEX = {
    # contours colores (aucun noir pur)
    "ol_slate": "#1d1a30", "ol_brown": "#3a2019", "ol_teal": "#0f2f3a", "ol_green": "#15301f",
    # ambre
    "amber_core": "#fff2c2", "amber_hi": "#ffd479", "amber": "#f2a93b",
    "amber_dk": "#c26d1f", "amber_deep": "#7a3a1a",
    # bleu-vert sel / marais
    "teal_hi": "#8fd8c0", "teal": "#3f9b8f", "teal_dk": "#276a73", "teal_deep": "#17414f",
    # ardoise de nuit
    "slate_hi": "#5a6a8a", "slate": "#3b4766", "slate_dk": "#262e4b",
    # brume lavande
    "mist_hi": "#f0ecff", "mist": "#cfc8ee", "mist_dk": "#9d96c8",
    # peau
    "skin_hi": "#f2c9a0", "skin": "#d99e78", "skin_dk": "#a8694f",
    # cheveux poivre et sel
    "hair_hi": "#ddd8e0", "hair": "#8f899c", "hair_dk": "#4a4560",
    # manteau / toits (rouille)
    "coat_hi": "#b0643a", "coat": "#8a4a2c", "coat_dk": "#5a3626",
    # bois
    "wood_hi": "#c08a55", "wood": "#8c5b38",
    # vegetation
    "moss_hi": "#8fbf6a", "moss": "#5f9a58", "moss_dk": "#3a6a45",
    # sable
    "sand_hi": "#f0dfae", "sand": "#d8c088", "sand_dk": "#a98f5c",
    # pierre
    "stone_hi": "#a4abc0", "stone": "#7b829c", "stone_dk": "#565d78",
    # coeur
    "red": "#d9455a", "red_dk": "#8f2a45",
}
PAL = {k: _h(v) for k, v in PAL_HEX.items()}

# couleur de contour selon la couleur de remplissage voisine (contour colore)
OUTL = {}
for _k in ("amber_core", "amber_hi", "amber", "amber_dk", "amber_deep", "wood_hi", "wood",
           "coat_hi", "coat", "coat_dk", "skin_hi", "skin", "skin_dk", "sand_hi", "sand",
           "sand_dk", "red", "red_dk"):
    OUTL[_k] = "ol_brown"
for _k in ("teal_hi", "teal", "teal_dk", "teal_deep"):
    OUTL[_k] = "ol_teal"
for _k in ("moss_hi", "moss", "moss_dk"):
    OUTL[_k] = "ol_green"


def rgba(name, a=255):
    r, g, b = PAL[name]
    return (r, g, b, a)


# ----------------------------------------------------------------------------
# Sprite : calque de pixels nommes + contour automatique + halo + ombre
# ----------------------------------------------------------------------------
class Spr:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.fill = {}   # (x,y) -> nom palette (recoit un contour)
        self.under = {}  # (x,y) -> rgba (halo, ombre) sous le sprite
        self.over = {}   # (x,y) -> rgba (effets) au-dessus, sans contour

    def p(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            if c is None:
                self.fill.pop((x, y), None)
            else:
                self.fill[(x, y)] = c

    def rect(self, x0, y0, x1, y1, c):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                self.p(x, y, c)

    def line(self, x0, y0, x1, y1, c):
        x0, y0, x1, y1 = int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        while True:
            self.p(x0, y0, c)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def thick(self, a, b, c, c2=None):
        """Ligne epaisse de 2 px (membres)."""
        self.line(a[0], a[1], b[0], b[1], c)
        self.line(a[0] + 1, a[1], b[0] + 1, b[1], c2 or c)

    def disc(self, cx, cy, r, c):
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for x in range(int(cx - r - 1), int(cx + r + 2)):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                    self.p(x, y, c)

    def ell(self, cx, cy, rx, ry, c):
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                    self.p(x, y, c)

    def spans(self, x0, y0, rows, c):
        for i, (a, b) in enumerate(rows):
            self.rect(x0 + a, y0 + i, x0 + b, y0 + i, c)

    def blit(self, rows, x0, y0, cmap):
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch != "." and ch in cmap:
                    self.p(x0 + i, y0 + j, cmap[ch])

    def glow(self, cx, cy, r1, r2, a1=64, a2=26, col="amber"):
        r, g, b = PAL[col]
        for y in range(int(cy - r2 - 1), int(cy + r2 + 2)):
            for x in range(int(cx - r2 - 1), int(cx + r2 + 2)):
                if not (0 <= x < self.w and 0 <= y < self.h):
                    continue
                d = math.hypot(x - cx, y - cy)
                a = a1 if d <= r1 else (a2 if d <= r2 else 0)
                if a and a > self.under.get((x, y), (0, 0, 0, 0))[3]:
                    self.under[(x, y)] = (r, g, b, a)

    def shadow(self, cx, cy, rx, ry, alpha=90):
        r, g, b = PAL["ol_slate"]
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0 and 0 <= x < self.w and 0 <= y < self.h:
                    if (x, y) not in self.under:
                        self.under[(x, y)] = (r, g, b, alpha)

    def fx(self, x, y, col, a):
        if 0 <= x < self.w and 0 <= y < self.h:
            r, g, b = PAL[col]
            self.over[(int(x), int(y))] = (r, g, b, a)

    def arc(self, cx, cy, rad, a0, a1, col="mist_hi", a=190):
        """Trainee de coup (arc translucide)."""
        n = max(8, int(abs(a1 - a0) / 3))
        for i in range(n + 1):
            t = math.radians(a0 + (a1 - a0) * i / n)
            x = cx + rad * math.cos(t)
            y = cy + rad * math.sin(t)
            fade = 0.45 + 0.55 * i / n
            self.fx(round(x), round(y), col, int(a * fade))

    def mirror(self):
        m = Spr(self.w, self.h)
        m.fill = {(self.w - 1 - x, y): c for (x, y), c in self.fill.items()}
        m.under = {(self.w - 1 - x, y): c for (x, y), c in self.under.items()}
        m.over = {(self.w - 1 - x, y): c for (x, y), c in self.over.items()}
        return m

    def render(self):
        img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        px = img.load()
        for (x, y), c in self.under.items():
            px[x, y] = c
        outline = {}
        for (x, y), c in self.fill.items():
            for dx, dy in ((0, 1), (-1, 0), (1, 0), (0, -1)):
                n = (x + dx, y + dy)
                if n not in self.fill and 0 <= n[0] < self.w and 0 <= n[1] < self.h and n not in outline:
                    outline[n] = OUTL.get(c, "ol_slate")
        for (x, y), o in outline.items():
            px[x, y] = rgba(o)
        for (x, y), c in self.fill.items():
            px[x, y] = rgba(c)
        for (x, y), c in self.over.items():
            a0 = px[x, y][3]
            if a0 == 255:
                continue                      # effets uniquement sur le vide / les halos (palette fixe)
            px[x, y] = c
        return img


def sheet(frames, cols, fw, fh):
    rows = (len(frames) + cols - 1) // cols
    img = Image.new("RGBA", (cols * fw, rows * fh), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        img.paste(f, ((i % cols) * fw, (i // cols) * fh))
    return img


def save_pair(rel_png, id_, frames, cols, fw, fh, anims):
    """Ecrit PNG + JSON SpriteSheetDef. anims = {nom: (frames, fps, loop)}"""
    png = ASSETS / rel_png
    png.parent.mkdir(parents=True, exist_ok=True)
    sheet(frames, cols, fw, fh).save(png, optimize=True)
    defn = {
        "id": id_,
        "file": rel_png.replace("\\", "/"),
        "frameW": fw,
        "frameH": fh,
        "animations": {k: {"frames": list(v[0]), "fps": v[1], "loop": v[2]} for k, v in anims.items()},
    }
    (png.with_suffix(".json")).write_text(json.dumps(defn, indent=2) + "\n", encoding="utf-8")
    return defn


def anim_set(prefix_dirs, cols, idle_n=2, walk_n=4, atk_n=3, fps=(2, 8, 12)):
    """Anims standard : une ligne par direction (idle, walk, attack)."""
    a = {}
    for r, d in enumerate(prefix_dirs):
        b = r * cols
        a[f"idle_{d}"] = (list(range(b, b + idle_n)), fps[0], True)
        a[f"walk_{d}"] = (list(range(b + idle_n, b + idle_n + walk_n)), fps[1], True)
        a[f"attack_{d}"] = (list(range(b + idle_n + walk_n, b + idle_n + walk_n + atk_n)), fps[2], False)
    return a


DIRS = ["down", "up", "left", "right"]


# ----------------------------------------------------------------------------
# Details recurrents
# ----------------------------------------------------------------------------
LANT = [
    ".fff.",
    "fAYAf",
    "fYWYf",
    "fAYAf",
    ".fff.",
]
LCMAP = {"f": "amber_deep", "A": "amber", "Y": "amber_hi", "W": "amber_core"}


def lantern(s, cx, cy, glow=True):
    s.blit(LANT, int(cx) - 2, int(cy) - 2, LCMAP)
    if glow:
        s.glow(cx, cy, 4.3, 7.0)


def hair_col(x, y, bias=0):
    """Cheveux poivre et sel : melange deterministe de gris clair / moyen / sombre."""
    v = (x * 3 + y * 5 + (x * y) % 3 + bias) % 7
    if v == 0 or (v == 4 and x < 5):
        return "hair_hi"
    if v in (1, 3, 6):
        return "hair_dk"
    return "hair"


def beard_col(x, y):
    v = (x * 5 + y * 3 + (x + y) % 2) % 6
    return "hair_hi" if v == 0 else ("hair_dk" if v in (1, 4) else "hair")


# ----------------------------------------------------------------------------
# HEROS : Orso Valdane, 47 ans, allumeur, perche a lanterne (24x32)
# ----------------------------------------------------------------------------
def hero_head(s, x0, y0, d):
    if d == "down":
        skin = [(2, 7), (1, 8), (0, 9), (1, 8), (1, 8), (0, 9), (0, 9), (1, 8), (1, 8), (2, 7), (3, 6)]
        s.spans(x0, y0, skin, "skin")
        for yy in range(1, 11):               # ombre cote droit du visage
            s.p(x0 + skin[yy][1], y0 + yy, "skin_dk") if 3 <= yy <= 6 else None
        # cheveux
        for yy, (a, b) in enumerate([(2, 7), (1, 8), (0, 9)]):
            for xx in range(a, b + 1):
                s.p(x0 + xx, y0 + yy, hair_col(xx, yy))
        for yy in range(3, 7):
            for xx in (1, 8):
                s.p(x0 + xx, y0 + yy, hair_col(xx, yy, 2))
        for xx in (0, 9):
            s.p(x0 + xx, y0 + 5, "skin")
            s.p(x0 + xx, y0 + 6, "skin_dk")
        s.p(x0 + 2, y0 + 3, hair_col(2, 3)); s.p(x0 + 7, y0 + 3, hair_col(7, 3))
        # frange / sourcils
        s.p(x0 + 3, y0 + 3, "hair"); s.p(x0 + 4, y0 + 3, "hair_dk")
        s.p(x0 + 5, y0 + 3, "hair_dk"); s.p(x0 + 6, y0 + 3, "hair")
        # yeux, nez
        s.p(x0 + 3, y0 + 4, "ol_slate"); s.p(x0 + 6, y0 + 4, "ol_slate")
        s.p(x0 + 4, y0 + 5, "skin_hi"); s.p(x0 + 5, y0 + 5, "skin_dk")
        s.p(x0 + 2, y0 + 5, "skin_hi")
        # barbe poivre et sel
        for yy, (a, b) in zip(range(7, 11), [(1, 8), (1, 8), (2, 7), (3, 6)]):
            for xx in range(a, b + 1):
                s.p(x0 + xx, y0 + yy, beard_col(xx, yy))
        s.p(x0 + 4, y0 + 7, "skin_dk"); s.p(x0 + 5, y0 + 7, "skin_dk")   # bouche sous la moustache
        s.p(x0 + 2, y0 + 6, "skin_hi")
    elif d == "up":
        skin = [(2, 7), (1, 8), (0, 9), (1, 8), (1, 8), (0, 9), (0, 9), (1, 8), (1, 8), (2, 7), (3, 6)]
        s.spans(x0, y0, skin, "skin")
        for yy in range(0, 10):
            a, b = skin[yy]
            for xx in range(a, b + 1):
                if yy in (5, 6) and xx in (0, 9):
                    s.p(x0 + xx, y0 + yy, "skin" if xx == 0 else "skin_dk")
                    continue
                s.p(x0 + xx, y0 + yy, hair_col(xx, yy, 1))
        for (xx, yy) in ((5, 2), (6, 2), (6, 3), (5, 1)):
            s.p(x0 + xx, y0 + yy, "hair_dk")
        s.rect(x0 + 3, y0 + 10, x0 + 6, y0 + 10, "skin_dk")
    else:  # left (profil, visage a gauche)
        skin = [(3, 8), (2, 9), (1, 9), (1, 9), (1, 9), (0, 9), (1, 9), (1, 8), (2, 8), (3, 7), (4, 7)]
        s.spans(x0, y0, skin, "skin")
        for yy in range(0, 4):
            a, b = skin[yy]
            for xx in range(a, b + 1):
                s.p(x0 + xx, y0 + yy, hair_col(xx, yy))
        for yy in range(3, 9):               # cheveux derriere la tete
            a = {3: 4, 4: 5, 5: 6, 6: 7, 7: 7, 8: 7}[yy]
            for xx in range(a, skin[yy][1] + 1):
                s.p(x0 + xx, y0 + yy, hair_col(xx, yy, 2))
        s.p(x0 + 2, y0 + 3, "hair"); s.p(x0 + 3, y0 + 3, "hair_dk")        # frange
        s.p(x0 + 2, y0 + 4, "ol_slate")                                    # oeil
        s.p(x0 + 0, y0 + 5, "skin_hi"); s.p(x0 + 1, y0 + 5, "skin")        # nez
        s.p(x0 + 5, y0 + 5, "skin_dk"); s.p(x0 + 5, y0 + 6, "skin_dk")      # oreille
        for yy, (a, b) in zip(range(7, 10), [(1, 6), (2, 7), (3, 6)]):
            for xx in range(a, b + 1):
                s.p(x0 + xx, y0 + yy, beard_col(xx, yy))
        s.p(x0 + 1, y0 + 7, "skin_dk")
        s.p(x0 + 2, y0 + 6, "skin_dk")


def pole(s, hand, tip, butt=0.35):
    """Perche : du pied (prolonge derriere la main) jusqu'a la lanterne (centre = tip)."""
    vx, vy = tip[0] - hand[0], tip[1] - hand[1]
    bx, by = hand[0] - vx * butt, hand[1] - vy * butt
    s.line(bx, by, tip[0], tip[1], "wood")
    # reflets de bois
    n = int(max(abs(vx), abs(vy)))
    for i in range(2, n, 4):
        s.p(hand[0] + vx * i / max(n, 1), hand[1] + vy * i / max(n, 1), "wood_hi")


def hero_front(s, back, bob=0, ll=0, rr=0, al=0, ar=0, hand=(4, 22), tip=(3, 5), dx=0,
               lit_left=True, hand_up=False):
    """Heros vu de face (down) ou de dos (up). Le bras-perche est a gauche (down)."""
    hx = 7 + dx
    top = 15 + bob
    # jambes / bottes
    for lx, off in ((8 + dx, ll), (14 + dx, rr)):
        s.rect(lx, 27, lx + 3, 27, "slate")
        s.rect(lx, 28, lx + 3, 28 + max(off, 0), "coat_dk")
        s.rect(lx, 28, lx + 3, 28, "wood")
        if off < 0:
            s.rect(lx, 28, lx + 3, 28, "coat_dk")
    # perche derriere le corps
    pole(s, hand, tip)
    # manteau
    for y in range(top + 1, 27):
        flare = 1 if y >= 24 else 0
        xl, xr = 7 + dx - flare, 16 + dx + flare
        if y == top + 1:
            xl, xr = 8 + dx, 15 + dx
        s.rect(xl, y, xr, y, "coat")
        if lit_left:
            s.p(xl, y, "coat_hi"); s.p(xl + 1, y, "coat_hi") if y % 2 == 0 else None
            s.p(xr, y, "coat_dk"); s.p(xr - 1, y, "coat_dk")
        else:
            s.p(xr, y, "coat_hi"); s.p(xr - 1, y, "coat_hi") if y % 2 == 0 else None
            s.p(xl, y, "coat_dk"); s.p(xl + 1, y, "coat_dk")
    s.rect(6 + dx, 26, 17 + dx, 26, "coat_dk")      # ourlet
    for xx in range(7 + dx, 17 + dx, 3):
        s.p(xx, 25, "amber_dk")                               # liseré d'ambre au bas du manteau
    # boutonniere centrale
    cxm = 11 + dx
    if not back:
        s.rect(cxm, top + 3, cxm + 1, 25, "coat_dk")
        for yy in (top + 4, top + 7, top + 10):
            if yy < 22 or yy == top + 10:
                s.p(cxm - 2, yy, "amber"); s.p(cxm + 3, yy, "amber")
    else:
        s.rect(cxm, top + 3, cxm, 25, "coat_dk")             # couture du dos
        s.rect(cxm - 3, top + 4, cxm + 4, top + 4, "coat_dk")  # pli d'epaule
    # ceinture
    by = top + 8
    s.rect(7 + dx, by, 16 + dx, by, "coat_dk")
    s.rect(7 + dx, by + 1, 16 + dx, by + 1, "wood")
    if not back:
        s.rect(cxm, by, cxm + 1, by + 1, "amber")
        s.p(cxm, by, "amber_hi")
    else:
        s.p(cxm, by + 1, "amber_dk")
    # echarpe (sel/marais)
    s.rect(8 + dx, top, 15 + dx, top + 1, "teal")
    s.rect(8 + dx, top, 11 + dx, top, "teal_hi")
    if not back:
        s.rect(8 + dx, top + 1, 15 + dx, top + 1, "teal_dk")
        s.rect(13 + dx, top + 2, 14 + dx, top + 5, "teal")
        s.rect(14 + dx, top + 3, 14 + dx, top + 5, "teal_dk")
        s.p(13 + dx, top + 5, "teal_hi")
    # bras
    ay = top + 3
    ha_y = hand[1]
    s.thick((5 + dx, ay), (hand[0], ha_y - 1), "coat", "coat")
    s.line(5 + dx, ay, hand[0], ha_y - 1, "coat_hi")
    s.rect(hand[0] - 1, ha_y, hand[0], ha_y + 1, "skin")      # poing sur la perche
    s.p(hand[0] - 1, ha_y, "skin_hi")
    # bras libre
    fy = top + 11 + ar
    s.thick((17 + dx, ay), (17 + dx, fy - 1), "coat", "coat_dk")
    s.rect(17 + dx, fy, 18 + dx, fy + 1, "skin_dk")
    # tete
    hero_head(s, hx, 4 + bob, "up" if back else "down")
    lantern(s, tip[0], tip[1])


def hero_side(s, bob=0, fl=0, bl=0, lf=0, lb=0, hand=(7, 22), tip=(4, 5), dx=0, arm_swing=0):
    """Heros de profil gauche."""
    top = 15 + bob
    # jambes (arriere puis avant)
    for cx, off, lift in ((14 + dx + bl, 0, lb), (11 + dx + fl, 0, lf)):
        s.rect(cx - 1, 27, cx + 1, 27, "slate")
        s.rect(cx - 1, 28, cx + 1, 29 - lift, "coat_dk")
        s.rect(cx - 1, 28, cx + 1, 28, "wood")
        s.p(cx - 2, 29 - lift, "coat_dk")                     # pointe de botte
    pole(s, hand, tip)
    # manteau (profil)
    for y in range(top + 1, 27):
        flare = 1 if y >= 24 else 0
        xl, xr = 9 + dx, 17 + dx + flare
        if y == top + 1:
            xl, xr = 10 + dx, 16 + dx
        s.rect(xl, y, xr, y, "coat")
        s.p(xl, y, "coat_hi")
        s.p(xr, y, "coat_dk")
        s.p(xr - 1, y, "coat_dk")
    s.rect(9 + dx, 26, 18 + dx, 26, "coat_dk")
    for xx in range(10 + dx, 19 + dx, 3):
        s.p(xx, 25, "amber_dk")
    by = top + 8
    s.rect(9 + dx, by, 17 + dx, by, "coat_dk")
    s.rect(9 + dx, by + 1, 17 + dx, by + 1, "wood")
    s.p(10 + dx, by, "amber_hi"); s.p(10 + dx, by + 1, "amber")
    s.rect(11 + dx, top + 3, 11 + dx, top + 6, "coat_dk")      # patte de col
    # echarpe + queue qui flotte
    s.rect(10 + dx, top, 16 + dx, top + 1, "teal")
    s.rect(10 + dx, top, 12 + dx, top, "teal_hi")
    s.rect(16 + dx, top + 2, 18 + dx, top + 3, "teal_dk")
    s.p(18 + dx, top + 4, "teal_dk")
    # bras proche (tient la perche)
    sh = (12 + dx, top + 3)
    s.thick((sh[0] - 1, sh[1]), (hand[0] + 1, hand[1] - 1), "coat", "coat")
    s.p(sh[0] - 1, sh[1], "coat_hi")
    s.rect(hand[0], hand[1] - 1, hand[0] + 1, hand[1], "skin")
    s.p(hand[0], hand[1] - 1, "skin_hi")
    # bras lointain : bout de manche derriere le torse
    s.rect(16 + dx, top + 4 + arm_swing, 17 + dx, top + 9 + arm_swing, "coat_dk")
    s.rect(16 + dx, top + 10 + arm_swing, 17 + dx, top + 10 + arm_swing, "skin_dk")
    hero_head(s, 8 + dx, 4 + bob, "left")
    lantern(s, tip[0], tip[1])


def hero_frames():
    """9 images x 4 directions : idle(2) walk(4) attack(3)."""
    out = {d: [] for d in DIRS}

    def mk(w=24, h=32):
        s = Spr(w, h)
        return s

    def finish(s, sh=(12, 29.5, 8.5, 2.2)):
        s.shadow(*sh)
        return s

    # ---- down ----
    seq = [
        dict(bob=0), dict(bob=1),                                                     # idle
        dict(ll=1, rr=-1, al=0, ar=1, tip=(2, 5), hand=(4, 22)),                       # walk 4
        dict(bob=-1, tip=(3, 5), hand=(4, 21)),
        dict(ll=-1, rr=1, ar=-1, tip=(4, 5), hand=(4, 22)),
        dict(bob=-1, tip=(3, 5), hand=(4, 21)),
        dict(bob=-1, hand=(4, 16), tip=(3, 3)),                                        # attack : armement
        dict(bob=1, dx=0, hand=(6, 23), tip=(8, 29), ll=1, rr=0),                      # frappe
        dict(bob=0, hand=(5, 22), tip=(5, 26)),                                        # retour
    ]
    for i, kw in enumerate(seq):
        s = mk()
        hero_front(s, False, **kw)
        if i == 7:
            s.arc(9, 15, 12, 160, 95, "mist_hi", 200)
            s.arc(9, 15, 10, 150, 100, "mist_hi", 110)
        if i == 8:
            s.arc(9, 15, 12, 100, 88, "mist_hi", 90)
        finish(s)
        out["down"].append(s)

    # ---- up ---- (perche a droite)
    seq = [
        dict(bob=0, hand=(20, 22), tip=(21, 5)), dict(bob=1, hand=(20, 22), tip=(21, 5)),
        dict(ll=1, rr=-1, ar=1, tip=(22, 5), hand=(20, 22)),
        dict(bob=-1, tip=(21, 5), hand=(20, 21)),
        dict(ll=-1, rr=1, ar=-1, tip=(20, 5), hand=(20, 22)),
        dict(bob=-1, tip=(21, 5), hand=(20, 21)),
        dict(bob=0, hand=(19, 23), tip=(21, 28), ll=0, rr=0),                          # armement : perche en arriere
        dict(bob=-1, hand=(18, 16), tip=(14, 2)),                                       # frappe vers le haut
        dict(bob=0, hand=(19, 19), tip=(17, 8)),
    ]
    for i, kw in enumerate(seq):
        s = mk()
        # en vue de dos, le bras-perche est a droite : on dessine le corps miroir puis on retourne
        m = Spr(24, 32)
        kw2 = dict(kw)
        kw2["hand"] = (23 - kw["hand"][0] if "hand" in kw else 19, kw["hand"][1] if "hand" in kw else 22)
        kw2["tip"] = (23 - kw["tip"][0] if "tip" in kw else 20, kw["tip"][1] if "tip" in kw else 5)
        kw2["lit_left"] = True
        hero_front(m, True, **kw2)
        s = m.mirror()
        if i == 7:
            s.arc(14, 17, 13, 250, 290, "mist_hi", 200)
        if i == 8:
            s.arc(14, 17, 13, 285, 300, "mist_hi", 100)
        finish(s)
        out["up"].append(s)

    # ---- left ---- (perche devant, a gauche)
    seq = [
        dict(bob=0), dict(bob=1),
        dict(fl=-2, bl=2, lf=0, lb=1, arm_swing=-1),
        dict(bob=-1, fl=0, bl=0, hand=(7, 21), tip=(4, 5)),
        dict(fl=2, bl=-2, lf=1, lb=0, arm_swing=1),
        dict(bob=-1, fl=0, bl=0, hand=(7, 21), tip=(4, 5)),
        dict(bob=-1, dx=1, hand=(12, 20), tip=(19, 12), fl=1, bl=1),                    # armement : en arriere
        dict(bob=0, dx=-1, hand=(7, 21), tip=(3, 21), fl=-2, bl=2, lb=1),                # frappe horizontale
        dict(bob=0, hand=(7, 22), tip=(4, 17)),
    ]
    for i, kw in enumerate(seq):
        s = mk()
        hero_side(s, **kw)
        if i == 7:
            s.arc(13, 19, 12, 195, 240, "mist_hi", 200)
        if i == 8:
            s.arc(13, 19, 12, 245, 258, "mist_hi", 100)
        finish(s)
        out["left"].append(s)
    out["right"] = [x.mirror() for x in out["left"]]
    return out


# ----------------------------------------------------------------------------
# RENARDE BRINDILLE : queue-lanterne luisante d'ambre (24x20)
# ----------------------------------------------------------------------------
FUR, FUR_HI, FUR_SH, LEG, LEG_FAR, CREAM = "amber_dk", "amber", "coat", "coat", "coat_dk", "sand_hi"


def fox_tail(s, pts, radii, tip_glow=True):
    """Queue en chaine de disques : pelage -> ambre lumineux -> coeur incandescent."""
    cols = [FUR, FUR, "amber", "amber_hi", "amber_hi"]
    n = len(pts)
    for i, ((x, y), r) in enumerate(zip(pts, radii)):
        c = cols[min(i + (5 - n), 4)] if n < 5 else cols[i]
        s.disc(x, y, r, c)
    tx, ty = pts[-1]
    s.disc(tx, ty, max(radii[-1] - 1.2, 0.8), "amber_core")
    if tip_glow:
        s.glow(tx, ty, 5.0, 8.0, 70, 26)


def fox_side(s, bob=0, dx=0, legs=(0, 0, 0, 0), lifts=(0, 0, 0, 0), hdx=0, hdy=0, tail_dy=0,
             opn=False, squash=0.0, tail_up=0):
    """Renarde de profil gauche. legs = decalage x (av. proche, av. loin, ar. proche, ar. loin)."""
    gy = 16
    s.shadow(12 + dx * 0.5, 17.5, 9, 1.8, 80)
    # pattes lointaines
    for lx, off, lift in ((9 + dx + legs[1], 0, lifts[1]), (17 + dx + legs[3], 0, lifts[3])):
        s.rect(lx, 12 + bob, lx + 1, gy - lift, LEG_FAR)
    # queue
    t0 = [(19 + dx, 10 + bob), (21 + dx, 8.4 + bob + tail_dy), (21.6 + dx, 6.2 + bob + tail_dy + tail_up),
          (20.6 + dx, 4.2 + bob + tail_dy + tail_up)]
    fox_tail(s, t0, [2.2, 2.6, 2.6, 2.3])
    # corps
    s.ell(13 + dx, 10.5 + bob, 6.6, 3.7 - squash, FUR)
    s.ell(13 + dx, 9.2 + bob, 5.4, 1.6, FUR_HI)                 # dos eclaire
    s.rect(9 + dx, 13 + bob, 16 + dx, 13 + bob, CREAM)            # ventre clair
    s.rect(7 + dx, 12 + bob, 9 + dx, 13 + bob, CREAM)            # poitrail
    s.rect(18 + dx, 12 + bob, 19 + dx, 12 + bob, FUR_SH)
    # pattes proches
    for lx, off, lift in ((7 + dx + legs[0], 0, lifts[0]), (16 + dx + legs[2], 0, lifts[2])):
        s.rect(lx, 12 + bob, lx + 1, gy - lift, LEG)
        s.p(lx - 1 if lx < 12 else lx, gy - lift, "coat_dk")        # patte
        s.p(lx, gy - lift, "coat_dk"); s.p(lx + 1, gy - lift, "coat_dk")
    # tete
    hx, hy = 5 + dx + hdx, 8 + bob + hdy
    s.ell(hx + 1, hy, 3.9, 3.3, FUR)
    s.ell(hx + 1, hy - 1, 3.0, 1.6, FUR_HI)
    # oreilles
    s.p(hx + 1, hy - 5, FUR); s.p(hx + 1, hy - 4, "coat"); s.p(hx + 2, hy - 4, FUR)
    s.p(hx, hy - 3, FUR); s.p(hx + 2, hy - 3, FUR); s.p(hx + 1, hy - 3, "coat_dk")
    s.p(hx + 4, hy - 4, FUR); s.p(hx + 5, hy - 3, FUR); s.p(hx + 4, hy - 3, "coat_dk")
    # museau
    s.rect(hx - 4, hy + 1, hx - 1, hy + 2, FUR)
    s.rect(hx - 3, hy + 2, hx + 1, hy + 3, CREAM)
    if opn:
        s.rect(hx - 3, hy + 2, hx - 1, hy + 2, "ol_slate")
        s.rect(hx - 3, hy + 3, hx, hy + 3, CREAM)
        s.p(hx - 2, hy + 2, "amber_core")  # croc
        s.p(hx - 3, hy + 4, CREAM)
    s.p(hx - 4, hy + 1, "ol_slate")        # truffe
    s.p(hx - 1, hy - 0, "ol_slate")        # oeil


def fox_ears(s, hy, front):
    """Oreilles pointues de renard (2 triangles)."""
    left = [(0, [8]), (1, [8, 9]), (2, [7, 8, 9]), (3, [7, 8, 9, 10])]
    for dy_, xs in left:
        for x in xs:
            inner = front and ((x == 8 and dy_ >= 2) or (x == 9 and dy_ >= 3))
            for xx in (x, 23 - x):
                s.p(xx, hy - 6 + dy_, "coat_dk" if inner else FUR)


def fox_front(s, back, bob=0, dy=0, lp=(0, 0), tdy=0, opn=False, hdy=0, sniff=0, squash=0.0):
    """Renarde de face (down) ou de dos (up)."""
    s.shadow(12, 17.6, 8.5, 1.8, 80)
    by = 13.6 + bob + dy
    if not back:
        pts = [(16, by + 0.4), (18, by - 2.2), (19.2, by - 5 + tdy), (18.6, by - 8 + tdy)]
        fox_tail(s, pts, [2.2, 2.5, 2.5, 2.2])
        s.ell(12, by, 5.6, 3.6 - squash, FUR)
        s.ell(12, by - 1.4, 4.2, 1.5, FUR_HI)
        s.rect(10, int(by) + 1, 13, int(by) + 2, CREAM)                  # plastron
        for k, lx in enumerate((8, 14)):
            ly = 16 + lp[k] + dy
            s.rect(lx, int(by) + 1, lx + 1, ly, LEG)
            s.rect(lx, ly, lx + 1, ly, "coat_dk")
            if lp[k] >= 0:
                s.p(lx, ly - 1, CREAM)
        hy = 7 + bob + dy + hdy + sniff
        fox_ears(s, hy, True)
        s.ell(12, hy, 4.6, 3.3, FUR)
        s.ell(12, hy - 1.4, 3.6, 1.4, FUR_HI)
        # joues claires + museau pointu
        for yy, (a, b) in zip(range(hy + 1, hy + 5), [(8, 15), (9, 14), (10, 13), (11, 12)]):
            s.rect(a, yy, b, yy, CREAM)
        s.p(9, hy, "ol_slate"); s.p(14, hy, "ol_slate")
        s.p(9, hy - 1, "amber_hi"); s.p(14, hy - 1, "amber_hi")
        s.p(11, hy + 4, "ol_slate"); s.p(12, hy + 4, "ol_slate")
        if opn:
            s.rect(11, hy + 5, 12, hy + 6, "ol_slate")
            s.p(10, hy + 4, "amber_core"); s.p(13, hy + 4, "amber_core")
    else:
        for k, lx in enumerate((8, 14)):
            s.rect(lx, int(by), lx + 1, 16 + lp[k] + dy, LEG_FAR)
        s.ell(12, by - 0.4, 5.6, 3.9 - squash, FUR)
        s.ell(12, by - 2.0, 4.2, 1.5, FUR_HI)
        hy = 7 + bob + dy + hdy
        fox_ears(s, hy, False)
        s.ell(12, hy, 4.4, 3.3, FUR)
        s.ell(12, hy - 1.2, 3.4, 1.4, FUR_HI)
        s.rect(11, hy + 3, 12, hy + 3, FUR_SH)
        pts = [(12, by + 0.6), (13.5, by + 1.8), (15.8, by + 2.6 + tdy), (18.2, by + 2.2 + tdy)]
        fox_tail(s, pts, [2.4, 2.7, 2.7, 2.4])


def fox_sniff_side(s, ph):
    """Museau au sol, queue qui ondule doucement."""
    fox_side(s, bob=1, hdx=-1, hdy=3 + (1 if ph == 1 else 0), tail_dy=(0, -1, 0)[ph], tail_up=-1, squash=0.2)


def fox_frames():
    out = {d: [] for d in DIRS}
    idle = [dict(), dict(bob=0, hdy=1, tail_dy=1)]
    walk = [
        dict(bob=0, legs=(-2, 2, 2, -2), lifts=(0, 1, 0, 1), tail_dy=0),
        dict(bob=-1, legs=(0, 0, 0, 0), lifts=(1, 0, 1, 0), tail_dy=-1),
        dict(bob=0, legs=(2, -2, -2, 2), lifts=(1, 0, 1, 0), tail_dy=0),
        dict(bob=-1, legs=(0, 0, 0, 0), lifts=(0, 1, 0, 1), tail_dy=1),
    ]
    atk = [
        dict(bob=1, dx=0, squash=0.7, hdx=1, hdy=1, tail_up=0, legs=(1, 1, 1, 1)),
        dict(bob=-1, dx=-3, legs=(-3, -3, 3, 3), lifts=(1, 1, 0, 0), opn=True, hdx=-1, tail_dy=1, squash=-0.3),
        dict(bob=0, dx=-1, legs=(-1, -1, 1, 1), opn=False, hdx=0),
    ]
    for kw in idle + walk + atk:
        s = Spr(24, 20)
        fox_side(s, **kw)
        out["left"].append(s)
    out["right"] = [x.mirror() for x in out["left"]]

    fidle = [dict(), dict(hdy=1, bob=0, tdy=1)]
    fwalk = [dict(bob=0, lp=(1, -1), tdy=0), dict(bob=-1, lp=(0, 0), tdy=-1),
             dict(bob=0, lp=(-1, 1), tdy=0), dict(bob=-1, lp=(0, 0), tdy=1)]
    fatk_d = [dict(bob=1, squash=0.7, hdy=1, tdy=-1), dict(bob=0, dy=3, hdy=1, opn=True, lp=(1, 1), tdy=1, squash=-0.2),
              dict(bob=0, dy=1)]
    fatk_u = [dict(bob=1, squash=0.7, tdy=-1), dict(bob=0, dy=-3, lp=(-1, -1), tdy=1, squash=-0.2),
              dict(bob=0, dy=-1)]
    for kw in fidle + fwalk + fatk_d:
        s = Spr(24, 20); fox_front(s, False, **kw); out["down"].append(s)
    for kw in fidle + fwalk + fatk_u:
        s = Spr(24, 20); fox_front(s, True, **kw); out["up"].append(s)

    sn = {"down": [], "left": [], "right": []}
    for ph in range(3):
        s = Spr(24, 20)
        fox_front(s, False, bob=1, hdy=2, sniff=1 if ph == 1 else 0, tdy=(0, -1, 0)[ph], squash=0.2)
        sn["down"].append(s)
        s = Spr(24, 20); fox_sniff_side(s, ph); sn["left"].append(s)
    sn["right"] = [x.mirror() for x in sn["left"]]
    return out, sn


# ----------------------------------------------------------------------------
# BRUMERON : volute de brume, deux yeux pales (24x24)
# ----------------------------------------------------------------------------
def brumeron_frame(kind, i):
    s = Spr(24, 24)
    ph = i / 4.0 * 2 * math.pi
    if kind == "idle":
        bob = round(math.sin(ph) * 1.0)
        sw = math.sin(ph) * 1.6
        lean = 0.0
        squash = 0
    elif kind == "walk":
        bob = round(math.sin(ph * 2) * 1.0)
        sw = math.sin(ph) * 2.4
        lean = math.sin(ph) * 0.8
        squash = 0
    else:  # hit
        bob = 1
        sw = (-1.6, 1.6)[i % 2]
        lean = (-1.2, 1.2)[i % 2]
        squash = 1
    cy = 9.2 + bob + squash * 1.0
    circles = [
        (12 + lean, cy - 0.3, 6.6 + squash * 0.8),
        (12 + lean * 0.5, 14.2 + bob * 0.6 + squash * 0.6, 4.8 + squash * 0.7),
        (12 + sw * 0.5, 18.0, 3.3),
        (12 + sw * 1.0, 20.6, 2.1),
        (12 + sw * 1.7, 22.5, 1.1),
        (4.2 + lean, 13.4 + bob + math.sin(ph) * 1.3, 1.9),        # volutes laterales
        (2.0 + lean, 15.6 + bob + math.sin(ph + 1) * 1.5, 1.1),
        (19.8 + lean, 13.4 + bob - math.sin(ph) * 1.3, 1.9),
        (22.0 + lean, 15.6 + bob - math.sin(ph + 1) * 1.5, 1.1),
        (16.0 + lean + math.sin(ph) * 1.2, 2.4 + bob, 1.2),        # meche de brume sur le crane
    ]
    mask = {}
    for y in range(24):
        for x in range(24):
            px_, py_ = x + 0.5, y + 0.5
            v = 0.0
            for cx, cy2, r in circles:
                d2 = (px_ - cx) ** 2 + (py_ - cy2) ** 2
                R2 = (r * 1.9) ** 2
                if d2 < R2:
                    v += (1 - d2 / R2) ** 3
            v /= 0.44          # seuil : >= 1.0 = dans la brume
            if v >= 1.0:
                mask[(x, y)] = v
    hi_c = (9.5 + lean, cy - 3)
    for (x, y), v in mask.items():
        d_hi = math.hypot(x - hi_c[0], y - hi_c[1])
        if kind == "hit":
            col = "mist_hi" if v > 1.25 or (x + y) % 2 else "mist"
        elif v < 1.22:
            col = "mist" if (x < 12 and y < 14) else "mist_dk"
        elif d_hi < 3.2:
            col = "mist_hi"
        elif y > 17 + bob and v < 2.4:
            col = "mist_dk"
        else:
            col = "mist"
        s.p(x, y, col)
    # volutes internes : deux croissants de brume sombre qui tournent
    if kind != "hit":
        for arm in (0.0, math.pi):
            for k in range(9):
                a = ph + arm + k * 0.16 - 0.6
                x = 12 + lean + 3.6 * math.cos(a)
                y = cy + 6.0 + 2.6 * math.sin(a)
                if mask.get((int(x), int(y)), 0) > 1.5:
                    s.p(x, y, "mist_dk")
    # yeux pales dans des orbites sombres
    ey = int(round(cy)) - 1
    for ex in (9, 14):
        ex = ex + int(round(lean * 0.6))
        if kind == "hit":
            for k in range(3):
                s.p(ex + k, ey + 1 - (k % 2) * 1 if k != 1 else ey + 2, "slate_dk")
            s.p(ex, ey, "slate_dk"); s.p(ex + 2, ey, "slate_dk"); s.p(ex + 1, ey + 1, "slate_dk")
            s.p(ex, ey + 2, "slate_dk"); s.p(ex + 2, ey + 2, "slate_dk")
        else:
            s.rect(ex - 1, ey - 1, ex + 2, ey + 3, "slate_dk")
            s.rect(ex, ey, ex + 1, ey + 2, "amber_core")
            s.p(ex + 1, ey + 2, "amber_hi")
            s.p(ex - 1, ey - 1, None); s.p(ex + 2, ey - 1, None)
    if kind == "hit":
        for (x, y) in ((3, 4), (20, 5), (6, 1), (18, 1), (22, 11), (1, 10)):
            s.fx(x, y, "amber_hi", 230)
    return s


def brumeron_frames():
    fr = [brumeron_frame("idle", i) for i in range(4)]
    fr += [brumeron_frame("walk", i) for i in range(4)]
    fr += [brumeron_frame("hit", i) for i in range(2)]
    return fr


# ----------------------------------------------------------------------------
# GASPARD le passeur (24x32) - vieux passeur, chapeau de paille, cire verte, perche
# ----------------------------------------------------------------------------
def gaspard_frame(b):
    s = Spr(24, 32)
    s.shadow(12, 29.5, 8, 2.0, 90)
    # bottes de marais
    s.rect(7, 28, 10, 29, "coat_dk"); s.rect(13, 28, 16, 29, "coat_dk")
    s.rect(7, 28, 10, 28, "wood"); s.rect(13, 28, 16, 28, "wood")
    # perche de passeur (planteee a droite) + crochet de fer + corde enroulee
    s.line(20, 3, 20, 29, "wood")
    for yy in range(5, 28, 4):
        s.p(20, yy, "wood_hi")
    s.rect(19, 2, 21, 2, "stone_hi"); s.p(21, 3, "stone"); s.p(19, 3, "stone")
    for yy in (6, 7, 8):
        s.rect(19, yy, 21, yy, "sand" if yy % 2 else "sand_dk")
    # manteau de cire
    top = 15 + b
    for y in range(top + 1, 28):
        flare = 1 if y >= 24 else 0
        xl, xr = 6 - flare, 17 + flare
        if y == top + 1:
            xl, xr = 7, 16
        s.rect(xl, y, xr, y, "teal_dk")
        s.p(xl, y, "teal"); s.p(xl + 1, y, "teal") if y % 3 == 0 else None
        s.p(xr, y, "teal_deep"); s.p(xr - 1, y, "teal_deep")
    s.rect(5, 27, 18, 27, "teal_deep")
    s.rect(9, top + 9, 14, top + 11, "teal_deep")                    # poche
    s.rect(9, top + 9, 14, top + 9, "teal")
    # corde en ceinture
    by = top + 6
    for xx in range(6, 18):
        s.p(xx, by, "sand" if xx % 2 else "sand_dk")
    s.p(11, by + 1, "sand"); s.p(12, by + 1, "sand_dk"); s.p(12, by + 2, "sand")
    # bras vers la perche
    s.thick((16, top + 3), (18, top + 5), "teal", "teal_dk")
    s.rect(19, top + 5, 20, top + 6, "skin_dk")
    s.rect(18, top + 9, 19, top + 10, "skin_dk")
    s.thick((15, top + 7), (18, top + 9), "teal", "teal_dk")
    # tete : barbe blanche
    hy = 9 + b
    s.spans(7, hy, [(1, 8), (0, 9), (0, 9), (0, 9), (1, 8), (1, 8), (2, 7), (3, 6)], "mist_hi")
    for yy in range(hy, hy + 8):
        for xx in range(0, 10):
            if (7 + xx, yy) in s.fill and ((xx * 3 + yy) % 5 == 0 or xx >= 8):
                s.p(7 + xx, yy, "mist")
    s.rect(7 + 4, hy + 4, 7 + 5, hy + 4, "skin_dk")      # bouche
    s.rect(8, hy - 1, 15, hy, "skin")                      # visage sous le chapeau
    s.rect(8, hy - 1, 15, hy - 1, "skin_dk")
    s.p(9, hy + 1, "ol_slate"); s.p(14, hy + 1, "ol_slate")
    s.p(9, hy, "mist"); s.p(14, hy, "mist")                # sourcils broussailleux
    s.rect(8, hy + 1, 15, hy + 2, "skin")
    s.p(9, hy + 1, "ol_slate"); s.p(14, hy + 1, "ol_slate")
    s.p(11, hy + 2, "skin_dk"); s.p(12, hy + 2, "skin_dk")
    # moustache + pipe
    s.rect(8, hy + 3, 15, hy + 3, "mist_hi")
    s.p(15, hy + 4, "wood"); s.p(16, hy + 4, "wood"); s.p(17, hy + 3, "coat_dk"); s.p(17, hy + 2, "amber")
    s.fx(17, hy + 1, "amber_hi", 170)
    # chapeau de paille
    cy = 6 + b
    s.ell(11.5, cy + 1.5, 8.2, 2.8, "sand")
    s.ell(11.5, cy + 0.5, 7.2, 1.6, "sand_hi")
    s.ell(11.5, cy - 1.8, 4.6, 3.2, "sand")
    s.ell(11.5, cy - 2.6, 3.6, 1.8, "sand_hi")
    s.rect(7, cy - 0, 16, cy, "coat")                          # ruban
    for xx in range(4, 20, 2):
        s.p(xx, cy + 3, "sand_dk")
    return s


def gaspard_frames():
    return [gaspard_frame(0), gaspard_frame(1)]


# ----------------------------------------------------------------------------
# TUILES 16x16 (opaques, raccordables)
# ----------------------------------------------------------------------------
class Tile:
    def __init__(self, base):
        self.g = [[base] * 16 for _ in range(16)]

    def p(self, x, y, c):
        self.g[y % 16][x % 16] = c            # wrap : motifs raccordables

    def r(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.p(x, y, c)

    def get(self, x, y):
        return self.g[y % 16][x % 16]

    def img(self):
        im = Image.new("RGBA", (16, 16))
        px = im.load()
        for y in range(16):
            for x in range(16):
                px[x, y] = rgba(self.g[y][x])
        return im


def scatter(t, rng, n, col, shape="dot"):
    for _ in range(n):
        x, y = rng.randrange(16), rng.randrange(16)
        t.p(x, y, col)
        if shape == "dash":
            t.p(x + 1, y, col)
        elif shape == "blade":
            t.p(x, y - 1, col)


def t_water(phase):
    t = Tile("teal_dk")
    rng = random.Random(11)
    dashes = [(1, 2, 4), (9, 5, 3), (4, 9, 5), (11, 12, 3), (0, 14, 2), (12, 0, 2), (6, 6, 2)]
    sh = 5 * phase
    for (x, y, n) in dashes:
        for i in range(n):
            t.p(x + i + sh, y + (phase if i == 0 else 0), "teal")
        t.p(x + sh, y + phase, "teal_hi")
    for (x, y, n) in [(3, 4, 3), (10, 9, 4), (7, 13, 3), (13, 7, 2)]:
        for i in range(n):
            t.p(x + i - 2 * phase, y + 1, "teal_deep")
    for (x, y) in ([(5, 1), (13, 10), (2, 11)] if phase == 0 else [(8, 3), (1, 6), (11, 14)]):
        t.p(x, y, "mist_hi")
    return t


def t_sand(variant):
    t = Tile("sand")
    rng = random.Random(21 + variant)
    scatter(t, rng, 14, "sand_dk")
    scatter(t, rng, 9, "sand_hi")
    if variant:
        for x in range(0, 16):                         # rides de sable
            t.p(x, 5 + (1 if 4 < x < 9 else 0), "sand_dk") if x % 3 != 2 else None
            t.p(x, 12 + (1 if 8 < x < 13 else 0), "sand_dk") if x % 4 != 1 else None
        t.r(11, 2, 12, 2, "stone"); t.p(11, 1, "stone_hi"); t.p(12, 3, "stone_dk")   # galet
        t.p(3, 9, "mist"); t.p(4, 9, "mist_dk")                                      # coquillage
    return t


def t_grass(variant, flowers=False):
    t = Tile("moss")
    rng = random.Random(31 + variant)
    for _ in range(11):
        x, y = rng.randrange(16), rng.randrange(16)
        t.p(x, y, "moss_dk"); t.p(x, y + 1, "moss_dk")
        t.p(x + 1, y - 1 + 1, "moss_hi") if variant == 0 else t.p(x - 1, y, "moss_hi")
    scatter(t, rng, 7, "moss_hi")
    scatter(t, rng, 4, "moss_dk")
    if variant:
        t.r(3, 10, 5, 10, "moss_dk"); t.r(10, 3, 12, 3, "moss_dk")
    if flowers:
        for (x, y, pc) in ((3, 4, "mist_hi"), (11, 9, "amber_hi"), (7, 13, "mist")):
            t.p(x, y, "amber" if pc != "amber_hi" else "mist_hi")
            for dx_, dy_ in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                t.p(x + dx_, y + dy_, pc)
            t.p(x, y, "amber_hi")
    return t


def t_planks(variant):
    t = Tile("wood")
    if variant == 0:      # planches horizontales (4 px)
        for r in range(4):
            y0 = r * 4
            t.r(0, y0, 15, y0, "wood_hi")
            t.r(0, y0 + 3, 15, y0 + 3, "coat_dk")
            j = (r * 6 + 3) % 16
            t.r(j, y0, j, y0 + 2, "coat_dk")
            t.p(j + 2, y0 + 1, "amber_deep") if r % 2 == 0 else t.p(j - 2, y0 + 1, "amber_deep")
            for gx in range((r * 5) % 7, 16, 7):
                t.p(gx, y0 + 2, "coat")
                t.p(gx + 1, y0 + 1, "coat")
    else:                 # planches verticales (4 px)
        for c in range(4):
            x0 = c * 4
            t.r(x0, 0, x0, 15, "wood_hi")
            t.r(x0 + 3, 0, x0 + 3, 15, "coat_dk")
            j = (c * 7 + 2) % 16
            t.r(x0, j, x0 + 2, j, "coat_dk")
            t.p(x0 + 1, j + 2, "amber_deep"); t.p(x0 + 1, (j + 12) % 16, "amber_deep")
            for gy in range((c * 3) % 5, 16, 5):
                t.p(x0 + 2, gy, "coat")
                t.p(x0 + 1, gy + 1, "coat")
    return t


COBBLE_ROWS = [(0, 5, [6, 5, 5]), (5, 5, [4, 6, 6]), (10, 6, [5, 5, 6])]


def t_stone(variant):
    t = Tile("stone_dk")
    rng = random.Random(41 + variant)
    for (y0, h, ws) in COBBLE_ROWS:
        x = 0 if y0 != 5 else 2
        for w in ws:
            for yy in range(h - 1):
                for xx in range(w - 1):
                    t.p(x + xx, y0 + yy, "stone")
            t.r(x, y0, x + w - 2, y0, "stone_hi")
            t.p(x, y0 + 1, "stone_hi")
            for c in ((x, y0 + h - 2), (x + w - 2, y0 + h - 2), (x + w - 2, y0)):
                t.p(c[0], c[1], "stone_dk")                        # coins arrondis
            x += w
    if variant:
        for (x, y) in ((3, 2), (4, 3), (5, 3), (11, 7), (12, 8), (13, 8), (6, 13), (7, 12)):
            t.p(x, y, "moss_dk")
        for (x, y) in ((4, 2), (12, 7), (7, 13)):
            t.p(x, y, "moss")
        t.p(9, 1, "stone_dk"); t.p(9, 2, "stone_dk"); t.p(10, 3, "stone_dk")
    return t


def t_wall(window=False):
    t = Tile("slate_dk")
    for r in range(4):
        y0 = r * 4
        off = 0 if r % 2 == 0 else 4
        t.r(0, y0 + 3, 15, y0 + 3, "slate_dk")               # joint horizontal
        for k in range(0, 16, 8):
            x0 = k + off
            t.r(x0, y0, x0, y0 + 2, "slate_dk")                  # joint vertical
            t.r(x0 + 1, y0, x0 + 7, y0 + 2, "slate")
            t.r(x0 + 1, y0, x0 + 7, y0, "slate_hi")
            t.p(x0 + 4, y0 + 1, "slate_hi") if (k + r) % 3 == 0 else None
    # salpetre / sel sur le bas du mur
    for (x, y) in ((2, 13), (3, 14), (9, 14), (13, 13), (10, 15)):
        t.p(x, y, "mist_dk")
    if window:
        t.r(3, 3, 12, 12, "coat_dk")                          # encadrement bois
        t.r(4, 4, 11, 11, "amber")
        t.r(4, 4, 11, 4, "amber_hi")
        t.r(4, 4, 4, 11, "amber_hi")
        t.r(7, 4, 8, 11, "coat_dk"); t.r(4, 7, 11, 8, "coat_dk")    # croisillons
        t.r(5, 5, 6, 6, "amber_core"); t.r(9, 9, 10, 10, "amber_hi")
        t.r(2, 13, 13, 13, "wood_hi"); t.r(2, 14, 13, 14, "coat_dk")   # appui
    return t


def t_roof(ridge=False):
    t = Tile("coat_dk")
    for r in range(4):
        y0 = r * 4
        off = 0 if r % 2 == 0 else 4
        for k in range(0, 16, 8):
            x0 = k + off
            t.r(x0 + 1, y0, x0 + 6, y0 + 2, "coat")
            t.r(x0 + 1, y0, x0 + 6, y0, "coat_hi")
            t.p(x0 + 1, y0 + 1, "coat_hi")
            t.r(x0 + 2, y0 + 3, x0 + 5, y0 + 3, "coat_dk")       # bas arrondi (ombre)
            t.p(x0, y0 + 2, "coat_dk"); t.p(x0 + 7, y0 + 2, "coat_dk")
            t.p(x0 + 4, y0, "amber_dk") if (r + k) % 3 == 0 else None
    if ridge:
        t.r(0, 0, 15, 2, "amber_deep")
        t.r(0, 0, 15, 0, "amber_dk")
        for x in range(0, 16, 4):
            t.p(x, 1, "amber")
        t.r(0, 3, 15, 3, "ol_brown")
    return t


def t_door():
    t = Tile("slate_dk")
    # mur autour
    wall = t_wall()
    for y in range(16):
        for x in range(16):
            t.g[y][x] = wall.g[y][x]
    t.r(2, 1, 13, 15, "stone_dk")                            # linteau + cadre de pierre
    t.r(2, 1, 13, 1, "stone_hi")
    t.r(3, 2, 12, 15, "coat_dk")                             # bois sombre
    for x in (4, 7, 10):
        t.r(x, 3, x + 1, 15, "wood")
        t.r(x, 3, x, 15, "wood_hi")
    t.r(3, 2, 12, 2, "coat")
    t.r(3, 7, 12, 7, "slate")                                # bande de fer
    t.r(3, 12, 12, 12, "slate")
    t.p(4, 7, "stone_hi"); t.p(11, 7, "stone_hi"); t.p(4, 12, "stone_hi"); t.p(11, 12, "stone_hi")
    t.r(9, 9, 10, 10, "amber_dk"); t.p(9, 9, "amber_hi")     # poignee d'ambre
    t.r(2, 15, 13, 15, "sand_dk")                            # seuil
    t.r(3, 15, 12, 15, "sand")
    return t


def t_marsh(variant):
    t = Tile("teal_deep")
    rng = random.Random(51 + variant)
    for _ in range(5):
        x, y = rng.randrange(16), rng.randrange(16)
        t.r(x, y, x + 2, y, "moss_dk"); t.r(x + 1, y + 1, x + 3, y + 1, "moss_dk")
        t.p(x + 1, y, "moss")
    for _ in range(6):
        x, y = rng.randrange(16), rng.randrange(16)
        t.r(x, y, x + 1, y, "teal_dk")
    for _ in range(4):
        x, y = rng.randrange(16), rng.randrange(16)
        t.p(x, y, "teal")
    t.p(rng.randrange(16), rng.randrange(16), "teal_hi")
    if variant:
        t.p(7, 7, "mist_dk"); t.p(8, 7, "mist"); t.p(8, 6, "mist_hi")     # bulle de gaz du marais
    return t


def t_reed():
    t = t_marsh(0)
    stems = [(3, 15, 5, 0), (7, 15, 9, 1), (11, 15, 4, -1), (13, 15, 11, 0), (5, 15, 12, 1)]
    for (x, y0, y1, lean) in stems:
        for y in range(y1, y0 + 1):
            xx = x + (lean if y < (y0 + y1) // 2 else 0)
            t.p(xx, y, "moss" if (x + y) % 2 else "moss_hi")
        t.p(x + lean, y1 - 1, "moss_hi")
    for (x, y) in ((7, 2), (11, 1)):                          # quenouilles
        t.r(x, y, x, y + 2, "coat")
        t.p(x, y + 1, "wood"); t.p(x, y, "coat_dk")
        t.p(x - 1 if x == 7 else x + 1, y + 1, "coat")
    t.p(4, 2, "moss_hi"); t.p(3, 2, "moss"); t.p(2, 3, "moss"); t.p(13, 4, "moss_hi"); t.p(14, 5, "moss")
    return t


def ground_cobble():
    return t_stone(0)


def lamp_post(t, lit):
    # pied + fut + lanterne
    t.r(6, 14, 9, 15, "slate")
    t.r(6, 14, 9, 14, "slate_hi")
    t.r(7, 7, 8, 13, "slate")
    t.r(7, 7, 7, 13, "slate_hi")
    t.r(5, 6, 10, 6, "slate_dk")                              # collerette
    t.r(5, 1, 10, 5, "amber_deep")
    t.r(6, 2, 9, 5, "amber_core" if lit else "slate_hi")
    if lit:
        t.r(6, 2, 9, 2, "amber_hi"); t.r(6, 5, 9, 5, "amber"); t.r(6, 3, 6, 4, "amber_hi")
        t.r(7, 3, 8, 4, "amber_core")
    else:
        t.r(6, 2, 9, 5, "slate_hi")
        t.r(7, 3, 8, 4, "amber_dk"); t.p(6, 2, "mist")
    t.r(5, 0, 10, 0, "slate_dk")
    t.r(6, 0, 9, 0, "slate")


LIGHTEN = {"stone_dk": "stone", "stone": "stone_hi", "stone_hi": "sand_hi", "slate": "stone_dk",
           "slate_dk": "slate", "slate_hi": "stone"}


def t_lamp(lit):
    t = ground_cobble()
    if lit:                                                  # sol eclaire d'ambre (dither, palette fixe)
        base = ground_cobble()
        for y in range(16):
            for x in range(16):
                d = math.hypot(x - 7.5, y - 4.0)
                c = base.g[y][x]
                if d <= 5.5 and c in LIGHTEN:
                    t.g[y][x] = LIGHTEN[c]
                elif d <= 8.5 and (x + y) % 2 == 0 and c in LIGHTEN:
                    t.g[y][x] = LIGHTEN[c]
    lamp_post(t, lit)
    return t


def t_crate():
    t = t_planks(0)
    t.r(3, 3, 14, 15, "coat_dk")                             # ombre portee
    t.r(2, 2, 13, 13, "wood")
    t.r(2, 2, 13, 2, "wood_hi"); t.r(2, 2, 2, 13, "wood_hi")
    t.r(2, 13, 13, 13, "coat"); t.r(13, 2, 13, 13, "coat")
    t.r(3, 3, 12, 12, "wood")
    t.r(3, 3, 12, 3, "wood_hi")
    for i in range(3, 13):                                   # croix de renfort
        t.p(i, i, "coat_dk"); t.p(15 - i, i, "coat_dk")
    for (x, y) in ((3, 3), (12, 3), (3, 12), (12, 12)):
        t.p(x, y, "amber_dk")                                # clous
    t.r(2, 2, 13, 2, "wood_hi")
    t.r(2, 13, 13, 13, "coat")
    return t


def t_barrel():
    t = t_planks(1)
    t.r(4, 4, 14, 15, "coat_dk")
    for y in range(16):
        for x in range(16):
            d = math.hypot(x - 7.5, y - 7.5)
            if d <= 6.2:
                t.p(x, y, "wood")
                if d > 4.8:
                    t.p(x, y, "slate")                      # cercle de fer
    for y in range(16):
        for x in range(16):
            d = math.hypot(x - 7.5, y - 7.5)
            if d <= 4.8 and (x in (4, 7, 11) or x == 9):
                t.p(x, y, "wood_hi" if x in (4, 9) else "coat")
    t.r(6, 5, 9, 6, "wood_hi")
    t.r(6, 9, 9, 10, "coat")
    t.p(7, 7, "mist"); t.p(8, 7, "mist_dk")                  # sel / bonde
    return t


def t_signpost():
    t = t_grass(0)
    t.r(7, 5, 8, 15, "wood")
    t.r(7, 5, 7, 15, "wood_hi")
    t.r(2, 2, 13, 6, "coat_dk")
    t.r(3, 3, 12, 5, "wood")
    t.r(3, 3, 12, 3, "wood_hi")
    t.p(13, 4, "wood"); t.p(14, 4, "coat_dk")
    for (x, y) in ((5, 4), (6, 4), (7, 4), (8, 4), (9, 4), (10, 4)):
        t.p(x, y, "amber_deep")                              # gravure
    t.p(10, 3, "amber_deep"); t.p(10, 5, "amber_deep"); t.p(11, 4, "amber_deep")
    t.r(6, 15, 9, 15, "moss_dk")
    return t


# (nom, solide, constructeur)
TILES = [
    ("water", True, lambda: t_water(0)),
    ("water2", True, lambda: t_water(1)),
    ("sand", False, lambda: t_sand(0)),
    ("grass", False, lambda: t_grass(0)),
    ("grass2", False, lambda: t_grass(1)),
    ("planks", False, lambda: t_planks(0)),
    ("planks2", False, lambda: t_planks(1)),
    ("stone", False, lambda: t_stone(0)),
    ("wall", True, lambda: t_wall(False)),
    ("roof", True, lambda: t_roof(False)),
    ("door", False, t_door),
    ("marsh", False, lambda: t_marsh(0)),
    ("reed", True, t_reed),
    ("lamp", True, lambda: t_lamp(False)),
    ("lamp_lit", True, lambda: t_lamp(True)),
    ("crate", True, t_crate),
    ("sand2", False, lambda: t_sand(1)),
    ("stone2", False, lambda: t_stone(1)),
    ("wall_window", True, lambda: t_wall(True)),
    ("roof_ridge", True, lambda: t_roof(True)),
    ("marsh2", False, lambda: t_marsh(1)),
    ("grass_flowers", False, lambda: t_grass(1, True)),
    ("barrel", True, t_barrel),
    ("signpost", True, t_signpost),
]
TILE_COLS = 8


def build_tiles():
    imgs = [(n, so, f().img()) for n, so, f in TILES]
    rows = (len(imgs) + TILE_COLS - 1) // TILE_COLS
    sh = Image.new("RGBA", (TILE_COLS * 16, rows * 16), (0, 0, 0, 0))
    for i, (_, _, im) in enumerate(imgs):
        sh.paste(im, ((i % TILE_COLS) * 16, (i // TILE_COLS) * 16))
    out = ASSETS / "tiles"
    out.mkdir(parents=True, exist_ok=True)
    sh.save(out / "tileset.png", optimize=True)
    defn = {"tileSize": 16, "columns": TILE_COLS,
            "tiles": {n: {"index": i, "solid": so} for i, (n, so, _) in enumerate(imgs)}}
    (out / "tileset.json").write_text(json.dumps(defn, indent=2) + "\n", encoding="utf-8")
    return sh, defn


# ----------------------------------------------------------------------------
# UI : anneau radial (24x24 par icone) + coeurs
# ----------------------------------------------------------------------------
def medallion(s, rim, rim_dk="slate_hi"):
    """Disque d'ardoise + liseré colore ; les glyphes se posent dessus."""
    s.disc(11.5, 11.5, 10.6, "slate_dk")
    for y in range(24):
        for x in range(24):
            d = math.hypot(x - 11.5, y - 11.5)
            if 9.0 < d <= 10.6:
                s.p(x, y, rim)
            elif d <= 9.0 and (x - 11.5) + (y - 11.5) > 8:
                s.p(x, y, "slate_dk")
            elif d <= 9.0 and (x - 11.5) + (y - 11.5) < -7:
                s.p(x, y, "slate")
    s.arc(11.5, 11.5, 9.9, 200, 280, "mist_hi", 150)


def drop(s, cx, cy, h, w, cols):
    """Goutte de resine (pointe en haut)."""
    for yy in range(-h, h + 1):
        t = (yy + h) / (2.0 * h)               # 0 haut -> 1 bas
        half = w * (t ** 0.8) if t < 0.65 else w * math.sqrt(max(0, 1 - ((t - 0.65) / 0.35) ** 2)) * 1.0
        half = max(half, 0.0)
        for xx in range(-int(w) - 1, int(w) + 2):
            if abs(xx) <= half:
                c = cols[0]
                if xx + yy * 0.3 < -half * 0.4:
                    c = cols[1]
                if xx > half * 0.35 and t > 0.3:
                    c = cols[2]
                s.p(cx + xx, cy + yy, c)
    s.p(cx - 2, cy + 1, cols[3]); s.p(cx - 2, cy + 2, cols[3]); s.p(cx - 1, cy, cols[3])


def icon_sel():
    s = Spr(24, 24)
    for y in range(24):
        for x in range(24):
            d = math.hypot(x - 11.5, y - 11.5)
            if 9.6 <= d <= 11.7:
                s.p(x, y, "amber_hi" if d < 10.7 else "amber")
    for (x, y) in ((11, 0), (12, 0), (11, 23), (12, 23), (0, 11), (0, 12), (23, 11), (23, 12)):
        s.p(x, y, "amber_core")
    for (x, y) in ((3, 3), (20, 3), (3, 20), (20, 20)):
        s.p(x, y, "amber_core")
    s.glow(11.5, 11.5, 0, 0)
    img = s.render()
    return img


def icon_ingredient(kind):
    s = Spr(24, 24)
    if kind == "salt":
        medallion(s, "teal")
        for (cx, cy, c1, c2, c3) in ((8, 14, "mist", "mist_hi", "mist_dk"), (14, 14, "mist_hi", "mist", "mist_dk"),
                                     (11, 8, "mist_hi", "mist_hi", "mist")):
            s.rect(cx - 2, cy - 2, cx + 2, cy + 2, c1)
            s.rect(cx - 2, cy - 2, cx + 2, cy - 2, c2); s.rect(cx - 2, cy - 2, cx - 2, cy + 2, c2)
            s.rect(cx + 2, cy - 1, cx + 2, cy + 2, c3); s.rect(cx - 1, cy + 2, cx + 2, cy + 2, c3)
        for (x, y) in ((5, 7), (17, 7), (12, 17)):
            s.p(x, y, "teal_hi")
    elif kind == "ash":
        medallion(s, "stone")
        s.ell(11.5, 15, 6.5, 3.2, "stone")
        s.ell(11.5, 13, 5, 3, "stone_hi")
        s.ell(11.5, 11.5, 3.2, 2.2, "stone_hi")
        s.rect(6, 17, 17, 17, "stone_dk")
        for (x, y) in ((10, 11), (13, 13), (8, 14)):
            s.p(x, y, "amber")
        s.p(11, 12, "amber_hi")
        for k, (x, y) in enumerate(((13, 8), (14, 6), (13, 5), (12, 3))):       # volute de fumee
            s.p(x, y, "mist_dk" if k % 2 else "mist")
    elif kind == "moss":
        medallion(s, "moss")
        for (cx, cy, rr, c) in ((8, 14, 3.6, "moss"), (14, 14, 3.6, "moss"), (11, 10, 4.0, "moss_hi"), (11, 15, 4.2, "moss")):
            s.disc(cx, cy, rr, c)
        s.disc(11, 9, 2.5, "moss_hi")
        for (x, y) in ((7, 16), (9, 18), (13, 18), (15, 16), (11, 17), (12, 13), (8, 12)):
            s.p(x, y, "moss_dk")
        for (x, y) in ((10, 8), (9, 9), (13, 12)):
            s.p(x, y, "mist_hi")
    elif kind == "amber":
        medallion(s, "amber_dk")
        for y in range(24):
            for x in range(24):
                d = math.hypot(x - 11.5, y - 11.5)
                if d <= 6.3:
                    s.p(x, y, "amber_dk" if (x - 11.5) + (y - 11.5) > 4.2 else "amber")
        s.ell(10.5, 9.8, 4.0, 3.2, "amber_hi")
        s.ell(9.6, 8.8, 1.8, 1.3, "amber_core")
        s.p(12, 11, "amber_deep"); s.p(13, 11, "amber_deep"); s.p(12, 12, "amber_deep")      # petit insecte fige
        s.p(14, 13, "amber_deep"); s.p(13, 15, "amber_deep")
    img = s.render()
    return img


def icon_resin(kind):
    s = Spr(24, 24)
    if kind == "resin_light":
        medallion(s, "amber_hi")
        for ang in range(0, 360, 45):                        # rayons autour de la goutte
            ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            for r_ in (7.4, 8.4):
                s.p(round(11.5 + r_ * ca), round(11.5 + r_ * sa), "amber_core")
        drop(s, 12, 12, 6, 4, ("amber_hi", "amber_core", "amber", "mist_hi"))
    elif kind == "resin_slow":                               # sablier
        medallion(s, "teal")
        s.rect(6, 5, 17, 5, "mist_hi"); s.rect(6, 17, 17, 17, "mist_hi")
        for i in range(5):
            s.rect(7 + i, 6 + i, 16 - i, 6 + i, "slate_hi")
            s.rect(11 - i, 12 + i, 12 + i, 12 + i, "slate_hi")
            s.p(7 + i, 6 + i, "mist"); s.p(11 - i, 12 + i, "mist")
        s.rect(11, 11, 12, 11, "slate_hi")
        for i in range(2, 5):                                # sable de sel
            s.rect(8 + i, 6 + i, 15 - i, 6 + i, "teal_hi")
        s.p(11, 11, "teal_hi"); s.p(12, 11, "teal_hi")
        for i in range(2, 5):
            s.rect(11 - i, 12 + i, 12 + i, 12 + i, "teal")
        s.rect(10, 16, 13, 16, "teal_hi")
    else:                                                    # resin_ward : bouclier
        medallion(s, "mist_dk")
        for y in range(6, 19):
            if y <= 11:
                xl, xr = 8, 15
            else:
                xl, xr = 8 + (y - 11) * 0.55, 15 - (y - 11) * 0.55
            for x in range(24):
                if xl <= x <= xr:
                    s.p(x, y, "mist_hi" if (x - xl < 1.5 or y == 6) else ("mist_dk" if xr - x < 1.5 else "mist"))
        s.p(11, 18, "mist_dk"); s.p(12, 18, "mist_dk")
        drop(s, 12, 12, 3, 2.2, ("teal_hi", "mist_hi", "teal", "mist_hi"))
    img = s.render()
    return img


def resin_icons():
    out = {}
    out["resin_light"] = icon_resin("resin_light")
    out["resin_slow"] = icon_resin("resin_slow")
    out["resin_ward"] = icon_resin("resin_ward")
    return out


def build_ring():
    ri = resin_icons()
    frames = [icon_sel(), icon_ingredient("salt"), icon_ingredient("ash"), icon_ingredient("moss"),
              icon_ingredient("amber"), ri["resin_light"], ri["resin_slow"], ri["resin_ward"]]
    names = ["sel", "salt", "ash", "moss", "amber", "resin_light", "resin_slow", "resin_ward"]
    anims = {n: ([i], 1, False) for i, n in enumerate(names)}
    save_pair("ui/ring.png", "ring_icons", frames, 8, 24, 24, anims)
    return frames, names


HEART = [
    "..KKK...KKK..",
    ".KRHHK.KRRRK.",
    "KRHHRRKRRRRRK",
    "KRHRRRRRRRRRK",
    "KRRRRRRRRRRDK",
    "KRRRRRRRRRDDK",
    ".KRRRRRRRRDK.",
    "..KRRRRRRDK..",
    "...KRRRRDK...",
    "....KRRDK....",
    ".....KDK.....",
    "......K......",
]


def heart(mode):
    """mode : full / empty / half (16x16, coeur 13x12)."""
    s = Spr(16, 16)
    ox, oy = 1, 2
    for j, row in enumerate(HEART):
        for i, ch in enumerate(row):
            if ch == ".":
                continue
            x, y = ox + i, oy + j
            full = ch != "K"
            left = i < 6.5
            if mode == "full" or (mode == "half" and left):
                col = {"R": "red", "H": "mist_hi", "D": "red_dk", "K": "ol_slate"}[ch]
                if ch == "H":
                    col = "amber_hi"
            else:
                col = {"R": "slate_dk", "H": "slate", "D": "ol_slate", "K": "ol_slate"}[ch]
                if ch == "K":
                    col = "ol_slate"
            s.over[(x, y)] = rgba(col) if col != "ol_slate" else rgba("ol_slate")
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for (x, y), c in s.over.items():
        px[x, y] = c
    return img


def build_hud():
    frames = [heart("full"), heart("empty"), heart("half")]
    anims = {"heart_full": ([0], 1, False), "heart_empty": ([1], 1, False), "heart_half": ([2], 1, False)}
    save_pair("ui/hud.png", "hud", frames, 3, 16, 16, anims)
    return frames


# ----------------------------------------------------------------------------
# VALIDATION
# ----------------------------------------------------------------------------
def validate():
    problems = []
    for js in sorted(ASSETS.rglob("*.json")):
        d = json.loads(js.read_text(encoding="utf-8"))
        png = js.with_suffix(".png")
        if not png.exists():
            problems.append(f"{js}: PNG manquant")
            continue
        im = Image.open(png).convert("RGBA")
        if "animations" in d:
            fw, fh = d["frameW"], d["frameH"]
            if im.width % fw or im.height % fh:
                problems.append(f"{js.name}: taille {im.size} non multiple de {fw}x{fh}")
            n = (im.width // fw) * (im.height // fh)
            for name, a in d["animations"].items():
                for f in a["frames"]:
                    if not (0 <= f < n):
                        problems.append(f"{js.name}:{name}: frame {f} hors planche ({n})")
                    else:
                        cols = im.width // fw
                        cell = im.crop(((f % cols) * fw, (f // cols) * fh, (f % cols) * fw + fw, (f // cols) * fh + fh))
                        if cell.getchannel("A").getbbox() is None:
                            problems.append(f"{js.name}:{name}: frame {f} vide")
                        if cell.getpixel((0, 0))[3] > 70 and "ring" not in js.name and "hud" not in js.name:
                            problems.append(f"{js.name}:{name}: coin non transparent")
        else:
            ts = d["tileSize"]
            n = (im.width // ts) * (im.height // ts)
            if im.width != d["columns"] * ts:
                problems.append("tileset: columns incoherent")
            for name, t in d["tiles"].items():
                if not (0 <= t["index"] < n):
                    problems.append(f"tileset:{name}: index hors planche")
    # contrat CLAUDE.md
    need = {
        "hero/hero.json": [f"{k}_{d}" for k in ("idle", "walk", "attack") for d in DIRS],
        "companion/fox.json": [f"{k}_{d}" for k in ("idle", "walk", "attack") for d in DIRS] + ["sniff"],
        "enemies/brumeron.json": ["idle", "walk", "hit"],
        "npc/gaspard.json": ["idle"],
        "ui/ring.json": ["sel", "salt", "ash", "moss", "amber", "resin_light", "resin_slow", "resin_ward"],
    }
    for f, names in need.items():
        d = json.loads((ASSETS / f).read_text(encoding="utf-8"))
        for n in names:
            if n not in d["animations"]:
                problems.append(f"{f}: animation obligatoire manquante {n}")
    ts = json.loads((ASSETS / "tiles/tileset.json").read_text(encoding="utf-8"))
    for n in "water sand grass planks stone wall roof door marsh reed lamp crate".split():
        if n not in ts["tiles"]:
            problems.append(f"tileset: tuile obligatoire manquante {n}")
    return problems


# ----------------------------------------------------------------------------
# ASSEMBLAGE
# ----------------------------------------------------------------------------
# ----------------------------------------------------------------------------
# LE SOUFFLEUR (48x48) - brumeron epais du phare, qui boit la lumiere
# ----------------------------------------------------------------------------
def souffleur_frame(kind, i):
    s = Spr(48, 48)
    ph = i / 4.0 * 2 * math.pi
    bob = round(math.sin(ph) * 1.4) if kind == "idle" else 0
    sw = math.sin(ph) * 3.0
    puff = (1.4, 2.6)[i % 2] if kind == "swell" else 0.0
    lean = (-2.0, 2.0)[i % 2] if kind == "hit" else 0.0
    cy = 19.0 + bob
    circles = [
        (24 + lean, cy, 12.4 + puff),
        (15 + lean, cy + 6, 7.0 + puff * 0.6),
        (33 + lean, cy + 6, 7.0 + puff * 0.6),
        (24 + lean * 0.5, 31.0 + bob * 0.5, 9.0 + puff * 0.5),
        (24 + sw * 0.5, 38.0, 5.8),
        (24 + sw, 43.0, 3.4),
        (24 + sw * 1.6, 46.0, 1.8),
        (7.0 + lean, 27 + math.sin(ph) * 2.4, 3.4),
        (3.6 + lean, 32 + math.sin(ph + 1) * 2.6, 1.9),
        (41.0 + lean, 27 - math.sin(ph) * 2.4, 3.4),
        (44.4 + lean, 32 - math.sin(ph + 1) * 2.6, 1.9),
        (30.0 + lean + math.sin(ph) * 2.2, 5.0 + bob, 2.6),
        (18.0 + lean - math.sin(ph) * 1.6, 6.4 + bob, 2.0),
    ]
    mask = {}
    for y in range(48):
        for x in range(48):
            v = 0.0
            for cx, cy2, r in circles:
                d2 = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy2) ** 2
                R2 = (r * 1.9) ** 2
                if d2 < R2:
                    v += (1 - d2 / R2) ** 3
            v /= 0.44
            if v >= 1.0:
                mask[(x, y)] = v
    for (x, y), v in mask.items():
        d_hi = math.hypot(x - (19 + lean), y - (cy - 6))
        if kind == "hit":
            col = "mist_hi" if v > 1.3 or (x + y) % 2 else "mist"
        elif v < 1.18:
            col = "mist" if (x < 22 and y < 24) else "mist_dk"
        elif d_hi < 4.5:
            col = "mist"
        elif y > 34 or (x > 30 and y > 24):
            col = "slate_hi"
        else:
            col = "mist_dk"
        s.p(x, y, col)
    if kind != "hit":
        for arm in (0.0, math.pi):
            for k in range(16):
                a = ph + arm + k * 0.11 - 0.8
                x = 24 + 7.6 * math.cos(a)
                y = cy + 12 + 5.0 * math.sin(a)
                if mask.get((int(x), int(y)), 0) > 1.4:
                    s.p(x, y, "slate")
    # yeux et bouche : la bouche s'ouvre quand il gonfle
    ey = int(round(cy)) - 3
    for ex in (17, 28):
        ex += int(round(lean * 0.6))
        s.rect(ex - 1, ey - 1, ex + 4, ey + 4, "slate_dk")
        if kind == "hit":
            s.line(ex, ey, ex + 3, ey + 3, "mist_hi")
            s.line(ex, ey + 3, ex + 3, ey, "mist_hi")
        else:
            s.rect(ex, ey + 1, ex + 3, ey + 3, "amber_core")
            s.rect(ex + 1, ey + 2, ex + 2, ey + 3, "amber")
    if kind == "swell":
        s.ell(24, cy + 8, 4.5 + i, 3.5 + i, "slate_dk")
        s.ell(24, cy + 9, 2.0, 1.6, "amber_dk")
    else:
        s.line(20 + int(lean), int(cy) + 8, 28 + int(lean), int(cy) + 8, "slate_dk")
    return s


def souffleur_frames():
    fr = [souffleur_frame("idle", i) for i in range(4)]
    fr += [souffleur_frame("swell", i) for i in range(2)]
    fr += [souffleur_frame("hit", i) for i in range(2)]
    return fr


def build_sprites():
    # --- heros : 9 images par direction (idle 2, walk 4, attack 3)
    hf = hero_frames()
    hero_imgs = [s.render() for d in DIRS for s in hf[d]]
    save_pair("hero/hero.png", "hero", hero_imgs, 9, 24, 32, anim_set(DIRS, 9))
    # --- renarde : 4 lignes de 9 + 1 ligne de reniflage (down, left, right x3)
    ff, sn = fox_frames()
    frames = [s.render() for d in DIRS for s in ff[d]]
    frames += [s.render() for d in ("down", "left", "right") for s in sn[d]]
    anims = anim_set(DIRS, 9, fps=(2, 8, 12))
    anims["sniff"] = ([36, 37, 38], 4, True)
    anims["sniff_down"] = ([36, 37, 38], 4, True)
    anims["sniff_left"] = ([39, 40, 41], 4, True)
    anims["sniff_right"] = ([42, 43, 44], 4, True)
    save_pair("companion/fox.png", "fox", frames, 9, 24, 20, anims)
    # --- brumeron
    bf = [s.render() for s in brumeron_frames()]
    save_pair("enemies/brumeron.png", "brumeron", bf, 5, 24, 24, {
        "idle": ([0, 1, 2, 3], 4, True),
        "walk": ([4, 5, 6, 7], 8, True),
        "hit": ([8, 9], 10, False),
    })
    # --- le Souffleur (boss du phare)
    sf = [s.render() for s in souffleur_frames()]
    save_pair("enemies/souffleur.png", "souffleur", sf, 4, 48, 48, {
        "idle": ([0, 1, 2, 3], 4, True),
        "swell": ([4, 5], 6, True),
        "hit": ([6, 7], 10, False),
    })
    # --- Gaspard
    gf = [s.render() for s in gaspard_frames()]
    save_pair("npc/gaspard.png", "npc_gaspard", gf, 2, 24, 32, {"idle": ([0, 1], 2, True)})
    return dict(hero=hero_imgs, fox=ff, brum=bf, gas=gf)


# ----------------------------------------------------------------------------
# PLANCHE DE CONTACT (x3) + scene 320x180
# ----------------------------------------------------------------------------
SCENE = [
    "gGgRRRRRRgGgfggss===",
    "ggGRrrrrrRgggGgss=~=",
    "GgWWwWWDWWgGgfgss~=~",
    "gggcccccccggggsspp=~",
    "ggGcCcccCcgGgsssPp=~",
    "gfgcccLcccggsssspp~=",
    "GggcccccccgGgssspp=~",
    "ggGgCcccgmmMmmgspp~=",
    "gGggcccgmmiMmimssp=~",
    "ggXBgcgggmMimmmsss~=",
    "gSggGgggGmmmiMmmss=~",
]
SCENE_LEG = {"~": "water", "=": "water2", "s": "sand", "g": "grass", "G": "grass2", "f": "grass_flowers",
       "p": "planks", "P": "planks2", "c": "stone", "C": "stone2", "W": "wall", "w": "wall_window",
       "R": "roof", "r": "roof_ridge", "D": "door", "m": "marsh", "M": "marsh2", "i": "reed",
       "L": "lamp_lit", "l": "lamp", "X": "crate", "B": "barrel", "S": "signpost"}


def contact_sheet(sprites, tile_sheet, tdef, ring_frames, ring_names, hud_frames):
    K = 3
    tile_imgs = {}
    for n, t in tdef["tiles"].items():
        i = t["index"]
        tile_imgs[n] = tile_sheet.crop(((i % TILE_COLS) * 16, (i // TILE_COLS) * 16,
                                        (i % TILE_COLS) * 16 + 16, (i // TILE_COLS) * 16 + 16))
    hero = sprites["hero"]
    fox = [s.render() for d in DIRS for s in sprites["fox"][d]]
    sc = Image.new("RGBA", (320, 180), PAL["slate_dk"] + (255,))
    for r, row in enumerate(SCENE):
        assert len(row) == 20, (r, row)
        for c, ch in enumerate(row):
            sc.paste(tile_imgs[SCENE_LEG[ch]], (c * 16, r * 16))

    def put(frame, cx, foot_y):
        sc.alpha_composite(frame, (int(cx - frame.width // 2), int(foot_y - frame.height)))

    put(hero[0 * 9 + 0], 8 * 16 + 8, 6 * 16 + 6)                 # heros (down idle)
    put(fox[9 * 2 + 3], 6 * 16 + 4, 7 * 16 + 4)                  # renarde (left walk)
    put(sprites["gas"][0], 17 * 16 + 8, 5 * 16 + 4)             # Gaspard sur le ponton
    put(sprites["brum"][4], 12 * 16 + 4, 9 * 16 + 4)            # brumeron pres du marais
    big = sc.resize((320 * K, 180 * K), Image.NEAREST)

    def label_font(sz):
        try:
            return ImageFont.load_default(size=sz)
        except TypeError:
            return ImageFont.load_default()

    f1, f2 = label_font(18), label_font(13)
    W = 320 * K
    bg = PAL["ol_slate"]
    blocks = []     # (titre, image x3)

    def up(im, k=K):
        return im.resize((im.width * k, im.height * k), Image.NEAREST)

    def checker(im):
        """Fond quadrille pour juger la transparence."""
        b = Image.new("RGBA", im.size, PAL["slate_dk"] + (255,))
        px = b.load()
        for y in range(im.height):
            for x in range(im.width):
                if ((x // (4 * K)) + (y // (4 * K))) % 2:
                    px[x, y] = PAL["slate"] + (255,)
        b.alpha_composite(im)
        return b

    fox_png = Image.open(ASSETS / "companion/fox.png").convert("RGBA")
    br = Image.open(ASSETS / "enemies/brumeron.png").convert("RGBA")
    ga = Image.open(ASSETS / "npc/gaspard.png").convert("RGBA")
    ring = Image.open(ASSETS / "ui/ring.png").convert("RGBA")
    hud = Image.open(ASSETS / "ui/hud.png").convert("RGBA")
    ts = tile_sheet

    blocks.append(("Scene 320x180 (resolution du jeu) - x3", big))
    blocks.append(("Tuiles 16x16 (index lignes par lignes, voir design/tileset.md)", checker(up(ts))))
    blocks.append(("Orso Valdane - 24x32 : idle(2) walk(4) attack(3) x down/up/left/right", checker(up(Image.open(ASSETS / 'hero/hero.png').convert('RGBA')))))
    blocks.append(("Brindille - 24x20 : idem + reniflage (derniere ligne)", checker(up(fox_png))))
    # petite rangee : brumeron + gaspard + ui
    row_imgs = [("Brumeron 24x24 (idle4 walk4 hit2)", checker(up(br))), ("Gaspard 24x32 (idle2)", checker(up(ga))),
                ("Anneau 24x24 (sel, salt, ash, moss, amber, resin_light, resin_slow, resin_ward)", checker(up(ring))), ("HUD 16x16", checker(up(hud)))]
    # mise en page
    pad = 14
    tops = []
    y = pad
    placed = []
    for title, im in blocks:
        placed.append((y, title, im, 0))
        y += 24 + im.height + pad
    # rangee finale : on met brumeron+gaspard cote a cote, puis ui
    row1 = row_imgs[:2]
    h1 = max(i.height for _, i in row1)
    placed.append((y, None, row1, 1))
    y += 24 + h1 + pad
    row2 = row_imgs[2:]
    h2 = max(i.height for _, i in row2)
    placed.append((y, None, row2, 1))
    y += 24 + h2 + pad
    Wmax = max(W, max((im.width if isinstance(im, Image.Image) else sum(i.width + pad for _, i in im)) for _, _, im, _ in placed)) + 2 * pad
    canvas = Image.new("RGBA", (Wmax, y), bg + (255,))
    d = ImageDraw.Draw(canvas)
    for (yy, title, im, kind) in placed:
        if kind == 0:
            d.text((pad, yy), title, fill=PAL["amber_hi"], font=f2)
            canvas.alpha_composite(im, (pad, yy + 20))
        else:
            x = pad
            for t2, i2 in im:
                d.text((x, yy), t2, fill=PAL["amber_hi"], font=f2)
                canvas.alpha_composite(i2, (x, yy + 20))
                x += i2.width + pad
    DESIGN.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(DESIGN / "preview.png", optimize=True)
    # scene seule (utile pour le moteur / la doc)
    big.convert("RGB").save(DESIGN / "preview_scene.png", optimize=True)


def write_tileset_md(tdef):
    lines = ["# Tileset - index -> nom", "",
             "Fichier : `assets/tiles/tileset.png` (+ `tileset.json`). Tuiles 16x16, "
             f"{tdef['columns']} colonnes, lues ligne par ligne (`index = ligne * {tdef['columns']} + colonne`).",
             "Toutes les tuiles sont opaques et raccordables (les motifs bouclent sur les bords).", "",
             "| index | nom | solide | note |", "|---:|---|:---:|---|"]
    notes = {
        "water": "eau de port, 1re image d'animation", "water2": "eau, 2e image (alterner a ~2 Hz)",
        "sand": "plage de sel", "sand2": "sable avec galet et coquillage",
        "grass": "herbe", "grass2": "herbe, variante", "grass_flowers": "herbe fleurie",
        "planks": "ponton / sol de bois horizontal", "planks2": "planches verticales (passerelles)",
        "stone": "paves de ruelle", "stone2": "paves moussus et fissures",
        "wall": "mur de pierre ardoise", "wall_window": "mur avec fenetre eclairee d'ambre",
        "roof": "toit de tuiles rouille", "roof_ridge": "faitage du toit",
        "door": "porte de bois (passable : declencheur de transition)",
        "marsh": "marais de sel (praticable)", "marsh2": "marais avec bulle de gaz",
        "reed": "roseaux sur marais (obstacle)", "lamp": "lampadaire eteint (obstacle)",
        "lamp_lit": "lampadaire allume : sol eclaire", "crate": "caisse sur ponton (obstacle)",
        "barrel": "tonneau de sel (obstacle)", "signpost": "panneau indicateur (obstacle)",
    }
    for n, t in sorted(tdef["tiles"].items(), key=lambda kv: kv[1]["index"]):
        lines.append(f"| {t['index']} | `{n}` | {'oui' if t['solid'] else 'non'} | {notes.get(n, '')} |")
    lines += ["", "Noms obligatoires (CLAUDE.md) : water, sand, grass, planks, stone, wall, roof, door, marsh, reed, lamp, crate.",
              "Les autres noms sont des variantes ajoutees (liste complete dans `tileset.json`).", ""]
    (DESIGN / "tileset.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    for sub in ("hero", "companion", "enemies", "npc", "tiles", "ui"):
        (ASSETS / sub).mkdir(parents=True, exist_ok=True)
    spr = build_sprites()
    tile_sheet, tdef = build_tiles()
    ring_frames, ring_names = build_ring()
    hud = build_hud()
    contact_sheet(spr, tile_sheet, tdef, ring_frames, ring_names, hud)
    write_tileset_md(tdef)
    problems = validate()
    used = set()
    for png in ASSETS.rglob("*.png"):
        im = Image.open(png).convert("RGBA")
        for (r, g, b, a) in im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata():
            if a == 255:
                used.add((r, g, b))
    pal_rgb = set(PAL.values())
    stray = used - pal_rgb
    print(f"palette : {len(PAL)} couleurs nommees ; opaques utilisees : {len(used)} ; hors palette : {len(stray)}")
    if problems:
        print("PROBLEMES :")
        for p in problems:
            print(" -", p)
        sys.exit(1)
    print("OK - assets generes et valides.")


if __name__ == "__main__":
    main()
