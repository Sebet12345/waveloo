// Voice-call audio helpers. Pure rules and codecs first (tested), browser capture and playback below.
// When two people cannot reach each other directly, the call's sound travels through Wavelo's own live channel
// as small telephone-quality frames instead.
export const RELAY_RATE = 16000;
export const RELAY_FRAME = 1920; // 120 ms
export const RELAY_AFTER_MS = 5000;

/** The call falls back to the Wavelo relay when the direct connection failed, or has not come up after 5 seconds. */
export function needsRelay(state: string, waitedMs: number): boolean {
  if (state === 'connected') return false;
  if (state === 'failed') return true;
  return waitedMs >= RELAY_AFTER_MS;
}

/** Camera and screen sharing only travel over the direct connection; the Wavelo relay carries voice only. */
export function videoAllowed(state: string): boolean {
  return state === 'connected';
}

/** What fills the big picture: the other person's screen first, then their camera, then your own shared screen. Your own camera never does. */
export function stageOf(v: { peerScreen: boolean; peerCam: boolean; screen: boolean }): 'peerScreen' | 'peerCam' | 'screen' | null {
  return v.peerScreen ? 'peerScreen' : v.peerCam ? 'peerCam' : v.screen ? 'screen' : null;
}

const BIAS = 0x84;
const CLIP = 32635;
export function muLawEncode(input: Float32Array): Uint8Array {
  const out = new Uint8Array(input.length);
  for (let i = 0; i < input.length; i++) {
    let s = Math.round(Math.max(-1, Math.min(1, input[i] ?? 0)) * 32767);
    const sign = s < 0 ? 0x80 : 0;
    if (s < 0) s = -s;
    if (s > CLIP) s = CLIP;
    s += BIAS;
    let exp = 7;
    for (let mask = 0x4000; (s & mask) === 0 && exp > 0; exp--, mask >>= 1) { /* find the top bit */ }
    out[i] = ~(sign | (exp << 4) | ((s >> (exp + 3)) & 0x0f)) & 0xff;
  }
  return out;
}
export function muLawDecode(input: Uint8Array): Float32Array {
  const out = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const u = ~(input[i] ?? 0) & 0xff;
    const s = ((((u & 0x0f) << 3) + BIAS) << ((u >> 4) & 7)) - BIAS;
    out[i] = (u & 0x80 ? -s : s) / 32768;
  }
  return out;
}
export function toBase64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i] ?? 0);
  return btoa(s);
}
export function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
export const peakOf = (f: Float32Array) => { let p = 0; for (let i = 0; i < f.length; i++) { const v = Math.abs(f[i] ?? 0); if (v > p) p = v; } return p; };

// ───────── browser side ─────────
const WORKLET = `
class WaveloCap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${RELAY_FRAME}); this.n = 0; this.phase = 0; this.acc = 0; this.cnt = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.acc += ch[i]; this.cnt++; this.phase += ${RELAY_RATE};
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.buf[this.n++] = this.acc / this.cnt; this.acc = 0; this.cnt = 0;
        if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('wavelo-cap', WaveloCap);`;
const loaded = new WeakMap<AudioContext, Promise<void>>();

/** Sends the microphone as 16 kHz frames to onFrame. Returns a stop function. */
export async function startCapture(ctx: AudioContext, stream: MediaStream, onFrame: (f: Float32Array) => void): Promise<() => void> {
  let ready = loaded.get(ctx);
  if (!ready) {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    ready = ctx.audioWorklet.addModule(url);
    loaded.set(ctx, ready);
  }
  await ready;
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'wavelo-cap', { numberOfInputs: 1, numberOfOutputs: 1 });
  const mute = ctx.createGain(); mute.gain.value = 0;
  node.port.onmessage = (e) => onFrame(e.data as Float32Array);
  src.connect(node); node.connect(mute); mute.connect(ctx.destination);
  return () => { node.port.onmessage = null; src.disconnect(); node.disconnect(); mute.disconnect(); };
}

/** Plays incoming 16 kHz frames back to back, with a small cushion against network jitter. */
export function createPlayer(ctx: AudioContext) {
  const out = ctx.createGain(); out.connect(ctx.destination);
  let next = 0;
  return {
    push(f: Float32Array) {
      const now = ctx.currentTime;
      if (next < now + 0.02 || next > now + 1) next = now + 0.18;
      const b = ctx.createBuffer(1, f.length, RELAY_RATE);
      b.getChannelData(0).set(f);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(out); s.start(next);
      next += f.length / RELAY_RATE;
    },
    stop() { out.disconnect(); },
  };
}
