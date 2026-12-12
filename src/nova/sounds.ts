import { getPrefs, type Status } from './lib';
import messageAsset from './assets/wavelo-message.mp3.asset.json';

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
let buffer: AudioBuffer | null = null;
let loading: Promise<AudioBuffer | null> | null = null;
const allow = createThrottle();

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  const C: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  return ctx;
}
function loadBuffer(c: AudioContext): Promise<AudioBuffer | null> {
  if (buffer) return Promise.resolve(buffer);
  loading ??= fetch(messageAsset.url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
    .then((b) => c.decodeAudioData(b)).then((b) => (buffer = b)).catch(() => { loading = null; return null; });
  return loading;
}
// Fallback when the sound file can't be loaded: a short two-note chime.
function chime(c: AudioContext, out: AudioNode) {
  const t = c.currentTime;
  [[660, 0], [880, 0.09]].forEach(([freq, at]) => {
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.value = freq ?? 660;
    const s = t + (at ?? 0);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.5, s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.28);
    o.connect(g).connect(out); o.start(s); o.stop(s + 0.3);
  });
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
