// Système audio WebAudio — propriétaire : agent Audio.
// API publique figée (appelée par le moteur) : audio.init / playZone / stop / setVolume / sfx.
// Règle d'or : aucune exception ne sort d'ici. Piste absente, 404, décodage KO,
// contexte non initialisé → silence propre (console.warn discret).

import type { TrackDef, TracksFile } from "../types";

export type SfxName = "step" | "talk" | "ring_open" | "ring_select" | "hit" | "lamp";

export interface AudioApi {
  /** À appeler depuis un geste utilisateur (politique d'autoplay). Idempotent. */
  init(): Promise<void>;
  /** Fondu enchaîné vers la musique de la zone. Silence propre si piste absente. */
  playZone(zone: string): Promise<void>;
  stop(fadeMs?: number): void;
  setVolume(v: number): void; // 0..1, musique
  setSfxVolume(v: number): void; // 0..1, effets
  sfx(name: SfxName): void; // effets synthétisés, sans fichier
}

const TRACKS_URL = "/audio/tracks.json";
const AUDIO_BASE = "/audio/";
const DEFAULT_FADE_MS = 800;

interface Playing {
  zone: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null; // volume utilisateur (musique)
let sfxBus: GainNode | null = null;
let musicVolume = 0.8;
let sfxVolume = 0.8;

let tracksPromise: Promise<TrackDef[]> | null = null;
const bufferCache = new Map<string, Promise<AudioBuffer | null>>();

let current: Playing | null = null;
/** Zone demandée (même si le chargement n'est pas fini) : évite les relances et les courses. */
let requestedZone: string | null = null;
let requestToken = 0;
/** Zone demandée avant init() : jouée dès que le contexte existe. */
let pendingZone: string | null = null;

let noiseBuffer: AudioBuffer | null = null;
const lastSfxAt: Partial<Record<SfxName, number>> = {};

function warn(msg: string, err?: unknown): void {
  try {
    console.warn(`[audio] ${msg}`, err ?? "");
  } catch {
    /* rien */
  }
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

// ---------------------------------------------------------------------------
// Musique
// ---------------------------------------------------------------------------

function loadTracks(): Promise<TrackDef[]> {
  if (!tracksPromise) {
    tracksPromise = (async () => {
      try {
        const res = await fetch(TRACKS_URL, { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as Partial<TracksFile>;
        return Array.isArray(data.tracks) ? data.tracks : [];
      } catch (e) {
        warn("tracks.json indisponible, silence", e);
        tracksPromise = null; // permettra une nouvelle tentative plus tard
        return [];
      }
    })();
  }
  return tracksPromise;
}

function loadBuffer(file: string): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(file);
  if (cached) return cached;
  const p = (async (): Promise<AudioBuffer | null> => {
    const c = ctx;
    if (!c) return null;
    try {
      const res = await fetch(AUDIO_BASE + file);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = res.headers.get("content-type") ?? "";
      if (type.includes("text/html")) throw new Error("réponse HTML (fichier absent)");
      const data = await res.arrayBuffer();
      return await c.decodeAudioData(data);
    } catch (e) {
      warn(`piste "${file}" non chargée, silence`, e);
      bufferCache.delete(file); // 404 transitoire / fichier ajouté plus tard
      return null;
    }
  })();
  bufferCache.set(file, p);
  return p;
}

function fadeOutAndDispose(p: Playing, fadeMs: number): void {
  const c = ctx;
  if (!c) return;
  try {
    const now = c.currentTime;
    const dur = Math.max(0.02, fadeMs / 1000);
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setValueAtTime(p.gain.gain.value, now);
    p.gain.gain.linearRampToValueAtTime(0, now + dur);
    p.source.stop(now + dur + 0.05);
    p.source.onended = () => {
      try {
        p.source.disconnect();
        p.gain.disconnect();
      } catch {
        /* déjà déconnecté */
      }
    };
  } catch (e) {
    warn("fondu de sortie impossible", e);
  }
}

async function playZoneImpl(zone: string): Promise<void> {
  if (!ctx || !musicBus) {
    pendingZone = zone; // jouée à l'init()
    return;
  }
  if (zone === requestedZone) return; // déjà en cours / déjà chargée
  requestedZone = zone;
  const token = ++requestToken;

  const tracks = await loadTracks();
  if (token !== requestToken) return;
  const def = tracks.find((t) => t.zone === zone);
  if (!def) {
    // Pas de piste : on laisse l'ancienne finir proprement en fondu.
    warn(`aucune piste pour la zone "${zone}"`);
    if (current) {
      fadeOutAndDispose(current, DEFAULT_FADE_MS);
      current = null;
    }
    return;
  }

  const buffer = await loadBuffer(def.file);
  if (token !== requestToken) return;
  const c = ctx;
  const bus = musicBus;
  if (!buffer || !c || !bus) {
    requestedZone = null; // permet de réessayer plus tard (fichier ajouté, etc.)
    if (current) {
      fadeOutAndDispose(current, def.fadeOutMs);
      current = null;
    }
    return;
  }

  try {
    if (c.state === "suspended") await c.resume().catch(() => undefined);
    if (token !== requestToken) return;

    const source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = def.loop !== false;
    if (source.loop) {
      const ls = def.loopStart ?? 0;
      const le = def.loopEnd ?? buffer.duration;
      if (Number.isFinite(ls) && Number.isFinite(le) && le > ls && ls >= 0 && le <= buffer.duration + 0.01) {
        source.loopStart = ls;
        source.loopEnd = Math.min(le, buffer.duration);
      }
    }
    const gain = c.createGain();
    const now = c.currentTime;
    const fadeIn = Math.max(0.02, (def.fadeInMs ?? DEFAULT_FADE_MS) / 1000);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(clamp01(def.volume ?? 0.7), now + fadeIn);
    source.connect(gain);
    gain.connect(bus);
    source.start(now);

    if (current) fadeOutAndDispose(current, def.fadeOutMs ?? DEFAULT_FADE_MS);
    current = { zone, source, gain };
  } catch (e) {
    warn(`lecture de la zone "${zone}" impossible`, e);
  }
}

// ---------------------------------------------------------------------------
// Effets synthétisés
// ---------------------------------------------------------------------------

function getNoise(c: AudioContext): AudioBuffer {
  if (!noiseBuffer) {
    const len = Math.floor(c.sampleRate * 1);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = (seed / 0xffffffff) * 2 - 1;
    }
    noiseBuffer = buf;
  }
  return noiseBuffer;
}

interface ToneOpts {
  type?: OscillatorType;
  f0: number;
  f1?: number; // fréquence finale (glissando exponentiel)
  start?: number; // décalage en s
  dur: number;
  vol: number;
  attack?: number;
  detune?: number;
}

function tone(c: AudioContext, bus: AudioNode, o: ToneOpts): void {
  const t0 = c.currentTime + (o.start ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  const a = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(o.vol, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g);
  g.connect(bus);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.03);
}

interface NoiseOpts {
  start?: number;
  dur: number;
  vol: number;
  filter: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
}

function noise(c: AudioContext, bus: AudioNode, o: NoiseOpts): void {
  const t0 = c.currentTime + (o.start ?? 0);
  const src = c.createBufferSource();
  src.buffer = getNoise(c);
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = o.filter;
  f.frequency.setValueAtTime(o.freq, t0);
  if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t0 + o.dur);
  f.Q.value = o.q ?? 1;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(o.vol, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(bus);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + o.dur + 0.03);
}

const SFX_MIN_INTERVAL_MS: Partial<Record<SfxName, number>> = {
  step: 170,
  talk: 45,
  hit: 60,
};

function playSfx(c: AudioContext, bus: AudioNode, name: SfxName): void {
  switch (name) {
    case "step": {
      // Pas sur le sable/bois : bruit grave filtré + petit « toc » variable.
      const k = 0.85 + Math.random() * 0.3;
      noise(c, bus, { dur: 0.07, vol: 0.22, filter: "lowpass", freq: 900 * k, freqEnd: 300, q: 0.7 });
      tone(c, bus, { type: "sine", f0: 120 * k, f1: 70, dur: 0.06, vol: 0.18 });
      break;
    }
    case "talk": {
      // Blip de dialogue : carré doux, hauteur légèrement aléatoire.
      const f = 300 + Math.random() * 180;
      tone(c, bus, { type: "square", f0: f, f1: f * (0.95 + Math.random() * 0.12), dur: 0.055, vol: 0.07, attack: 0.003 });
      tone(c, bus, { type: "triangle", f0: f * 2, dur: 0.045, vol: 0.04, attack: 0.003 });
      break;
    }
    case "ring_open": {
      // Anneau radial qui s'ouvre : petit glissando ascendant scintillant.
      tone(c, bus, { type: "triangle", f0: 330, f1: 660, dur: 0.16, vol: 0.14 });
      tone(c, bus, { type: "sine", f0: 660, f1: 990, start: 0.05, dur: 0.18, vol: 0.1 });
      noise(c, bus, { dur: 0.12, vol: 0.05, filter: "highpass", freq: 3000, q: 0.6 });
      break;
    }
    case "ring_select": {
      // Sélection : deux notes claires.
      tone(c, bus, { type: "sine", f0: 784, dur: 0.09, vol: 0.14 });
      tone(c, bus, { type: "triangle", f0: 1175, start: 0.05, dur: 0.14, vol: 0.1 });
      break;
    }
    case "hit": {
      // Coup : claquement de bruit + thump grave descendant.
      noise(c, bus, { dur: 0.12, vol: 0.3, filter: "bandpass", freq: 1800, freqEnd: 500, q: 0.8 });
      tone(c, bus, { type: "sawtooth", f0: 220, f1: 55, dur: 0.14, vol: 0.2 });
      tone(c, bus, { type: "sine", f0: 90, f1: 40, dur: 0.18, vol: 0.25 });
      break;
    }
    case "lamp": {
      // Lanterne qui s'allume : souffle puis carillon ambré (accord ascendant).
      noise(c, bus, { dur: 0.35, vol: 0.08, filter: "bandpass", freq: 600, freqEnd: 2400, q: 1.2 });
      const notes = [523.25, 659.25, 784, 1046.5];
      notes.forEach((f, i) => {
        tone(c, bus, { type: "sine", f0: f, start: 0.12 + i * 0.09, dur: 0.7, vol: 0.12, attack: 0.01 });
        tone(c, bus, { type: "sine", f0: f * 2.005, start: 0.12 + i * 0.09, dur: 0.4, vol: 0.03, attack: 0.01 });
      });
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// API publique
// ---------------------------------------------------------------------------

export const audio: AudioApi = {
  async init() {
    try {
      if (!ctx) {
        const Ctor: typeof AudioContext | undefined =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) {
          warn("WebAudio indisponible, silence");
          return;
        }
        ctx = new Ctor();
        musicBus = ctx.createGain();
        musicBus.gain.value = musicVolume;
        musicBus.connect(ctx.destination);
        sfxBus = ctx.createGain();
        sfxBus.gain.value = sfxVolume;
        sfxBus.connect(ctx.destination);
      }
      if (ctx.state === "suspended") await ctx.resume();
      if (pendingZone) {
        const z = pendingZone;
        pendingZone = null;
        await playZoneImpl(z);
      }
    } catch (e) {
      warn("init impossible, silence", e);
    }
  },

  async playZone(zone: string) {
    try {
      await playZoneImpl(zone);
    } catch (e) {
      warn(`playZone("${zone}") a échoué`, e);
    }
  },

  stop(fadeMs = DEFAULT_FADE_MS) {
    try {
      requestToken++; // annule les chargements en cours
      requestedZone = null;
      pendingZone = null;
      if (current) {
        fadeOutAndDispose(current, fadeMs);
        current = null;
      }
    } catch (e) {
      warn("stop a échoué", e);
    }
  },

  setSfxVolume(v: number) {
    try {
      sfxVolume = clamp01(v);
      if (ctx && sfxBus) sfxBus.gain.setTargetAtTime(sfxVolume, ctx.currentTime, 0.03);
    } catch (e) {
      warn("setSfxVolume a échoué", e);
    }
  },

  setVolume(v: number) {
    try {
      musicVolume = clamp01(v);
      if (ctx && musicBus) {
        const now = ctx.currentTime;
        musicBus.gain.cancelScheduledValues(now);
        musicBus.gain.setTargetAtTime(musicVolume, now, 0.03);
      }
    } catch (e) {
      warn("setVolume a échoué", e);
    }
  },

  sfx(name: SfxName) {
    try {
      const c = ctx;
      const bus = sfxBus;
      if (!c || !bus || c.state !== "running") return;
      const minGap = SFX_MIN_INTERVAL_MS[name];
      if (minGap) {
        const now = performance.now();
        if (now - (lastSfxAt[name] ?? -1e9) < minGap) return;
        lastSfxAt[name] = now;
      }
      playSfx(c, bus, name);
    } catch (e) {
      warn(`sfx("${name}") a échoué`, e);
    }
  },
};
