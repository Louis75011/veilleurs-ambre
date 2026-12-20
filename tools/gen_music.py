#!/usr/bin/env python3
"""Génère la musique originale de « Veilleurs d'Ambre » (synthèse pure, stdlib uniquement).

Usage :
    python tools/gen_music.py            # génère audio/<zone>.wav (4 morceaux)
    python tools/gen_music.py ambrelune  # un seul morceau
    python tools/gen_music.py --check    # mesure les WAV + contrôle audio/tracks.json

Tout est composé ici (mélodies, harmonies, rythmes inventés pour le jeu) et rendu
avec la graine fixe SEED : deux exécutions donnent exactement les mêmes fichiers.

Boucle sans clic : chaque morceau est rendu dans un tampon CIRCULAIRE. Les notes et les
réverbérations qui dépassent la fin « rebouclent » sur le début ; les bourdons
sont calés sur un nombre entier de périodes ; les bruits sont raccordés par fondu croisé.
Le dernier échantillon est donc la continuation naturelle du premier.

Format : WAV 22 050 Hz, mono, 16 bits.
"""

import json
import math
import os
import random
import struct
import sys
import wave

SR = 22050
SEED = 20261220
TAU = 2.0 * math.pi
PEAK = 0.79  # ~ -2 dBFS : aucune saturation possible

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(HERE, "..", "audio"))

# ---------------------------------------------------------------------------
# Bases : notes, tables d'ondes, bruit
# ---------------------------------------------------------------------------

_SEMI = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def hz(name):
    """'A4' -> 440.0 ; 'F#3', 'Bb2' acceptés."""
    i = 1
    acc = 0
    if name[i] == "#":
        acc, i = 1, i + 1
    elif name[i] == "b":
        acc, i = -1, i + 1
    midi = 12 * (int(name[i:]) + 1) + _SEMI[name[0]] + acc
    return 440.0 * 2.0 ** ((midi - 69) / 12.0)


TBL_N = 4096
MASK = TBL_N - 1


def make_table(partials):
    """Table d'onde normalisée à partir de [(numéro d'harmonique, amplitude), ...]."""
    t = [sum(a * math.sin(TAU * n * i / TBL_N) for n, a in partials) for i in range(TBL_N)]
    m = max(abs(x) for x in t)
    return [x / m for x in t]


SINE = make_table([(1, 1.0)])
FLUTE = make_table([(1, 1.0), (2, 0.22), (3, 0.07), (4, 0.02)])
REED = make_table([(1, 1.0), (2, 0.62), (3, 0.5), (4, 0.34), (5, 0.24), (6, 0.14), (7, 0.08)])
TRI = make_table([(1, 1.0), (3, 0.11), (5, 0.04), (7, 0.02)])
SAW = make_table([(n, 1.0 / n) for n in range(1, 11)])
SQUARE = make_table([(n, 1.0 / n) for n in range(1, 10, 2)])
CHOIR = make_table([(1, 1.0), (2, 0.55), (3, 0.38), (4, 0.2), (5, 0.12), (6, 0.05)])
STRINGS = make_table([(n, 1.0 / (n ** 0.8)) for n in range(1, 9)])

_nrng = random.Random(SEED)
NOISE_LEN = 1 << 16
NOISE = [_nrng.uniform(-1.0, 1.0) for _ in range(NOISE_LEN)]


def smooth(x):
    x = 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)
    return x * x * (3.0 - 2.0 * x)


# ---------------------------------------------------------------------------
# Tampon circulaire
# ---------------------------------------------------------------------------


class Buf:
    def __init__(self, seconds):
        self.n = int(round(seconds * SR))
        self.d = [0.0] * self.n
        self.seconds = seconds

    def add(self, start, samples, gain=1.0):
        """Mixe `samples` à partir de `start` (s), avec bouclage circulaire."""
        n = self.n
        d = self.d
        i0 = int(round(start * SR))
        if i0 < 0:
            i0 += n * (1 + (-i0) // n)
        i0 %= n
        for k, v in enumerate(samples):
            d[(i0 + k) % n] += v * gain

    def add_echo(self, start, samples, gain, echoes):
        self.add(start, samples, gain)
        for delay, g in echoes:
            self.add(start + delay, samples, gain * g)


# ---------------------------------------------------------------------------
# Voix
# ---------------------------------------------------------------------------


def make_env(total, dur, a, dec, sus, r):
    """Enveloppe : attaque lissée, déclin exponentiel vers `sus` (si dec > 0), relâchement."""
    env = [0.0] * total
    na = max(1, int(a * SR))
    nd = int(dur * SR)
    nr = max(1, int(r * SR))
    inv = 1.0 / SR
    for i in range(total):
        if i < na:
            e = smooth(i / na)
        elif dec > 0:
            e = sus + (1.0 - sus) * math.exp(-(i - na) * inv / dec)
        else:
            e = 1.0
        if i > nd:
            e *= smooth(1.0 - (i - nd) / nr)
        env[i] = e
    return env


def voice(table, f, dur, amp, a=0.01, dec=0.0, sus=1.0, r=0.1,
          vib=(0.0, 0.0, 0.0), cents=(0.0,), breath=0.0, phase=0.0):
    """Une note : renvoie la liste d'échantillons (durée dur + r).

    vib = (fréquence Hz, profondeur relative, retard d'apparition s).
    cents = désaccords d'unisson (effet musette / chœur).
    """
    total = int((dur + r) * SR)
    env = make_env(total, dur, a, dec, sus, r)
    out = [0.0] * total
    mod = None
    vr, vd, vdelay = vib
    if vr > 0 and vd > 0:
        mod = [1.0 + vd * smooth((i / SR - vdelay) / 0.4) * math.sin(TAU * vr * i / SR)
               for i in range(total)]
    share = amp / len(cents)
    for k, c in enumerate(cents):
        step = f * 2.0 ** (c / 1200.0) * TBL_N / SR
        p = (phase + k * 0.37) * TBL_N
        if mod is None:
            for i in range(total):
                out[i] += table[int(p) & MASK] * env[i] * share
                p += step
        else:
            for i in range(total):
                out[i] += table[int(p) & MASK] * env[i] * share
                p += step * mod[i]
    if breath > 0:
        off = int(f * 7.0) & (NOISE_LEN - 1)
        for i in range(total):
            out[i] += NOISE[(off + i) & (NOISE_LEN - 1)] * env[i] * breath * amp
    return out


def bell(f, amp, partials, length=6.0, strike=0.004):
    """Cloche / métal : partiels inharmoniques [(rapport, amplitude, durée de vie s)]."""
    total = int(length * SR)
    out = [0.0] * total
    ns = max(1, int(strike * SR))
    for ratio, pa, life in partials:
        ff = f * ratio
        if ff > SR * 0.45:
            continue
        n = min(total, int(life * 5.8 * SR))
        w = TAU * ff / SR
        k = 1.0 / (life * SR)
        for i in range(n):
            e = math.exp(-i * k)
            if i < ns:
                e *= i / ns
            out[i] += math.sin(w * i) * e * pa * amp
    return out


def hp_noise_hit(dur, amp, tau, seed_off=0, attack=0.002):
    """Frappe de bruit brillant (charley) : différence première du bruit blanc."""
    n = int(dur * SR)
    na = max(1, int(attack * SR))
    out = [0.0] * n
    for i in range(n):
        j = (seed_off + i) & (NOISE_LEN - 1)
        x = NOISE[j] - NOISE[(j - 1) & (NOISE_LEN - 1)]
        e = math.exp(-i / SR / tau) * (min(1.0, i / na))
        out[i] = x * 0.5 * e * amp
    return out


def kick(amp, f_hi=150.0, f_lo=44.0, length=0.28):
    n = int(length * SR)
    out = [0.0] * n
    ph = 0.0
    for i in range(n):
        t = i / SR
        f = f_lo + (f_hi - f_lo) * math.exp(-t / 0.028)
        ph += TAU * f / SR
        out[i] = math.sin(ph) * math.exp(-t / 0.085) * amp * min(1.0, i / 24.0)
    return out


def snare(amp, off=0):
    n = int(0.22 * SR)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        j = (off + i) & (NOISE_LEN - 1)
        body = math.sin(TAU * 185.0 * t) * math.exp(-t / 0.045)
        nz = (NOISE[j] - 0.4 * NOISE[(j - 1) & (NOISE_LEN - 1)]) * math.exp(-t / 0.06)
        out[i] = (0.45 * body + 0.6 * nz) * amp * min(1.0, i / 20.0)
    return out


def tom(amp, f0, length=0.35):
    n = int(length * SR)
    out = [0.0] * n
    ph = 0.0
    for i in range(n):
        t = i / SR
        f = f0 * (0.65 + 0.35 * math.exp(-t / 0.06))
        ph += TAU * f / SR
        out[i] = math.sin(ph) * math.exp(-t / 0.12) * amp * min(1.0, i / 30.0)
    return out


def loop_noise(n, coef, seed, hp=False):
    """Bruit filtré (passe-bas un pôle) qui boucle sans clic (fondu croisé de raccord)."""
    rng = random.Random(seed)
    xf = int(1.5 * SR)
    total = n + xf
    raw = [rng.uniform(-1.0, 1.0) for _ in range(total)]
    y = [0.0] * total
    s = 0.0
    for i in range(total):
        s += coef * (raw[i] - s)
        y[i] = s
    if hp:  # passe-haut = signal - passe-bas
        y = [raw[i] - y[i] for i in range(total)]
    out = y[:n]
    for i in range(xf):
        w = i / xf
        out[i] = w * y[i] + (1.0 - w) * y[n + i]
    # out[0] = y[n] suit directement y[n-1] : raccord continu
    m = sum(out) / n
    return [v - m for v in out]


# ---------------------------------------------------------------------------
# Effets circulaires
# ---------------------------------------------------------------------------


def reverb(d, mix=0.4, delays=(0.0537, 0.0613, 0.0719, 0.0837), g=0.8, damp=0.35):
    """Réverbération à peignes bouclée (deux passes pour que l'état de fin = état de début)."""
    n = len(d)
    wet = [0.0] * n
    scale = (1.0 - g) / len(delays)
    for dl in delays:
        D = int(dl * SR)
        y = [0.0] * n
        for _ in range(2):
            for i in range(n):
                y[i] = d[i] + g * y[i - D]
        for i in range(n):
            wet[i] += y[i] * scale
    z = [0.0] * n
    for _ in range(2):
        for i in range(n):
            z[i] = z[i - 1] + damp * (wet[i] - z[i - 1])
    return [d[i] + mix * 3.2 * z[i] for i in range(n)]


def echo_loop(d, delay, g, taps=3):
    n = len(d)
    out = d[:]
    D = int(delay * SR)
    for t in range(1, taps + 1):
        gg = g ** t
        o = D * t
        for i in range(n):
            out[i] += d[i - o] * gg
    return out


# ---------------------------------------------------------------------------
# Partitions
# ---------------------------------------------------------------------------


def parse_bars(bars, beat, bar_beats):
    """['A4:1.5 F4:.5 r:1', ...] -> [(t_s, durée_s, note)] (les 'r' sont des silences)."""
    events = []
    for b, line in enumerate(bars):
        pos = 0.0
        for tok in line.split():
            name, ln = tok.split(":")
            ln = float(ln)
            if name != "r":
                events.append(((b * bar_beats + pos) * beat, ln * beat, name))
            pos += ln
        if abs(pos - bar_beats) > 1e-6:
            raise ValueError("mesure %d : %.2f temps au lieu de %d" % (b + 1, pos, bar_beats))
    return events


def tone_freq_loop(f, T):
    """Cale une fréquence sur un nombre entier de périodes dans T s (bourdons bouclables)."""
    return max(1.0, round(f * T)) / T


def finalize(buf_list, drive=0.0):
    """Retire la composante continue (préserve la périodicité), écrête doucement si
    `drive` > 0 (tanh : rehausse le niveau moyen des morceaux percussifs), normalise le pic."""
    n = len(buf_list)
    m = sum(buf_list) / n
    d = [v - m for v in buf_list]
    pk = max(abs(v) for v in d)
    if drive > 0 and pk > 0:
        norm = math.tanh(drive)
        d = [math.tanh(drive * v / pk) / norm for v in d]
        pk = max(abs(v) for v in d)
    k = PEAK / pk if pk > 0 else 1.0
    return [v * k for v in d]


def write_wav(path, samples):
    frames = bytearray()
    for v in samples:
        iv = int(round(v * 32767.0))
        iv = -32767 if iv < -32767 else (32767 if iv > 32767 else iv)
        frames += struct.pack("<h", iv)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(bytes(frames))


# ---------------------------------------------------------------------------
# 1. ambrelune — port au crépuscule, valse modale (ré dorien), 16 mesures à 72 bpm = 40 s
# ---------------------------------------------------------------------------


def track_ambrelune():
    T = 40.0
    bpm = 72.0
    beat = 60.0 / bpm  # 0,8333 s ; mesure à 3 temps = 2,5 s ; 16 mesures = 40 s
    bar = 3 * beat
    buf = Buf(T)

    # Accords par mesure : (basse, [notes de l'accordéon])
    Dm = ("D3", ["F3", "A3", "D4"])
    C_ = ("C3", ["E3", "G3", "C4"])
    G_ = ("G2", ["B3", "D4", "G3"])
    Am = ("A2", ["C4", "E4", "A3"])
    prog = [Dm, Dm, C_, C_, G_, G_, Am, Am, Dm, Dm, C_, C_, G_, Am, C_, Dm]

    for b, (root, chord) in enumerate(prog):
        t0 = b * bar
        # « oum » : basse ronde sur le temps 1
        buf.add(t0, voice(TRI, hz(root), 0.6, 0.30, a=0.012, dec=0.35, sus=0.0, r=0.25))
        # « pa-pa » : accordéon musette sur les temps 2 et 3
        for k in (1, 2):
            amp = 0.075 if k == 1 else 0.065
            for nm in chord:
                buf.add(t0 + k * beat,
                        voice(REED, hz(nm), 0.38, amp, a=0.035, dec=0.25, sus=0.35, r=0.1,
                              cents=(-7.0, 6.0)))

    # Bourdon d'accordéon très discret, calé sur la boucle
    for nm, a in (("D2", 0.045), ("A2", 0.03)):
        f = tone_freq_loop(hz(nm), T)
        total = int(T * SR)
        w = TAU * f / SR
        lfo = TAU * 2.0 / T
        buf.add(0.0, [math.sin(w * i) * a * (0.75 + 0.25 * math.sin(lfo * i / SR)) for i in range(total)])

    # Mélodie à la flûte (légère réverbération + écho)
    melody = [
        "A4:1.5 F4:.5 A4:1",
        "D5:2 C5:.5 B4:.5",
        "E5:1.5 D5:.5 C5:1",
        "G4:2 r:1",
        "B4:1 D5:1 B4:1",
        "A4:1.5 G4:.5 B4:1",
        "C5:1.5 B4:.5 A4:1",
        "A4:2 r:1",
        "A4:1.5 F4:.5 A4:1",
        "D5:1 E5:1 F5:1",
        "E5:1.5 D5:.5 C5:1",
        "D5:2 C5:1",
        "B4:1 D5:1 G5:1",
        "E5:1.5 D5:.5 C5:1",
        "E5:1 D5:1 B4:1",
        "D5:2.4 r:.6",
    ]
    for t, ln, nm in parse_bars(melody, beat, 3):
        v = voice(FLUTE, hz(nm), ln * 0.97, 0.20, a=0.07, dec=0.45, sus=0.8, r=0.18,
                  vib=(5.1, 0.0045, 0.25), breath=0.035)
        buf.add_echo(t, v, 1.0, [(beat * 1.5, 0.28), (beat * 3.0, 0.12)])

    # Cloche de bouée : deux coups par boucle
    buoy = [(1.0, 0.5, 5.0), (2.0, 0.28, 3.2), (2.76, 0.2, 2.2), (5.4, 0.08, 1.2)]
    for t in (bar * 1.0, bar * 9.0):
        buf.add(t, bell(hz("D4"), 0.10, buoy, length=6.0))

    # Mer : houle de bruit grave (période 10 s) + embruns
    n = buf.n
    sea = loop_noise(n, 0.045, SEED + 1)
    spray = loop_noise(n, 0.35, SEED + 2, hp=True)
    for i in range(n):
        swell = 0.55 + 0.45 * math.sin(TAU * 4.0 * i / n - 1.1)
        buf.d[i] += sea[i] * 0.55 * swell + spray[i] * 0.05 * swell * swell

    wet = reverb(buf.d, mix=0.30, g=0.78)
    return finalize(wet)


# ---------------------------------------------------------------------------
# 2. marais_sel — étrange, aérien : bourdon + notes de verre éparses, 40 s
# ---------------------------------------------------------------------------


def track_marais_sel():
    T = 40.0
    buf = Buf(T)
    n = buf.n

    # Bourdon mi/si, battement lent entre deux voix presque accordées
    for nm, a, det in (("E2", 0.20, 0.0), ("E2", 0.16, 0.22), ("B2", 0.10, 0.0), ("E3", 0.05, -0.17)):
        f = tone_freq_loop(hz(nm), T) + det
        f = tone_freq_loop(f, T)
        w = TAU * f / SR
        lfo = TAU * 2.0 / T
        ph = TAU * (det * 3.7)
        for i in range(n):
            s = (math.sin(w * i + ph) + 0.35 * math.sin(2 * w * i + ph) + 0.12 * math.sin(3 * w * i))
            buf.d[i] += s * a * (0.7 + 0.3 * math.sin(lfo * i / SR + det))

    # Nappes qui gonflent et se fondent (fa bémol 2 « froisse » le mi : couleur phrygienne)
    pads = [
        (0.0, 15.0, "B3"), (0.0, 15.0, "E4"),
        (13.0, 15.0, "F4"), (13.0, 15.0, "C4"),
        (26.0, 15.0, "A3"), (26.0, 15.0, "E4"), (26.0, 15.0, "B3"),
    ]
    for t, d, nm in pads:
        buf.add(t, voice(STRINGS, hz(nm), d, 0.055, a=5.0, r=5.0, vib=(0.35, 0.003, 0.0),
                         cents=(-9.0, 8.0)))

    # Notes de verre éparses (motif mi-fa-si-la, qui revient varié)
    glass = [(1.0, 0.45, 5.0), (2.32, 0.22, 2.4), (4.18, 0.12, 1.2)]
    notes = [
        (3.0, "E5", 0.11), (5.3, "F5", 0.09), (8.6, "B4", 0.10), (11.7, "A4", 0.09),
        (16.0, "E5", 0.10), (17.7, "C6", 0.045), (21.6, "B4", 0.10), (24.1, "F4", 0.11),
        (27.4, "A4", 0.09), (30.4, "E5", 0.10), (32.0, "F5", 0.08), (35.0, "B4", 0.10),
        (37.9, "E4", 0.12),
    ]
    for t, nm, a in notes:
        buf.add(t, bell(hz(nm), a * 1.6, glass, length=6.0, strike=0.008))

    # Gouttes dans la vase : petits glissandos descendants
    for t, f in ((1.3, 1180), (7.0, 760), (14.2, 1320), (19.8, 920), (25.5, 1050), (33.3, 700), (36.4, 1240)):
        m = int(0.22 * SR)
        drip = []
        ph = 0.0
        for i in range(m):
            tt = i / SR
            ff = f * (0.55 + 0.45 * math.exp(-tt / 0.03))
            ph += TAU * ff / SR
            drip.append(math.sin(ph) * math.exp(-tt / 0.05) * 0.06 * min(1.0, i / 40.0))
        buf.add(t, drip)

    # Vent dans les roseaux : bruit filtré, amplitude lente (3 cycles par boucle)
    wind = loop_noise(n, 0.06, SEED + 3)
    hiss = loop_noise(n, 0.4, SEED + 4, hp=True)
    for i in range(n):
        lf = 0.5 + 0.5 * math.sin(TAU * 3.0 * i / n + 0.8)
        buf.d[i] += wind[i] * 0.55 * lf + hiss[i] * 0.035 * lf * lf

    wet = reverb(buf.d, mix=0.85, delays=(0.0613, 0.0719, 0.0837, 0.0971), g=0.86, damp=0.28)
    return finalize(wet)


# ---------------------------------------------------------------------------
# 3. phare_nord — solennel, cloches : 10 mesures à 60 bpm (4/4) = 40 s
# ---------------------------------------------------------------------------


def track_phare_nord():
    T = 40.0
    beat = 1.0
    bar = 4.0
    buf = Buf(T)

    # (basse cloche, accord de chœur)
    Am = ("A", ["A3", "C4", "E4"], 3)
    F_ = ("F", ["A3", "C4", "F4"], 2)
    C_ = ("C", ["G3", "C4", "E4"], 3)
    G_ = ("G", ["G3", "B3", "D4"], 2)
    Dm = ("D", ["A3", "D4", "F4"], 3)
    Em = ("E", ["G3", "B3", "E4"], 3)
    prog = [Am, Am, F_, F_, C_, G_, Dm, Dm, Em, Am]

    big = [(0.5, 0.55, 9.0), (1.0, 1.0, 7.0), (1.2, 0.7, 5.0), (1.5, 0.35, 3.5),
           (2.0, 0.42, 3.0), (2.5, 0.16, 2.0), (3.0, 0.1, 1.5)]
    small = [(1.0, 1.0, 3.0), (2.0, 0.4, 1.8), (2.76, 0.25, 1.2), (5.4, 0.1, 0.7)]

    for b, (rn, chord, octv) in enumerate(prog):
        t0 = b * bar
        # Chœur / nappe : l'accord tient toute la mesure
        for nm in chord:
            buf.add(t0, voice(CHOIR, hz(nm), bar * 0.92, 0.075, a=1.0, r=1.4,
                              vib=(4.6, 0.003, 0.6), cents=(-8.0, 7.0)))
        buf.add(t0, voice(SINE, hz(rn + "2"), bar * 0.95, 0.14, a=0.8, r=1.2))
        # Grande cloche sur le temps 1 (la tonique de la mesure), petite cloche sur le temps 3
        buf.add(t0, bell(hz(rn + str(octv)), 0.20, big, length=9.0, strike=0.006))
        buf.add(t0 + 2 * beat, bell(hz(rn + str(octv + 1)), 0.07, small, length=4.0))
        # Grosse caisse sourde, comme un battement de cœur
        buf.add(t0, tom(0.38, 62.0, 0.6))
        buf.add(t0 + 2 * beat, tom(0.18, 58.0, 0.5))

    # Voix de cor / chœur solo, lente
    melody = [
        "E4:2 A4:1 G4:1",
        "A4:2 C5:2",
        "C5:2 A4:1 F4:1",
        "A4:3 G4:1",
        "E4:2 G4:1 C5:1",
        "B4:2 D5:2",
        "D5:2 A4:1 F4:1",
        "F4:2 A4:2",
        "B4:2 G4:1 E4:1",
        "A4:3.6 r:.4",
    ]
    for t, ln, nm in parse_bars(melody, beat, 4):
        buf.add_echo(t, voice(CHOIR, hz(nm), ln * 0.96, 0.15, a=0.35, dec=0.0, r=0.5,
                              vib=(4.9, 0.005, 0.4), cents=(-5.0, 5.0), breath=0.01),
                     1.0, [(1.5, 0.22), (3.0, 0.1)])

    wet = reverb(buf.d, mix=0.55, delays=(0.0613, 0.0719, 0.0837, 0.0971), g=0.84, damp=0.3)
    return finalize(wet)


# ---------------------------------------------------------------------------
# 4. boss_default — tendu, rythmique : 16 mesures à 128 bpm (4/4) = 30 s
# ---------------------------------------------------------------------------


def track_boss_default():
    bpm = 128.0
    beat = 60.0 / bpm  # 0,46875 s
    bar = 4 * beat
    eighth = beat / 2.0
    sixteenth = beat / 4.0
    T = 16 * bar  # 30,0 s
    buf = Buf(T)

    # Racines (mi phrygien) : tension par le fa (b2) et le si (dominante)
    roots = ["E", "E", "E", "E", "E", "E", "E", "E",
             "E", "E", "C", "F", "E", "C", "F", "B"]
    octave_of = {"E": 2, "C": 2, "F": 2, "B": 1}
    chords = {
        "E": ["E3", "G3", "B3"],
        "C": ["C3", "E3", "G3"],
        "F": ["F3", "A3", "C4"],
        "B": ["B2", "D#3", "F#3"],
    }
    # riff de basse (rapports de fréquence sur 8 croches)
    riff = [1.0, 1.0, 2.0, 1.0, 1.0, 2.0, 16.0 / 15.0, 1.0]

    for b in range(16):
        t0 = b * bar
        r = roots[b]
        f0 = hz(r + str(octave_of[r]))

        # Basse
        for k, ratio in enumerate(riff):
            buf.add(t0 + k * eighth,
                    voice(SAW, f0 * ratio, eighth * 0.8, 0.20, a=0.005, dec=0.11, sus=0.25, r=0.05))

        # Grosse caisse
        if b < 4:
            kicks = [0, 4]
        elif b < 8:
            kicks = [0, 3, 4]
        else:
            kicks = [0, 2, 4, 6]
        for k in kicks:
            buf.add(t0 + k * eighth, kick(0.75))

        # Caisse claire : contretemps dès la mesure 5, roulement à la mesure 16
        if b >= 4 and b != 15:
            for k in (2, 6):
                buf.add(t0 + k * eighth, snare(0.5, off=b * 977 + k * 131))
        if b == 15:
            buf.add(t0 + 2 * eighth, snare(0.5, off=4001))
            for k in range(8, 16):
                buf.add(t0 + k * sixteenth, snare(0.22 + 0.05 * (k - 8), off=7001 + k * 53))

        # Charleston : croches, puis doubles croches sur la fin
        for k in range(8):
            buf.add(t0 + k * eighth, hp_noise_hit(0.07, 0.30 if k % 2 else 0.17, 0.018, seed_off=b * 311 + k * 29))
        if b >= 12:
            for k in range(8):
                buf.add(t0 + k * eighth + sixteenth,
                        hp_noise_hit(0.05, 0.10, 0.014, seed_off=9001 + b * 71 + k * 17))

        # Accords hachés sur les contretemps
        if b >= 4:
            for k in (3, 7):
                for nm in chords[r]:
                    buf.add(t0 + k * eighth,
                            voice(SQUARE, hz(nm), 0.10, 0.045, a=0.004, dec=0.06, sus=0.2, r=0.04))

    # Cordes dissonantes (mi + fa, puis si + do) : le malaise monte
    for t, d, nm in ((8 * bar, 4 * bar, "E4"), (8 * bar, 4 * bar, "F4"),
                     (12 * bar, 4 * bar, "B4"), (12 * bar, 4 * bar, "C5"), (12 * bar, 4 * bar, "F#3")):
        buf.add(t, voice(STRINGS, hz(nm), d * 0.9, 0.05, a=2.2, r=1.2, vib=(6.0, 0.004, 0.2),
                         cents=(-10.0, 9.0)))

    # Lead : carré avec vibrato, écho en croche pointée
    lead = [
        "r:4", "r:4", "r:4", "r:4", "r:4", "r:4", "r:4", "r:4",
        "E5:1 F5:.5 E5:.5 B4:1 C5:1",
        "B4:1 G4:1 A4:1 B4:1",
        "E5:1 F5:.5 E5:.5 G5:1 F5:1",
        "E5:2 B4:1 r:1",
        "E5:.5 F5:.5 G5:.5 F5:.5 E5:1 B4:1",
        "C5:.5 D5:.5 E5:.5 D5:.5 B4:2",
        "E5:1 G5:1 F5:1 E5:1",
        "B5:1 A5:1 G5:1 F5:.7 r:.3",
    ]
    for t, ln, nm in parse_bars(lead, beat, 4):
        v = voice(SQUARE, hz(nm), ln * 0.9, 0.085, a=0.01, dec=0.3, sus=0.55, r=0.08,
                  vib=(5.5, 0.006, 0.12), cents=(-4.0, 4.0))
        buf.add_echo(t, v, 1.0, [(eighth * 1.5, 0.3), (eighth * 3.0, 0.12)])

    wet = reverb(buf.d, mix=0.22, delays=(0.0297, 0.0371, 0.0411, 0.0437), g=0.72, damp=0.45)
    return finalize(wet, drive=2.2)


TRACKS = {
    "ambrelune": track_ambrelune,
    "marais_sel": track_marais_sel,
    "phare_nord": track_phare_nord,
    "boss_default": track_boss_default,
}


# ---------------------------------------------------------------------------
# Vérification (python tools/gen_music.py --check)
# ---------------------------------------------------------------------------


def read_wav(path):
    with wave.open(path, "rb") as w:
        assert w.getnchannels() == 1 and w.getsampwidth() == 2, "format inattendu"
        sr = w.getframerate()
        raw = w.readframes(w.getnframes())
    n = len(raw) // 2
    return sr, list(struct.unpack("<%dh" % n, raw))


def check():
    ok = True
    print("%-13s %7s %9s %8s %8s %9s %9s %9s" %
          ("zone", "durée s", "taille Mo", "crête dB", "RMS dB", "|fin-déb|", "pas typ.", "rapport"))
    for zone in TRACKS:
        path = os.path.join(OUT_DIR, zone + ".wav")
        if not os.path.exists(path):
            print("%-13s ABSENT" % zone)
            ok = False
            continue
        sr, s = read_wav(path)
        n = len(s)
        dur = n / sr
        peak = max(abs(v) for v in s) / 32768.0
        rms = math.sqrt(sum(v * v for v in s) / n) / 32768.0
        jump = abs(s[0] - s[-1])
        diffs = sorted(abs(s[i + 1] - s[i]) for i in range(0, min(n - 1, 40000)))
        typical = diffs[int(len(diffs) * 0.95)] or 1
        # saut de boucle comparé au pas habituel : doit être du même ordre
        ratio = jump / typical
        clipped = sum(1 for v in s if abs(v) >= 32767)
        size = os.path.getsize(path) / 1e6
        db = lambda x: 20 * math.log10(x) if x > 0 else -999.0
        flag = ""
        if peak >= 1.0 or clipped:
            flag += " SATURATION"
        if size > 2.5:
            flag += " TROP-LOURD"
        if ratio > 3.0:
            flag += " CLIC-BOUCLE"
        if sr != SR:
            flag += " SR"
        if flag:
            ok = False
        print("%-13s %7.2f %9.2f %8.2f %8.2f %9d %9d %9.2f%s" %
              (zone, dur, size, db(peak), db(rms), jump, typical, ratio, flag))

    tpath = os.path.join(OUT_DIR, "tracks.json")
    try:
        with open(tpath, encoding="utf-8") as fh:
            tf = json.load(fh)
    except Exception as e:  # noqa: BLE001
        print("tracks.json illisible :", e)
        return False
    assert tf.get("version") == 1 and tf.get("fallback") == "silence"
    zones = set()
    for t in tf["tracks"]:
        zones.add(t["zone"])
        fp = os.path.join(OUT_DIR, t["file"])
        exists = os.path.exists(fp)
        msg = "ok"
        if not exists:
            msg = "FICHIER ABSENT"
            ok = False
        elif t["file"].endswith(".wav"):
            sr, s = read_wav(fp)
            d = len(s) / sr
            ls, le = t.get("loopStart", 0.0), t.get("loopEnd", d)
            if not (0 <= ls < le <= d + 1e-3):
                msg = "LOOP INCOHÉRENT (durée %.3f s)" % d
                ok = False
        if not (600 <= t["fadeInMs"] <= 1500 and 600 <= t["fadeOutMs"] <= 1500):
            msg += " | fondu hors 600–1500"
            ok = False
        if not (0.5 <= t["volume"] <= 0.8):
            msg += " | volume hors 0.5–0.8"
            ok = False
        print("  piste %-13s -> %-18s loop=%s [%s..%s] vol=%.2f : %s" %
              (t["zone"], t["file"], t["loop"], t.get("loopStart"), t.get("loopEnd"), t["volume"], msg))
    missing = set(TRACKS) - zones
    if missing:
        print("zones sans piste :", sorted(missing))
        ok = False
    print("RÉSULTAT :", "OK" if ok else "PROBLÈMES")
    return ok


def main(argv):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001
        pass
    if "--check" in argv:
        return 0 if check() else 1
    wanted = [a for a in argv if not a.startswith("-")] or list(TRACKS)
    os.makedirs(OUT_DIR, exist_ok=True)
    for zone in wanted:
        if zone not in TRACKS:
            print("zone inconnue :", zone, "— choix :", ", ".join(TRACKS))
            return 2
        print("synthèse de %s ..." % zone, flush=True)
        samples = TRACKS[zone]()
        path = os.path.join(OUT_DIR, zone + ".wav")
        write_wav(path, samples)
        print("  -> audio/%s.wav (%.1f s, %.2f Mo)" % (zone, len(samples) / SR, os.path.getsize(path) / 1e6), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
