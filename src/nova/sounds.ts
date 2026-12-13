import { getPrefs, type Status } from './lib';
import messageAsset from './assets/wavelo-message.mp3.asset.json';
import ringtoneAsset from './assets/wavelo-ringtone-loop.wav.asset.json';

// All app sounds live here. Rules first (pure, tested), playback below.
export const SOUND_GAP_MS = 2000;

export type SoundEvent = { own: boolean; dm: boolean; mention: boolean; chatOpen: boolean; status: Status; enabled: boolean };
/** A message makes a sound when it is a DM or a mention from someone else, outside the open chat, and the user is not on "Do not disturb". */
export function wantsMessageSound(e: SoundEvent): boolean {
  if (!e.enabled || e.own || e.chatOpen || e.status === 'dnd') return false;
  return e.dm || e.mention;
}
/** Lets one sound through per gap, however many messages arrive. */
export function createThrottle(gapMs = SOUND_GAP_MS) {
  let last = -Infinity;
  return (now: number) => { if (now - last < gapMs) return false; last = now; return true; };
}

type Ctor = typeof AudioContext;
let ctx: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const allow = createThrottle();

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  const C: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  return ctx;
}
/** The one AudioContext every app sound and the call relay share. */
export const audioCtx = getCtx;
function loadBuffer(c: AudioContext, url: string = messageAsset.url): Promise<AudioBuffer | null> {
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then((b) => c.decodeAudioData(b)).catch(() => { buffers.delete(url); return null; });
    buffers.set(url, p);
  }
  return p;
}
// Short sine notes: the fallback when a sound file can't be loaded, and the call tones.
function notes(c: AudioContext, out: AudioNode, list: [number, number, number][]) {
  const t = c.currentTime;
  list.forEach(([freq, at, len]) => {
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    const s = t + at;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.5, s + 0.015);
    g.gain.setValueAtTime(0.5, s + Math.max(0.02, len - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
    o.connect(g).connect(out); o.start(s); o.stop(s + len + 0.02);
  });
}
const chime = (c: AudioContext, out: AudioNode) => notes(c, out, [[660, 0, 0.28], [880, 0.09, 0.28]]);
const level = (scale = 1) => Math.min(1, Math.max(0, getPrefs().volume)) * scale;

/** An incoming call rings unless the user is on "Do not disturb" or has turned the volume to zero. */
export function wantsRingtone(e: { status: Status; volume: number }): boolean {
  return e.status !== 'dnd' && e.volume > 0;
}
/** Loops the ringtone for an incoming call until the returned function is called. */
export function startRingtone(): () => void {
  const c = getCtx(); if (!c) return () => {};
  let stopped = false; let src: AudioBufferSourceNode | null = null; let timer = 0;
  const gain = c.createGain(); gain.gain.value = level(); gain.connect(c.destination);
  if (c.state === 'suspended') void c.resume();
  void loadBuffer(c, ringtoneAsset.url).then((b) => {
    if (stopped) return;
    if (b) { src = c.createBufferSource(); src.buffer = b; src.loop = true; src.connect(gain); src.start(); }
    else { chime(c, gain); timer = window.setInterval(() => chime(c, gain), 1500); }
  });
  return () => { stopped = true; try { src?.stop(); } catch { /* not started */ } window.clearInterval(timer); gain.disconnect(); };
}
/** The quiet "it's ringing on the other side" tone for an outgoing call. */
export function startRingback(): () => void {
  const c = getCtx(); if (!c) return () => {};
  const gain = c.createGain(); gain.gain.value = level(0.35); gain.connect(c.destination);
  if (c.state === 'suspended') void c.resume();
  const ring = () => notes(c, gain, [[425, 0, 1]]);
  ring();
  const timer = window.setInterval(ring, 4000);
  return () => { window.clearInterval(timer); gain.disconnect(); };
}
/** Two short notes when a call connects (rising) or ends (falling). */
export function playCallBlip(kind: 'connect' | 'end') {
  const c = getCtx(); if (!c || level() === 0) return;
  const gain = c.createGain(); gain.gain.value = level(0.6); gain.connect(c.destination);
  notes(c, gain, kind === 'connect' ? [[523, 0, 0.16], [784, 0.12, 0.2]] : [[523, 0, 0.16], [392, 0.12, 0.22]]);
  window.setTimeout(() => gain.disconnect(), 800);
}

/** Browsers block audio until the first click or key press; this unlocks it then. Returns a cleanup. */
export function initSounds(): () => void {
  const unlock = () => {
    const c = getCtx(); if (!c) return;
    if (c.state === 'suspended') void c.resume();
    void loadBuffer(c);
    off();
  };
  const off = () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
  return off;
}

/** Plays the message sound at the user's volume. `test` skips the on/off switch and the 2-second gap. */
export async function playMessageSound(opts: { test?: boolean } = {}): Promise<boolean> {
  const prefs = getPrefs();
  if (!opts.test && (!prefs.sound || !allow(Date.now()))) return false;
  const c = getCtx(); if (!c) return false;
  try {
    if (c.state === 'suspended') await c.resume();
    const gain = c.createGain();
    gain.gain.value = Math.min(1, Math.max(0, prefs.volume));
    gain.connect(c.destination);
    const b = await loadBuffer(c);
    if (b) { const src = c.createBufferSource(); src.buffer = b; src.connect(gain); src.start(); }
    else chime(c, gain);
    return true;
  } catch { return false; }
}
